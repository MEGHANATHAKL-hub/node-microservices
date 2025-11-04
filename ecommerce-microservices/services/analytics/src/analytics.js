const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { successResponse, errorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

const ANALYTICS_TABLE = 'ecommerce-analytics';

/**
 * Track Event Handler
 */
const trackEventHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);
    const { eventType, eventData } = body;
    const userId = event.user?.userId || 'anonymous';

    const analyticsEvent = {
      eventId: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      eventType,
      eventData,
      timestamp: new Date().toISOString(),
      userAgent: event.headers?.['User-Agent'] || 'unknown',
      ipAddress: event.requestContext?.identity?.sourceIp || 'unknown'
    };

    await dynamoDB.put({
      TableName: ANALYTICS_TABLE,
      Item: analyticsEvent
    }).promise();

    return successResponse({ tracked: true }, 200, 'Event tracked successfully');
  } catch (error) {
    console.error('Track event error:', error);
    return errorResponse('Failed to track event', 500);
  }
};

/**
 * Get Dashboard Analytics (Admin only)
 */
const getDashboardHandler = async (event) => {
  try {
    const queryParams = event.queryStringParameters || {};
    const startDate = queryParams.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = queryParams.endDate || new Date().toISOString();

    // Get total orders
    const ordersResult = await dynamoDB.scan({
      TableName: env.ORDERS_TABLE,
      FilterExpression: 'createdAt BETWEEN :start AND :end',
      ExpressionAttributeValues: {
        ':start': startDate,
        ':end': endDate
      }
    }).promise();

    const orders = ordersResult.Items || [];
    const totalRevenue = orders.reduce((sum, order) => sum + (order.total || 0), 0);
    const averageOrderValue = orders.length > 0 ? totalRevenue / orders.length : 0;

    // Get total users registered
    const usersResult = await dynamoDB.scan({
      TableName: env.USERS_TABLE,
      FilterExpression: 'createdAt BETWEEN :start AND :end',
      ExpressionAttributeValues: {
        ':start': startDate,
        ':end': endDate
      }
    }).promise();

    // Get product views
    const productsResult = await dynamoDB.scan({
      TableName: env.PRODUCTS_TABLE,
      ProjectionExpression: 'productId, #name, #views, sales',
      ExpressionAttributeNames: {
        '#name': 'name',
        '#views': 'views'
      }
    }).promise();

    const topProducts = (productsResult.Items || [])
      .sort((a, b) => (b.sales || 0) - (a.sales || 0))
      .slice(0, 10);

    return successResponse({
      summary: {
        totalOrders: orders.length,
        totalRevenue: parseFloat(totalRevenue.toFixed(2)),
        averageOrderValue: parseFloat(averageOrderValue.toFixed(2)),
        newUsers: usersResult.Items?.length || 0
      },
      topProducts,
      dateRange: {
        startDate,
        endDate
      }
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    return errorResponse('Failed to get dashboard data', 500);
  }
};

/**
 * Get Revenue Analytics (Admin only)
 */
const getRevenueHandler = async (event) => {
  try {
    const ordersResult = await dynamoDB.scan({
      TableName: env.ORDERS_TABLE,
      FilterExpression: '#status IN (:completed, :delivered)',
      ExpressionAttributeNames: {
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':completed': 'completed',
        ':delivered': 'delivered'
      }
    }).promise();

    const orders = ordersResult.Items || [];

    // Group by date
    const revenueByDate = {};
    orders.forEach(order => {
      const date = order.createdAt.split('T')[0];
      if (!revenueByDate[date]) {
        revenueByDate[date] = 0;
      }
      revenueByDate[date] += order.total || 0;
    });

    const revenueData = Object.keys(revenueByDate)
      .sort()
      .map(date => ({
        date,
        revenue: parseFloat(revenueByDate[date].toFixed(2))
      }));

    return successResponse({
      revenueByDate: revenueData,
      totalRevenue: orders.reduce((sum, order) => sum + (order.total || 0), 0)
    });
  } catch (error) {
    console.error('Get revenue error:', error);
    return errorResponse('Failed to get revenue data', 500);
  }
};

module.exports.trackEvent = trackEventHandler;
module.exports.getDashboard = authMiddleware('admin')(getDashboardHandler);
module.exports.getRevenue = authMiddleware('admin')(getRevenueHandler);
