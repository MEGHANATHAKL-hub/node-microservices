const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { hashPassword } = require('../../../shared/utils/auth');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { successResponse, errorResponse, notFoundResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Forgot Password Handler
 * Generates a reset token and sends email
 */
const forgotPasswordHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);
    const { email } = body;

    if (!email) {
      return validationErrorResponse([{ field: 'email', message: 'Email is required' }]);
    }

    // Find user by email
    const result = await dynamoDB.query({
      TableName: env.USERS_TABLE,
      IndexName: 'email-index',
      KeyConditionExpression: 'email = :email',
      ExpressionAttributeValues: {
        ':email': email
      }
    }).promise();

    if (!result.Items || result.Items.length === 0) {
      // Return success even if user not found (security best practice)
      return successResponse(null, 200, 'If the email exists, a reset link has been sent');
    }

    const user = result.Items[0];

    // Generate reset token
    const resetToken = uuidv4();
    const resetTokenExpiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour

    // Save reset token
    await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId: user.userId },
      UpdateExpression: 'SET resetToken = :resetToken, resetTokenExpiry = :resetTokenExpiry',
      ExpressionAttributeValues: {
        ':resetToken': resetToken,
        ':resetTokenExpiry': resetTokenExpiry
      }
    }).promise();

    // TODO: Send reset email via notification service
    // await sendPasswordResetEmail(email, resetToken);

    return successResponse(null, 200, 'If the email exists, a reset link has been sent');
  } catch (error) {
    console.error('Forgot password error:', error);
    return errorResponse('Failed to process request', 500);
  }
};

/**
 * Reset Password Handler
 */
const resetPasswordHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);
    const { resetToken, newPassword } = body;

    if (!resetToken || !newPassword) {
      return validationErrorResponse([
        { field: 'resetToken', message: 'Reset token is required' },
        { field: 'newPassword', message: 'New password is required' }
      ]);
    }

    // Password strength validation
    if (newPassword.length < 8 || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(newPassword)) {
      return validationErrorResponse([{
        field: 'newPassword',
        message: 'Password must be at least 8 characters with uppercase, lowercase, and number'
      }]);
    }

    // Find user by reset token
    const result = await dynamoDB.scan({
      TableName: env.USERS_TABLE,
      FilterExpression: 'resetToken = :resetToken',
      ExpressionAttributeValues: {
        ':resetToken': resetToken
      }
    }).promise();

    if (!result.Items || result.Items.length === 0) {
      return errorResponse('Invalid or expired reset token', 400);
    }

    const user = result.Items[0];

    // Check if token is expired
    if (new Date(user.resetTokenExpiry) < new Date()) {
      return errorResponse('Reset token has expired', 400);
    }

    // Hash new password
    const passwordHash = await hashPassword(newPassword);

    // Update password and clear reset token
    await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId: user.userId },
      UpdateExpression: 'SET passwordHash = :passwordHash, resetToken = :null, resetTokenExpiry = :null, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':passwordHash': passwordHash,
        ':null': null,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse(null, 200, 'Password reset successfully');
  } catch (error) {
    console.error('Reset password error:', error);
    return errorResponse('Failed to reset password', 500);
  }
};

/**
 * Change Password Handler (for authenticated users)
 */
const changePasswordHandler = async (event) => {
  try {
    const userId = event.user.userId;
    const body = JSON.parse(event.body);
    const { currentPassword, newPassword } = body;

    if (!currentPassword || !newPassword) {
      return validationErrorResponse([
        { field: 'currentPassword', message: 'Current password is required' },
        { field: 'newPassword', message: 'New password is required' }
      ]);
    }

    // Get user
    const result = await dynamoDB.get({
      TableName: env.USERS_TABLE,
      Key: { userId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('User not found');
    }

    const user = result.Item;

    // Verify current password
    const { comparePassword } = require('../../../shared/utils/auth');
    const isValid = await comparePassword(currentPassword, user.passwordHash);

    if (!isValid) {
      return errorResponse('Current password is incorrect', 400);
    }

    // Hash new password
    const passwordHash = await hashPassword(newPassword);

    // Update password
    await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId },
      UpdateExpression: 'SET passwordHash = :passwordHash, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':passwordHash': passwordHash,
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse(null, 200, 'Password changed successfully');
  } catch (error) {
    console.error('Change password error:', error);
    return errorResponse('Failed to change password', 500);
  }
};

module.exports.forgotPassword = forgotPasswordHandler;
module.exports.resetPassword = resetPasswordHandler;
module.exports.changePassword = authMiddleware()(changePasswordHandler);
