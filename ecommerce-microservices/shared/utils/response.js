/**
 * Standard API Response Utilities
 */

const successResponse = (data, statusCode = 200, message = 'Success') => {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': true
    },
    body: JSON.stringify({
      success: true,
      message,
      data
    })
  };
};

const errorResponse = (message, statusCode = 500, errors = null) => {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': true
    },
    body: JSON.stringify({
      success: false,
      message,
      errors
    })
  };
};

const validationErrorResponse = (errors) => {
  return errorResponse('Validation failed', 400, errors);
};

const unauthorizedResponse = (message = 'Unauthorized') => {
  return errorResponse(message, 401);
};

const forbiddenResponse = (message = 'Forbidden') => {
  return errorResponse(message, 403);
};

const notFoundResponse = (message = 'Resource not found') => {
  return errorResponse(message, 404);
};

const conflictResponse = (message = 'Resource already exists') => {
  return errorResponse(message, 409);
};

module.exports = {
  successResponse,
  errorResponse,
  validationErrorResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  conflictResponse
};
