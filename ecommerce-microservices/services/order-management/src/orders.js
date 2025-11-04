const { v4: uuidv4 } = require('uuid');
const { dynamoDB, eventBridge } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, notFoundResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Generate unique order number
 */
const generateOrderNumber = () => {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `ORD-${timestamp}-${random}`;
};

/**
 * Create Order Handler
 */
const createOrderHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.createOrder, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const { shippingAddress, paymentMethodId } = validation.value;

    // Get cart items
    const cartResult = await dynamoDB.query({
      TableName: env.CART_TABLE,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      }
    }).promise();

    if (!cartResult.Items || cartResult.Items.length === 0) {
      return errorResponse('Cart is empty', 400);
    }

    // Get product details and validate stock
    const orderItems = [];
    let subtotal = 0;

    for (const cartItem of cartResult.Items) {
      const productResult = await dynamoDB.get({
        TableName: env.PRODUCTS_TABLE,
        Key: { productId: cartItem.productId }
      }).promise();

      if (!productResult.Item) {
        return errorResponse(`Product ${cartItem.productId} not found`, 400);
      }

      const product = productResult.Item;

      if (product.stock < cartItem.quantity) {
        return errorResponse(`Insufficient stock for ${product.name}`, 400);
      }

      const itemTotal = product.price * cartItem.quantity;
      subtotal += itemTotal;

      orderItems.push({
        orderItemId: uuidv4(),
        productId: product.productId,
        productName: product.name,
        productSKU: product.sku,
        quantity: cartItem.quantity,
        price: product.price,
        subtotal: itemTotal
      });
    }

    // Calculate totals
    const tax = subtotal * 0.1; // 10% tax
    const shipping = subtotal > 100 ? 0 : 10; // Free shipping over $100
    const total = subtotal + tax + shipping;

    // Create order
    const orderId = uuidv4();
    const orderNumber = generateOrderNumber();
    const timestamp = new Date().toISOString();

    const order = {
      orderId,
      userId,
      orderNumber,
      status: 'pending',
      items: orderItems,
      shippingAddress,
      paymentMethodId,
      subtotal: parseFloat(subtotal.toFixed(2)),
      tax: parseFloat(tax.toFixed(2)),
      shipping: parseFloat(shipping.toFixed(2)),
      total: parseFloat(total.toFixed(2)),
      createdAt: timestamp,
      updatedAt: timestamp
    };

    // Save order
    await dynamoDB.put({
      TableName: env.ORDERS_TABLE,
      Item: order
    }).promise();

    // Update product stock
    for (const item of orderItems) {
      await dynamoDB.update({
        TableName: env.PRODUCTS_TABLE,
        Key: { productId: item.productId },
        UpdateExpression: 'SET stock = stock - :quantity, sales = sales + :quantity',
        ExpressionAttributeValues: {
          ':quantity': item.quantity
        }
      }).promise();
    }

    // Clear cart
    const deletePromises = cartResult.Items.map(item =>
      dynamoDB.delete({
        TableName: env.CART_TABLE,
        Key: { userId, cartItemId: item.cartItemId }
      }).promise()
    );
    await Promise.all(deletePromises);

    // Publish OrderCreated event
    try {
      await eventBridge.putEvents({
        Entries: [{
          Source: 'ecommerce.orders',
          DetailType: 'OrderCreated',
          Detail: JSON.stringify({
            orderId,
            userId,
            orderNumber,
            total,
            items: orderItems
          })
        }]
      }).promise();
    } catch (err) {
      console.error('Failed to publish event:', err);
    }

    return successResponse(order, 201, 'Order created successfully');
  } catch (error) {
    console.error('Create order error:', error);
    return errorResponse('Failed to create order', 500);
  }
};

/**
 * Get User Orders Handler
 */
