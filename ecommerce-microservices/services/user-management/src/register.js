const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { hashPassword } = require('../../../shared/utils/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, conflictResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * User Registration Handler
 */
module.exports.handler = async (event) => {
  try {
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.userRegister, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const { email, password, name, phone } = validation.value;

    // Check if user already exists
    const existingUser = await dynamoDB.query({
      TableName: env.USERS_TABLE,
      IndexName: 'email-index',
      KeyConditionExpression: 'email = :email',
      ExpressionAttributeValues: {
        ':email': email
      }
    }).promise();

    if (existingUser.Items && existingUser.Items.length > 0) {
      return conflictResponse('User with this email already exists');
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const userId = uuidv4();
    const timestamp = new Date().toISOString();

    const user = {
      userId,
      email,
      passwordHash,
      name,
      phone: phone || null,
      role: 'user',
      isVerified: false,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: env.USERS_TABLE,
      Item: user
    }).promise();

    // TODO: Send verification email (integrate with notification service)
    // await sendVerificationEmail(email, userId);

    // Return user without password
    const { passwordHash: _, ...userResponse } = user;

    return successResponse(userResponse, 201, 'User registered successfully');
  } catch (error) {
    console.error('Registration error:', error);
    return errorResponse('Failed to register user', 500);
  }
};
