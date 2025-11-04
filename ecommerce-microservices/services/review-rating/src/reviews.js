const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, notFoundResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Create Review Handler
 */
const createReviewHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.createReview, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const { productId, rating, title, comment } = validation.value;

    // Check if product exists
    const productResult = await dynamoDB.get({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId }
    }).promise();

    if (!productResult.Item) {
      return notFoundResponse('Product not found');
    }

    // Check if user has purchased the product
    const ordersResult = await dynamoDB.query({
      TableName: env.ORDERS_TABLE,
      IndexName: 'userId-index',
      KeyConditionExpression: 'userId = :userId',
      FilterExpression: 'contains(items, :productId) AND #status IN (:delivered, :completed)',
      ExpressionAttributeNames: {
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':userId': userId,
        ':productId': productId,
        ':delivered': 'delivered',
        ':completed': 'completed'
      }
    }).promise();

    const isVerifiedPurchase = ordersResult.Items && ordersResult.Items.length > 0;

    // Check if user already reviewed this product
    const existingReview = await dynamoDB.query({
      TableName: env.REVIEWS_TABLE,
      IndexName: 'productId-userId-index',
      KeyConditionExpression: 'productId = :productId AND userId = :userId',
      ExpressionAttributeValues: {
        ':productId': productId,
        ':userId': userId
      }
    }).promise();

    if (existingReview.Items && existingReview.Items.length > 0) {
      return errorResponse('You have already reviewed this product', 409);
    }

    // Create review
    const reviewId = uuidv4();
    const timestamp = new Date().toISOString();

    const review = {
      reviewId,
      productId,
      userId,
      rating,
      title: title || '',
      comment,
      isVerifiedPurchase,
      helpfulCount: 0,
      reportCount: 0,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: env.REVIEWS_TABLE,
      Item: review
    }).promise();

    // Update product rating
    await updateProductRating(productId);

    return successResponse(review, 201, 'Review created successfully');
  } catch (error) {
    console.error('Create review error:', error);
    return errorResponse('Failed to create review', 500);
  }
};

/**
 * Get Product Reviews Handler
 */
const getProductReviewsHandler = async (event) => {
  try {
    const productId = event.pathParameters.productId;
    const queryParams = event.queryStringParameters || {};
    const limit = parseInt(queryParams.limit) || 20;

    const params = {
      TableName: env.REVIEWS_TABLE,
      IndexName: 'productId-index',
      KeyConditionExpression: 'productId = :productId',
      FilterExpression: '#status = :status',
      ExpressionAttributeNames: {
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':productId': productId,
        ':status': 'active'
      },
      Limit: limit
    };

    const result = await dynamoDB.query(params).promise();

    // Calculate rating distribution
    const reviews = result.Items || [];
    const ratingDistribution = {
      5: 0, 4: 0, 3: 0, 2: 0, 1: 0
    };

    reviews.forEach(review => {
      ratingDistribution[review.rating]++;
    });

    const averageRating = reviews.length > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;

    return successResponse({
      reviews,
      summary: {
        totalReviews: reviews.length,
        averageRating: parseFloat(averageRating.toFixed(2)),
        ratingDistribution
      }
    });
  } catch (error) {
    console.error('Get reviews error:', error);
    return errorResponse('Failed to get reviews', 500);
  }
};

/**
 * Update Review Handler
 */
const updateReviewHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const reviewId = event.pathParameters.id;
    const body = JSON.parse(event.body);

    // Get review
    const reviewResult = await dynamoDB.get({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId }
    }).promise();

    if (!reviewResult.Item) {
      return notFoundResponse('Review not found');
    }

    // Check ownership
    if (reviewResult.Item.userId !== userId) {
      return errorResponse('Unauthorized', 403);
    }

    const allowedFields = ['rating', 'title', 'comment'];
    const updates = {};

    allowedFields.forEach(field => {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    });

    if (Object.keys(updates).length === 0) {
      return errorResponse('No valid fields to update', 400);
    }

    const updateExpression = 'SET ' + Object.keys(updates).map(key => `#${key} = :${key}`).join(', ') + ', updatedAt = :updatedAt';
    const expressionAttributeNames = {};
    const expressionAttributeValues = { ':updatedAt': new Date().toISOString() };

    Object.keys(updates).forEach(key => {
      expressionAttributeNames[`#${key}`] = key;
      expressionAttributeValues[`:${key}`] = updates[key];
    });

    const result = await dynamoDB.update({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId },
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW'
    }).promise();

    // Update product rating if rating changed
    if (updates.rating !== undefined) {
      await updateProductRating(reviewResult.Item.productId);
    }

    return successResponse(result.Attributes, 200, 'Review updated successfully');
  } catch (error) {
    console.error('Update review error:', error);
    return errorResponse('Failed to update review', 500);
  }
};

