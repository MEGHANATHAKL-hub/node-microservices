const { verifyAccessToken, extractToken } = require('../utils/auth');
const { unauthorizedResponse, forbiddenResponse } = require('../utils/response');

/**
 * Authentication middleware for Lambda functions
 */
const authenticate = (handler) => {
  return async (event, context) => {
    try {
      const token = extractToken(event.headers?.Authorization || event.headers?.authorization);

      if (!token) {
        return unauthorizedResponse('No token provided');
      }

      const decoded = verifyAccessToken(token);

      // Attach user info to event
      event.user = {
        userId: decoded.userId,
        email: decoded.email,
        role: decoded.role || 'user'
      };

      // Call the actual handler
      return await handler(event, context);
    } catch (error) {
      return unauthorizedResponse(error.message);
    }
  };
};

/**
 * Authorization middleware - check user role
 */
const authorize = (...roles) => {
  return (handler) => {
    return async (event, context) => {
      if (!event.user) {
        return unauthorizedResponse('Authentication required');
      }

      if (roles.length && !roles.includes(event.user.role)) {
        return forbiddenResponse('Insufficient permissions');
      }

      return await handler(event, context);
    };
  };
};

/**
 * Combined auth middleware
 */
const authMiddleware = (...roles) => {
  return (handler) => {
    return authenticate(async (event, context) => {
      if (roles.length && !roles.includes(event.user.role)) {
        return forbiddenResponse('Insufficient permissions');
      }
      return await handler(event, context);
    });
  };
};

module.exports = {
  authenticate,
  authorize,
  authMiddleware
};
