const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { successResponse, errorResponse, notFoundResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Get User Profile Handler
 */
const getProfileHandler = async (event) => {
  try {
    const userId = event.user.userId;

    const result = await dynamoDB.get({
      TableName: env.USERS_TABLE,
      Key: { userId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('User not found');
    }

    // Remove sensitive data
    const { passwordHash, ...userProfile } = result.Item;

    return successResponse(userProfile);
  } catch (error) {
    console.error('Get profile error:', error);
    return errorResponse('Failed to get profile', 500);
  }
};

/**
 * Update User Profile Handler
 */
const updateProfileHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);

    // Allowed fields to update
    const allowedFields = ['name', 'phone', 'address'];
    const updates = {};

    allowedFields.forEach(field => {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    });

    if (Object.keys(updates).length === 0) {
      return errorResponse('No valid fields to update', 400);
    }

    // Build update expression
    const updateExpression = 'SET ' + Object.keys(updates).map(key => `#${key} = :${key}`).join(', ') + ', updatedAt = :updatedAt';
    const expressionAttributeNames = {};
    const expressionAttributeValues = { ':updatedAt': new Date().toISOString() };

    Object.keys(updates).forEach(key => {
      expressionAttributeNames[`#${key}`] = key;
      expressionAttributeValues[`:${key}`] = updates[key];
    });

    const result = await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId },
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW'
    }).promise();

    // Remove sensitive data
    const { passwordHash, ...updatedProfile } = result.Attributes;

    return successResponse(updatedProfile, 200, 'Profile updated successfully');
  } catch (error) {
    console.error('Update profile error:', error);
    return errorResponse('Failed to update profile', 500);
  }
};

/**
 * Delete User Account Handler
 */
const deleteAccountHandler = async (event) => {
  try {
    const userId = event.user.userId;

    // Soft delete - mark as inactive
    await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId },
      UpdateExpression: 'SET isActive = :isActive, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':isActive': false,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse(null, 200, 'Account deleted successfully');
  } catch (error) {
    console.error('Delete account error:', error);
    return errorResponse('Failed to delete account', 500);
  }
};

// Apply authentication middleware
module.exports.getProfile = authMiddleware()(getProfileHandler);
module.exports.updateProfile = authMiddleware()(updateProfileHandler);
module.exports.deleteAccount = authMiddleware()(deleteAccountHandler);
