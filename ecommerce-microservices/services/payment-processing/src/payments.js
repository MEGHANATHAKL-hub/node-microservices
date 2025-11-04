const { v4: uuidv4 } = require('uuid');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { successResponse, errorResponse, notFoundResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

const PAYMENTS_TABLE = `${env.ORDERS_TABLE}-payments`;

/**
 * Create Payment Intent Handler
 */
const createPaymentIntentHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);
    const { orderId, amount, currency = 'usd' } = body;

    if (!orderId || !amount) {
      return errorResponse('Order ID and amount are required', 400);
    }

    // Verify order exists and belongs to user
    const orderResult = await dynamoDB.get({
      TableName: env.ORDERS_TABLE,
      Key: { orderId }
    }).promise();

    if (!orderResult.Item) {
      return notFoundResponse('Order not found');
    }

    if (orderResult.Item.userId !== userId) {
      return errorResponse('Unauthorized', 403);
    }

    // Create Stripe payment intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency,
      metadata: {
        orderId,
        userId
      }
    });

    // Save payment record
    const paymentId = uuidv4();
    const timestamp = new Date().toISOString();

    const payment = {
      paymentId,
      orderId,
      userId,
      amount,
      currency,
      status: 'pending',
      stripePaymentIntentId: paymentIntent.id,
      stripeClientSecret: paymentIntent.client_secret,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: PAYMENTS_TABLE,
      Item: payment
    }).promise();

    return successResponse({
      paymentId,
      clientSecret: paymentIntent.client_secret,
      amount,
      currency
    }, 201, 'Payment intent created successfully');
  } catch (error) {
    console.error('Create payment intent error:', error);
    return errorResponse('Failed to create payment intent', 500);
  }
};

/**
 * Confirm Payment Handler
 */
const confirmPaymentHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);
    const { paymentId } = body;

    if (!paymentId) {
      return errorResponse('Payment ID is required', 400);
    }

    // Get payment record
    const paymentResult = await dynamoDB.get({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId }
    }).promise();

    if (!paymentResult.Item) {
      return notFoundResponse('Payment not found');
    }

    const payment = paymentResult.Item;

    if (payment.userId !== userId) {
      return errorResponse('Unauthorized', 403);
    }

    // Retrieve payment intent from Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);

    // Update payment status
    const status = paymentIntent.status === 'succeeded' ? 'completed' : paymentIntent.status;

    await dynamoDB.update({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': status,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    // Update order status if payment succeeded
    if (status === 'completed') {
      await dynamoDB.update({
        TableName: env.ORDERS_TABLE,
        Key: { orderId: payment.orderId },
        UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':status': 'confirmed',
          ':updatedAt': new Date().toISOString()
        }
      }).promise();
    }

    return successResponse({
      paymentId,
      status,
      orderId: payment.orderId
    }, 200, 'Payment confirmed successfully');
  } catch (error) {
    console.error('Confirm payment error:', error);
    return errorResponse('Failed to confirm payment', 500);
  }
};

/**
 * Get Payment Status Handler
 */
const getPaymentStatusHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const paymentId = event.pathParameters.id;

    const result = await dynamoDB.get({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('Payment not found');
    }

    // Check ownership (unless admin)
    if (result.Item.userId !== userId && event.user.role !== 'admin') {
      return errorResponse('Unauthorized', 403);
    }

    // Remove sensitive data
    const { stripeClientSecret, ...paymentData } = result.Item;

    return successResponse(paymentData);
  } catch (error) {
    console.error('Get payment status error:', error);
    return errorResponse('Failed to get payment status', 500);
  }
};

/**
 * Process Refund Handler (Admin only)
 */
const processRefundHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);
    const { paymentId, amount, reason } = body;

    if (!paymentId) {
      return errorResponse('Payment ID is required', 400);
    }

    // Get payment record
    const paymentResult = await dynamoDB.get({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId }
    }).promise();

    if (!paymentResult.Item) {
      return notFoundResponse('Payment not found');
    }

    const payment = paymentResult.Item;

    if (payment.status !== 'completed') {
      return errorResponse('Can only refund completed payments', 400);
    }

    // Create refund in Stripe
    const refund = await stripe.refunds.create({
      payment_intent: payment.stripePaymentIntentId,
      amount: amount ? Math.round(amount * 100) : undefined, // Partial or full refund
      reason: reason || 'requested_by_customer'
    });

    // Update payment status
    await dynamoDB.update({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId },
      UpdateExpression: 'SET #status = :status, refundId = :refundId, refundAmount = :refundAmount, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'refunded',
        ':refundId': refund.id,
        ':refundAmount': amount || payment.amount,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    // Update order status
    await dynamoDB.update({
      TableName: env.ORDERS_TABLE,
      Key: { orderId: payment.orderId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'refunded',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse({
      paymentId,
      refundId: refund.id,
      refundAmount: amount || payment.amount
    }, 200, 'Refund processed successfully');
  } catch (error) {
    console.error('Process refund error:', error);
    return errorResponse('Failed to process refund', 500);
  }
};

/**
 * Stripe Webhook Handler
 */
const webhookHandler = async (event) => {
  try {
    const sig = event.headers['Stripe-Signature'] || event.headers['stripe-signature'];
    let stripeEvent;

    try {
      stripeEvent = stripe.webhooks.constructEvent(
        event.body,
        sig,
        env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return errorResponse('Invalid signature', 400);
    }

    // Handle the event
    switch (stripeEvent.type) {
      case 'payment_intent.succeeded':
        await handlePaymentSuccess(stripeEvent.data.object);
        break;
      case 'payment_intent.payment_failed':
        await handlePaymentFailure(stripeEvent.data.object);
        break;
      default:
        console.log(`Unhandled event type: ${stripeEvent.type}`);
    }

    return successResponse({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return errorResponse('Webhook processing failed', 500);
  }
};

/**
 * Handle successful payment
 */
const handlePaymentSuccess = async (paymentIntent) => {
  const { orderId } = paymentIntent.metadata;

  // Find payment by Stripe payment intent ID
  const scanResult = await dynamoDB.scan({
    TableName: PAYMENTS_TABLE,
    FilterExpression: 'stripePaymentIntentId = :intentId',
    ExpressionAttributeValues: {
      ':intentId': paymentIntent.id
    }
  }).promise();

  if (scanResult.Items && scanResult.Items.length > 0) {
    const payment = scanResult.Items[0];

    // Update payment status
    await dynamoDB.update({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId: payment.paymentId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'completed',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    // Update order status
    await dynamoDB.update({
      TableName: env.ORDERS_TABLE,
      Key: { orderId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'confirmed',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();
  }
};

/**
 * Handle failed payment
 */
const handlePaymentFailure = async (paymentIntent) => {
  // Find payment by Stripe payment intent ID
  const scanResult = await dynamoDB.scan({
    TableName: PAYMENTS_TABLE,
    FilterExpression: 'stripePaymentIntentId = :intentId',
    ExpressionAttributeValues: {
      ':intentId': paymentIntent.id
    }
  }).promise();

  if (scanResult.Items && scanResult.Items.length > 0) {
    const payment = scanResult.Items[0];

    // Update payment status
    await dynamoDB.update({
      TableName: PAYMENTS_TABLE,
      Key: { paymentId: payment.paymentId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'failed',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();
  }
};

module.exports.createPaymentIntent = authMiddleware()(createPaymentIntentHandler);
module.exports.confirmPayment = authMiddleware()(confirmPaymentHandler);
module.exports.getPaymentStatus = authMiddleware()(getPaymentStatusHandler);
module.exports.processRefund = authMiddleware('admin')(processRefundHandler);
module.exports.webhook = webhookHandler;
