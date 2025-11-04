const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, notFoundResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Get Cart Handler
 */
const getCartHandler = async (event) => {
  try {
    const userId = event.user.userId;

    // Get cart items
    const result = await dynamoDB.query({
      TableName: env.CART_TABLE,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      }
    }).promise();

    const cartItems = result.Items || [];

    // Get product details for each cart item
    const productsPromises = cartItems.map(item =>
      dynamoDB.get({
        TableName: env.PRODUCTS_TABLE,
        Key: { productId: item.productId }
      }).promise()
    );

    const productsResults = await Promise.all(productsPromises);

    // Combine cart items with product details
    const cart = cartItems.map((item, index) => {
      const product = productsResults[index].Item;
      return {
        cartItemId: item.cartItemId,
        productId: item.productId,
        quantity: item.quantity,
        product: product ? {
          name: product.name,
          price: product.price,
          images: product.images,
          stock: product.stock
        } : null,
        subtotal: product ? product.price * item.quantity : 0
      };
    });

    // Calculate totals
    const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
    const tax = subtotal * 0.1; // 10% tax
    const total = subtotal + tax;

    return successResponse({
      items: cart,
      summary: {
        itemCount: cart.length,
        subtotal: parseFloat(subtotal.toFixed(2)),
        tax: parseFloat(tax.toFixed(2)),
        total: parseFloat(total.toFixed(2))
      }
    });
  } catch (error) {
    console.error('Get cart error:', error);
    return errorResponse('Failed to get cart', 500);
  }
};

/**
 * Add Item to Cart Handler
 */
const addItemHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.addToCart, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const { productId, quantity } = validation.value;

    // Check if product exists and has sufficient stock
    const productResult = await dynamoDB.get({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId }
    }).promise();

    if (!productResult.Item) {
      return notFoundResponse('Product not found');
    }

    if (productResult.Item.stock < quantity) {
      return errorResponse('Insufficient stock', 400);
    }

    // Check if item already exists in cart
    const existingItems = await dynamoDB.query({
      TableName: env.CART_TABLE,
      IndexName: 'userId-productId-index',
      KeyConditionExpression: 'userId = :userId AND productId = :productId',
      ExpressionAttributeValues: {
        ':userId': userId,
        ':productId': productId
      }
    }).promise();

    if (existingItems.Items && existingItems.Items.length > 0) {
      // Update quantity if item exists
      const existingItem = existingItems.Items[0];
      const newQuantity = existingItem.quantity + quantity;

      if (productResult.Item.stock < newQuantity) {
        return errorResponse('Insufficient stock for requested quantity', 400);
      }

      await dynamoDB.update({
        TableName: env.CART_TABLE,
        Key: {
          userId: userId,
          cartItemId: existingItem.cartItemId
        },
        UpdateExpression: 'SET quantity = :quantity, updatedAt = :updatedAt',
        ExpressionAttributeValues: {
          ':quantity': newQuantity,
          ':updatedAt': new Date().toISOString()
        }
      }).promise();

      return successResponse({ quantity: newQuantity }, 200, 'Cart updated successfully');
    }

    // Add new item to cart
    const cartItemId = uuidv4();
    const timestamp = new Date().toISOString();

    const cartItem = {
      userId,
      cartItemId,
      productId,
      quantity,
      price: productResult.Item.price,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: env.CART_TABLE,
      Item: cartItem
    }).promise();

    return successResponse(cartItem, 201, 'Item added to cart successfully');
  } catch (error) {
    console.error('Add to cart error:', error);
    return errorResponse('Failed to add item to cart', 500);
  }
};

/**
 * Update Cart Item Handler
 */
const updateItemHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const cartItemId = event.pathParameters.itemId;
    const body = JSON.parse(event.body);
    const { quantity } = body;

    if (!quantity || quantity < 1) {
      return errorResponse('Invalid quantity', 400);
    }

    // Get cart item
    const itemResult = await dynamoDB.get({
      TableName: env.CART_TABLE,
      Key: { userId, cartItemId }
    }).promise();

    if (!itemResult.Item) {
      return notFoundResponse('Cart item not found');
    }

    // Check stock
    const productResult = await dynamoDB.get({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId: itemResult.Item.productId }
    }).promise();

    if (productResult.Item.stock < quantity) {
      return errorResponse('Insufficient stock', 400);
    }

    // Update quantity
    await dynamoDB.update({
      TableName: env.CART_TABLE,
      Key: { userId, cartItemId },
      UpdateExpression: 'SET quantity = :quantity, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':quantity': quantity,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse({ quantity }, 200, 'Cart item updated successfully');
  } catch (error) {
    console.error('Update cart item error:', error);
    return errorResponse('Failed to update cart item', 500);
  }
};

/**
 * Remove Cart Item Handler
 */
const removeItemHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const cartItemId = event.pathParameters.itemId;

    await dynamoDB.delete({
      TableName: env.CART_TABLE,
      Key: { userId, cartItemId }
    }).promise();

    return successResponse(null, 200, 'Item removed from cart successfully');
  } catch (error) {
    console.error('Remove cart item error:', error);
    return errorResponse('Failed to remove cart item', 500);
  }
};

/**
 * Clear Cart Handler
 */
const clearCartHandler = async (event) => {
  try {
    const userId = event.user.userId;

    // Get all cart items
    const result = await dynamoDB.query({
      TableName: env.CART_TABLE,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      }
    }).promise();

    // Delete all items
    const deletePromises = result.Items.map(item =>
      dynamoDB.delete({
        TableName: env.CART_TABLE,
        Key: { userId, cartItemId: item.cartItemId }
      }).promise()
    );

    await Promise.all(deletePromises);

    return successResponse(null, 200, 'Cart cleared successfully');
  } catch (error) {
    console.error('Clear cart error:', error);
    return errorResponse('Failed to clear cart', 500);
  }
};

module.exports.getCart = authMiddleware()(getCartHandler);
module.exports.addItem = authMiddleware()(addItemHandler);
module.exports.updateItem = authMiddleware()(updateItemHandler);
module.exports.removeItem = authMiddleware()(removeItemHandler);
module.exports.clearCart = authMiddleware()(clearCartHandler);
