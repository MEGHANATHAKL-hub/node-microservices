const { dynamoDB } = require('../../../shared/config/database');
const { successResponse, errorResponse } = require('../../../shared/utils/response');
const env = require('../../../shared/config/env');

/**
 * Search Products Handler
 * Simple DynamoDB scan-based search (for production, use OpenSearch/Elasticsearch)
 */
const searchProductsHandler = async (event) => {
  try {
    const queryParams = event.queryStringParameters || {};
    const query = queryParams.q || '';
    const category = queryParams.category;
    const minPrice = parseFloat(queryParams.minPrice) || 0;
    const maxPrice = parseFloat(queryParams.maxPrice) || Number.MAX_SAFE_INTEGER;
    const sortBy = queryParams.sortBy || 'relevance';

    let filterExpression = '#status = :status AND price BETWEEN :minPrice AND :maxPrice';
    const expressionAttributeNames = { '#status': 'status' };
    const expressionAttributeValues = {
      ':status': 'active',
      ':minPrice': minPrice,
      ':maxPrice': maxPrice
    };

    // Add category filter if provided
    if (category) {
      filterExpression += ' AND categoryId = :category';
      expressionAttributeValues[':category'] = category;
    }

    // Scan products
    const result = await dynamoDB.scan({
      TableName: env.PRODUCTS_TABLE,
      FilterExpression: filterExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues
    }).promise();

    let products = result.Items || [];

    // Filter by search query (simple text matching)
    if (query) {
      const searchTerms = query.toLowerCase().split(' ');
      products = products.filter(product => {
        const searchableText = `${product.name} ${product.description}`.toLowerCase();
        return searchTerms.some(term => searchableText.includes(term));
      });
    }

    // Sort results
    switch (sortBy) {
      case 'price-asc':
        products.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        products.sort((a, b) => b.price - a.price);
        break;
      case 'popularity':
        products.sort((a, b) => (b.sales || 0) - (a.sales || 0));
        break;
      case 'rating':
        products.sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0));
        break;
      case 'newest':
        products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      default:
        // Relevance sorting (simple implementation)
        if (query) {
          products.sort((a, b) => {
            const aScore = (a.name.toLowerCase().includes(query.toLowerCase()) ? 2 : 0) + (a.description.toLowerCase().includes(query.toLowerCase()) ? 1 : 0);
            const bScore = (b.name.toLowerCase().includes(query.toLowerCase()) ? 2 : 0) + (b.description.toLowerCase().includes(query.toLowerCase()) ? 1 : 0);
            return bScore - aScore;
          });
        }
    }

    return successResponse({
      products,
      count: products.length,
      query,
      filters: {
        category,
        minPrice,
        maxPrice,
        sortBy
      }
    });
  } catch (error) {
    console.error('Search products error:', error);
    return errorResponse('Failed to search products', 500);
  }
};

/**
 * Autocomplete Handler
 */
const autocompleteHandler = async (event) => {
  try {
    const queryParams = event.queryStringParameters || {};
    const query = queryParams.q || '';

    if (query.length < 2) {
      return successResponse({ suggestions: [] });
    }

    // Get products matching query
    const result = await dynamoDB.scan({
      TableName: env.PRODUCTS_TABLE,
      FilterExpression: '#status = :status',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':status': 'active' },
      ProjectionExpression: 'productId, #name',
      ExpressionAttributeNames: { '#name': 'name', '#status': 'status' }
    }).promise();

    const products = result.Items || [];
    const suggestions = products
      .filter(product => product.name.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 10)
      .map(product => ({
        productId: product.productId,
        name: product.name
      }));

    return successResponse({ suggestions, query });
  } catch (error) {
    console.error('Autocomplete error:', error);
    return errorResponse('Failed to get suggestions', 500);
  }
};

/**
 * Get Search Filters Handler
 */
const getFiltersHandler = async (event) => {
  try {
    // Get all categories
    const categoriesResult = await dynamoDB.scan({
      TableName: `${env.PRODUCTS_TABLE}-categories`,
      ProjectionExpression: 'categoryId, #name',
      ExpressionAttributeNames: { '#name': 'name' }
    }).promise();

    // Get price range
    const productsResult = await dynamoDB.scan({
      TableName: env.PRODUCTS_TABLE,
      FilterExpression: '#status = :status',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':status': 'active' },
      ProjectionExpression: 'price'
    }).promise();

    const prices = (productsResult.Items || []).map(p => p.price);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

    return successResponse({
      categories: categoriesResult.Items || [],
      priceRange: {
        min: minPrice,
        max: maxPrice
      },
      sortOptions: [
        { value: 'relevance', label: 'Relevance' },
        { value: 'price-asc', label: 'Price: Low to High' },
        { value: 'price-desc', label: 'Price: High to Low' },
        { value: 'popularity', label: 'Most Popular' },
        { value: 'rating', label: 'Highest Rated' },
        { value: 'newest', label: 'Newest' }
      ]
    });
  } catch (error) {
    console.error('Get filters error:', error);
    return errorResponse('Failed to get filters', 500);
  }
};

module.exports.searchProducts = searchProductsHandler;
module.exports.autocomplete = autocompleteHandler;
module.exports.getFilters = getFiltersHandler;
