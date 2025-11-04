const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { validate, schemas } = require('../../../shared/utils/validation');
const { successResponse, errorResponse, notFoundResponse, validationErrorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Create Product Handler (Admin only)
 */
const createProductHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);

    // Validate input
    const validation = validate(schemas.productCreate, body);
    if (!validation.isValid) {
      return validationErrorResponse(validation.errors);
    }

    const productId = uuidv4();
    const timestamp = new Date().toISOString();

    const product = {
      productId,
      ...validation.value,
      status: 'active',
      views: 0,
      sales: 0,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: env.PRODUCTS_TABLE,
      Item: product
    }).promise();

    return successResponse(product, 201, 'Product created successfully');
  } catch (error) {
    console.error('Create product error:', error);
    return errorResponse('Failed to create product', 500);
  }
};

/**
 * Get All Products Handler
 */
const getProductsHandler = async (event) => {
  try {
    const queryParams = event.queryStringParameters || {};
    const page = parseInt(queryParams.page) || 1;
    const limit = parseInt(queryParams.limit) || 20;

    // Build scan parameters
    const scanParams = {
      TableName: env.PRODUCTS_TABLE,
      Limit: limit
    };

    // Add filters
    if (queryParams.categoryId) {
      scanParams.FilterExpression = 'categoryId = :categoryId AND #status = :status';
      scanParams.ExpressionAttributeNames = { '#status': 'status' };
      scanParams.ExpressionAttributeValues = {
        ':categoryId': queryParams.categoryId,
        ':status': 'active'
      };
    } else {
      scanParams.FilterExpression = '#status = :status';
      scanParams.ExpressionAttributeNames = { '#status': 'status' };
      scanParams.ExpressionAttributeValues = {
        ':status': 'active'
      };
    }

    // Handle pagination
    if (queryParams.lastKey) {
      scanParams.ExclusiveStartKey = JSON.parse(
        Buffer.from(queryParams.lastKey, 'base64').toString()
      );
    }

    const result = await dynamoDB.scan(scanParams).promise();

    // Prepare pagination response
    const response = {
      products: result.Items,
      count: result.Items.length,
      lastKey: result.LastEvaluatedKey
        ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64')
        : null
    };

    return successResponse(response);
  } catch (error) {
    console.error('Get products error:', error);
    return errorResponse('Failed to get products', 500);
  }
};

/**
 * Get Product by ID Handler
 */
const getProductByIdHandler = async (event) => {
  try {
    const productId = event.pathParameters.id;

    const result = await dynamoDB.get({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('Product not found');
    }

    // Increment view count
    await dynamoDB.update({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId },
      UpdateExpression: 'SET #views = #views + :inc',
      ExpressionAttributeNames: { '#views': 'views' },
      ExpressionAttributeValues: { ':inc': 1 }
    }).promise();

    return successResponse(result.Item);
  } catch (error) {
    console.error('Get product error:', error);
    return errorResponse('Failed to get product', 500);
  }
};

/**
 * Update Product Handler (Admin only)
 */
const updateProductHandler = async (event) => {
  try {
    const productId = event.pathParameters.id;
    const body = JSON.parse(event.body);

    // Allowed fields to update
    const allowedFields = ['name', 'description', 'price', 'stock', 'categoryId', 'images'];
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
      TableName: env.PRODUCTS_TABLE,
      Key: { productId },
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW'
    }).promise();

    return successResponse(result.Attributes, 200, 'Product updated successfully');
  } catch (error) {
    console.error('Update product error:', error);
    return errorResponse('Failed to update product', 500);
  }
};

/**
 * Delete Product Handler (Admin only)
 */
const deleteProductHandler = async (event) => {
  try {
    const productId = event.pathParameters.id;

    // Soft delete - mark as inactive
    await dynamoDB.update({
      TableName: env.PRODUCTS_TABLE,
      Key: { productId },
      UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':status': 'inactive',
        ':updatedAt': new Date().toISOString()
      }
    }).promise();

    return successResponse(null, 200, 'Product deleted successfully');
  } catch (error) {
    console.error('Delete product error:', error);
    return errorResponse('Failed to delete product', 500);
  }
};

// Export handlers with appropriate middleware
module.exports.createProduct = authMiddleware('admin')(createProductHandler);
module.exports.getProducts = getProductsHandler;
module.exports.getProductById = getProductByIdHandler;
module.exports.updateProduct = authMiddleware('admin')(updateProductHandler);
module.exports.deleteProduct = authMiddleware('admin')(deleteProductHandler);
