const { dynamoDB } = require('../../../shared/config/database');
const { comparePassword, generateAccessToken, generateRefreshToken } = require('../../../shared/utils/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, validationErrorResponse, unauthorizedResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * User Login Handler
 */
module.exports.handler = async (event) => {
  try {
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.userLogin, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const { email, password } = validation.value;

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
      return unauthorizedResponse('Invalid email or password');
    }

    const user = result.Items[0];

    // Check if user is active
    if (!user.isActive) {
      return unauthorizedResponse('Account is deactivated');
    }

    // Verify password
    const isPasswordValid = await comparePassword(password, user.passwordHash);
    if (!isPasswordValid) {
      return unauthorizedResponse('Invalid email or password');
    }

    // Generate tokens
    const tokenPayload = {
      userId: user.userId,
      email: user.email,
      role: user.role
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    // Update last login
    await dynamoDB.update({
      TableName: env.USERS_TABLE,
      Key: { userId: user.userId },
      UpdateExpression: 'SET lastLogin = :lastLogin',
      ExpressionAttributeValues: {
        ':lastLogin': new Date().toISOString()
      }
    }).promise();

    // Return user and tokens
    const { passwordHash, ...userResponse } = user;

    return successResponse({
      user: userResponse,
      accessToken,
      refreshToken
    }, 200, 'Login successful');
  } catch (error) {
    console.error('Login error:', error);
    return errorResponse('Failed to login', 500);
  }
};