const getOrdersHandler = async (event) => {
  try {
    const userId = event.user.userId;

    const result = await dynamoDB.query({
      TableName: env.ORDERS_TABLE,
      IndexName: 'userId-index',
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      },
      ScanIndexForward: false // Most recent first
    }).promise();

    return successResponse({
      orders: result.Items || [],
      count: result.Items ? result.Items.length : 0
    });
  } catch (error) {
    console.error('Get orders error:', error);
    return errorResponse('Failed to get orders', 500);
  }
};

/**
 * Get Order by ID Handler
 */
const getOrderByIdHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const orderId = event.pathParameters.id;

    const result = await dynamoDB.get({
      TableName: env.ORDERS_TABLE,
      Key: { orderId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('Order not found');
    }

    // Check if order belongs to user (unless admin)
    if (result.Item.userId !== userId && event.user.role !== 'admin') {
      return errorResponse('Unauthorized', 403);
    }

    return successResponse(result.Item);
  } catch (error) {
    console.error('Get order error:', error);
    return errorResponse('Failed to get order', 500);
  }
};

/**
 * Update Order Status Handler (Admin only)
 */
const updateOrderStatusHandler = async (event) => {
  try {
    const orderId = event.pathParameters.id;
    const body = JSON.parse(event.body);
    const { status } = body;

    const validStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
    if (!status || !validStatuses.includes(status)) {
      return errorResponse('Invalid order status', 400);
    }

    const result = await dynamoDB.update({
      TableName: env.ORDERS_TABLE,
      Key: { orderId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': status,
        ':updatedAt': new Date().toISOString()
      },
      ReturnValues: 'ALL_NEW'
    }).promise();

    // Publish OrderStatusUpdated event
    try {
      await eventBridge.putEvents({
        Entries: [{
          Source: 'ecommerce.orders',
          DetailType: 'OrderStatusUpdated',
          Detail: JSON.stringify({
            orderId,
            status,
            order: result.Attributes
          })
        }]
      }).promise();
    } catch (err) {
      console.error('Failed to publish event:', err);
    }

    return successResponse(result.Attributes, 200, 'Order status updated successfully');
  } catch (error) {
    console.error('Update order status error:', error);
    return errorResponse('Failed to update order status', 500);
  }
};

/**
 * Cancel Order Handler
 */
const cancelOrderHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const orderId = event.pathParameters.id;

    // Get order
    const orderResult = await dynamoDB.get({
      TableName: env.ORDERS_TABLE,
      Key: { orderId }
    }).promise();

    if (!orderResult.Item) {
      return notFoundResponse('Order not found');
    }

    const order = orderResult.Item;

    // Check ownership
    if (order.userId !== userId && event.user.role !== 'admin') {
      return errorResponse('Unauthorized', 403);
    }

    // Check if order can be cancelled
    if (['shipped', 'delivered', 'cancelled'].includes(order.status)) {
      return errorResponse(`Cannot cancel order with status: ${order.status}`, 400);
    }

    // Update order status
    await dynamoDB.update({
      TableName: env.ORDERS_TABLE,
      Key: { orderId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'cancelled',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    // Restore product stock
    for (const item of order.items) {
      await dynamoDB.update({
        TableName: env.PRODUCTS_TABLE,
        Key: { productId: item.productId },
        UpdateExpression: 'SET stock = stock + :quantity, sales = sales - :quantity',
        ExpressionAttributeValues: {
          ':quantity': item.quantity
        }
      }).promise();
    }

    return successResponse(null, 200, 'Order cancelled successfully');
  } catch (error) {
    console.error('Cancel order error:', error);
    return errorResponse('Failed to cancel order', 500);
  }
};

module.exports.createOrder = authMiddleware()(createOrderHandler);
module.exports.getOrders = authMiddleware()(getOrdersHandler);
module.exports.getOrderById = authMiddleware()(getOrderByIdHandler);
module.exports.updateOrderStatus = authMiddleware('admin')(updateOrderStatusHandler);
module.exports.cancelOrder = authMiddleware()(cancelOrderHandler);