/**
 * Delete Review Handler
 */
const deleteReviewHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const reviewId = event.pathParameters.id;

    // Get review
    const reviewResult = await dynamoDB.get({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId }
    }).promise();

    if (!reviewResult.Item) {
      return notFoundResponse('Review not found');
    }

    // Check ownership (or admin)
    if (reviewResult.Item.userId !== userId && event.user.role !== 'admin') {
      return errorResponse('Unauthorized', 403);
    }

    const productId = reviewResult.Item.productId;

    // Soft delete
    await dynamoDB.update({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'deleted',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    // Update product rating
    await updateProductRating(productId);

    return successResponse(null, 200, 'Review deleted successfully');
  } catch (error) {
    console.error('Delete review error:', error);
    return errorResponse('Failed to delete review', 500);
  }
};

/**
 * Mark Review as Helpful Handler
 */
const markHelpfulHandler = async (event) => {
  try {
    const reviewId = event.pathParameters.id;

    await dynamoDB.update({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId },
      UpdateExpression: 'SET helpfulCount = helpfulCount + :inc',
      ExpressionAttributeValues: {
        ':inc': 1
      }
    }).promise();

    return successResponse(null, 200, 'Review marked as helpful');
  } catch (error) {
    console.error('Mark helpful error:', error);
    return errorResponse('Failed to mark review as helpful', 500);
  }
};

/**
 * Report Review Handler
 */
const reportReviewHandler = async (event) => {
  try {
    const reviewId = event.pathParameters.id;
    const body = JSON.parse(event.body);
    const { reason } = body;

    await dynamoDB.update({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId },
      UpdateExpression: 'SET reportCount = reportCount + :inc, lastReportReason = :reason',
      ExpressionAttributeValues: {
        ':inc': 1,
        ':reason': reason || 'No reason provided'
      }
    }).promise();

    // If report count exceeds threshold, flag for review
    const reviewResult = await dynamoDB.get({
      TableName: env.REVIEWS_TABLE,
      Key: { reviewId }
    }).promise();

    if (reviewResult.Item && reviewResult.Item.reportCount >= 5) {
      await dynamoDB.update({
        TableName: env.REVIEWS_TABLE,
        Key: { reviewId },
        UpdateExpression: 'SET #status = :status',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':status': 'flagged'
        }
      }).promise();
    }

    return successResponse(null, 200, 'Review reported successfully');
  } catch (error) {
    console.error('Report review error:', error);
    return errorResponse('Failed to report review', 500);
  }
};

/**
 * Update product rating based on reviews
 */
const updateProductRating = async (productId) => {
  try {
    const reviewsResult = await dynamoDB.query({
      TableName: env.REVIEWS_TABLE,
      IndexName: 'productId-index',
      KeyConditionExpression: 'productId = :productId',
      FilterExpression: '#status = :status',
      ExpressionAttributeNames: {
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':productId': productId,
        ':status': 'active'
      }
    }).promise();

    const reviews = reviewsResult.Items || [];
    const averageRating = reviews.length > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;

    await dynamoDB.update({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId },
      UpdateExpression: 'SET averageRating = :rating, reviewCount = :count',
      ExpressionAttributeValues: {
        ':rating': parseFloat(averageRating.toFixed(2)),
        ':count': reviews.length
      }
    }).promise();
  } catch (error) {
    console.error('Update product rating error:', error);
  }
};

module.exports.createReview = authMiddleware()(createReviewHandler);
module.exports.getProductReviews = getProductReviewsHandler;
module.exports.updateReview = authMiddleware()(updateReviewHandler);
module.exports.deleteReview = authMiddleware()(deleteReviewHandler);
module.exports.markHelpful = authMiddleware()(markHelpfulHandler);
module.exports.reportReview = authMiddleware()(reportReviewHandler);
