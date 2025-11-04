const { v4: uuidv4 } = require('uuid');
const { dynamoDB } = require('../../../shared/config/database');
const { authMiddleware } = require('../../../shared/middleware/auth');
const { successResponse, errorResponse, notFoundResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

const CATEGORIES_TABLE = `${env.PRODUCTS_TABLE}-categories`;

/**
 * Create Category Handler (Admin only)
 */
const createCategoryHandler = async (event) => {
  try {
    const body = JSON.parse(event.body);
    const { name, description, parentCategoryId } = body;

    if (!name) {
      return errorResponse('Category name is required', 400);
    }

    const categoryId = uuidv4();
    const timestamp = new Date().toISOString();

    const category = {
      categoryId,
      name,
      description: description || '',
      parentCategoryId: parentCategoryId || null,
      productCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    await dynamoDB.put({
      TableName: CATEGORIES_TABLE,
      Item: category
    }).promise();

    return successResponse(category, 201, 'Category created successfully');
  } catch (error) {
    console.error('Create category error:', error);
    return errorResponse('Failed to create category', 500);
  }
};

/**
 * Get All Categories Handler
 */
const getCategoriesHandler = async (event) => {
  try {
    const result = await dynamoDB.scan({
      TableName: CATEGORIES_TABLE
    }).promise();

    // Organize into hierarchy
    const categories = result.Items;
    const categoryMap = {};
    const rootCategories = [];

    // First pass: create category map
    categories.forEach(category => {
      categoryMap[category.categoryId] = { ...category, children: [] };
    });

    // Second pass: build hierarchy
    categories.forEach(category => {
      if (category.parentCategoryId && categoryMap[category.parentCategoryId]) {
        categoryMap[category.parentCategoryId].children.push(categoryMap[category.categoryId]);
      } else {
        rootCategories.push(categoryMap[category.categoryId]);
      }
    });

    return successResponse({
      categories: rootCategories,
      totalCount: categories.length
    });
  } catch (error) {
    console.error('Get categories error:', error);
    return errorResponse('Failed to get categories', 500);
  }
};

/**
 * Get Category by ID Handler
 */
const getCategoryByIdHandler = async (event) => {
  try {
    const categoryId = event.pathParameters.id;

    const result = await dynamoDB.get({
      TableName: CATEGORIES_TABLE,
      Key: { categoryId }
    }).promise();

    if (!result.Item) {
      return notFoundResponse('Category not found');
    }

    return successResponse(result.Item);
  } catch (error) {
    console.error('Get category error:', error);
    return errorResponse('Failed to get category', 500);
  }
};

/**
 * Update Category Handler (Admin only)
 */
const updateCategoryHandler = async (event) => {
  try {
    const categoryId = event.pathParameters.id;
    const body = JSON.parse(event.body);

    const allowedFields = ['name', 'description', 'parentCategoryId'];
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
      TableName: CATEGORIES_TABLE,
      Key: { categoryId },
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW'
    }).promise();

    return successResponse(result.Attributes, 200, 'Category updated successfully');
  } catch (error) {
    console.error('Update category error:', error);
    return errorResponse('Failed to update category', 500);
  }
};

/**
 * Delete Category Handler (Admin only)
 */
const deleteCategoryHandler = async (event) => {
  try {
    const categoryId = event.pathParameters.id;

    // Check if category has products
    const products = await dynamoDB.scan({
      TableName: env.PRODUCTS_TABLE,
      FilterExpression: 'categoryId = :categoryId',
      ExpressionAttributeValues: {
        ':categoryId': categoryId
      }
    }).promise();

    if (products.Items && products.Items.length > 0) {
      return errorResponse('Cannot delete category with products', 400);
    }

    await dynamoDB.delete({
      TableName: CATEGORIES_TABLE,
      Key: { categoryId }
    }).promise();

    return successResponse(null, 200, 'Category deleted successfully');
  } catch (error) {
    console.error('Delete category error:', error);
    return errorResponse('Failed to delete category', 500);
  }
};

module.exports.createCategory = authMiddleware('admin')(createCategoryHandler);
module.exports.getCategories = getCategoriesHandler;
module.exports.getCategoryById = getCategoryByIdHandler;
module.exports.updateCategory = authMiddleware('admin')(updateCategoryHandler);
module.exports.deleteCategory = authMiddleware('admin')(deleteCategoryHandler);
