const AWS = require('aws-sdk');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

// Configure AWS
AWS.config.update({ region: process.env.AWS_REGION || 'us-east-1' });
const dynamoDB = new AWS.DynamoDB.DocumentClient();

const stage = process.env.STAGE || 'dev';
const USERS_TABLE = `ecommerce-microservices-${stage}-users`;
const PRODUCTS_TABLE = `ecommerce-microservices-${stage}-products`;
const CATEGORIES_TABLE = `${PRODUCTS_TABLE}-categories`;

/**
 * Seed Categories
 */
const seedCategories = async () => {
  console.log('Seeding categories...');

  const categories = [
    { name: 'Electronics', description: 'Electronic devices and accessories' },
    { name: 'Clothing', description: 'Fashion and apparel' },
    { name: 'Home & Garden', description: 'Home improvement and garden supplies' },
    { name: 'Books', description: 'Books and magazines' },
    { name: 'Sports & Outdoors', description: 'Sports equipment and outdoor gear' }
  ];

  const categoryIds = [];

  for (const cat of categories) {
    const categoryId = uuidv4();
    categoryIds.push({ id: categoryId, name: cat.name });

    await dynamoDB.put({
      TableName: CATEGORIES_TABLE,
      Item: {
        categoryId,
        name: cat.name,
        description: cat.description,
        parentCategoryId: null,
        productCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }).promise();

    console.log(`Created category: ${cat.name}`);
  }

  return categoryIds;
};

/**
 * Seed Products
 */
const seedProducts = async (categoryIds) => {
  console.log('Seeding products...');

  const products = [
    {
      name: 'Wireless Bluetooth Headphones',
      description: 'High-quality wireless headphones with noise cancellation',
      price: 79.99,
      sku: 'WBH-001',
      category: 'Electronics',
      stock: 50,
      images: ['https://example.com/headphones.jpg']
    },
    {
      name: 'Smart Watch',
      description: 'Fitness tracking smart watch with heart rate monitor',
      price: 199.99,
      sku: 'SW-001',
      category: 'Electronics',
      stock: 30,
      images: ['https://example.com/smartwatch.jpg']
    },
    {
      name: 'Cotton T-Shirt',
      description: 'Comfortable cotton t-shirt in various colors',
      price: 19.99,
      sku: 'TS-001',
      category: 'Clothing',
      stock: 100,
      images: ['https://example.com/tshirt.jpg']
    },
    {
      name: 'Running Shoes',
      description: 'Lightweight running shoes for maximum comfort',
      price: 89.99,
      sku: 'RS-001',
      category: 'Sports & Outdoors',
      stock: 45,
      images: ['https://example.com/shoes.jpg']
    },
    {
      name: 'LED Desk Lamp',
      description: 'Adjustable LED desk lamp with multiple brightness levels',
      price: 34.99,
      sku: 'DL-001',
      category: 'Home & Garden',
      stock: 60,
      images: ['https://example.com/lamp.jpg']
    },
    {
      name: 'JavaScript Programming Book',
      description: 'Comprehensive guide to modern JavaScript',
      price: 29.99,
      sku: 'BK-001',
      category: 'Books',
      stock: 25,
      images: ['https://example.com/book.jpg']
    }
  ];

  for (const product of products) {
    const categoryId = categoryIds.find(c => c.name === product.category)?.id;

    await dynamoDB.put({
      TableName: PRODUCTS_TABLE,
      Item: {
        productId: uuidv4(),
        name: product.name,
        description: product.description,
        price: product.price,
        sku: product.sku,
        categoryId,
        stock: product.stock,
        images: product.images,
        status: 'active',
        views: 0,
        sales: 0,
        averageRating: 0,
        reviewCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }).promise();

    console.log(`Created product: ${product.name}`);
  }
};

/**
 * Seed Admin User
 */
const seedAdminUser = async () => {
  console.log('Seeding admin user...');

  const passwordHash = await bcrypt.hash('admin123', 10);

  await dynamoDB.put({
    TableName: USERS_TABLE,
    Item: {
      userId: uuidv4(),
      email: 'admin@ecommerce.com',
      passwordHash,
      name: 'Admin User',
      phone: '+1234567890',
      role: 'admin',
      isVerified: true,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  }).promise();

  console.log('Created admin user: admin@ecommerce.com (password: admin123)');
};

/**
 * Main seed function
 */
const main = async () => {
  try {
    console.log('Starting database seeding...\n');

    // Seed categories first
    const categoryIds = await seedCategories();
    console.log('');

    // Seed products
    await seedProducts(categoryIds);
    console.log('');

    // Seed admin user
    await seedAdminUser();
    console.log('');

    console.log('Database seeding completed successfully!');
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
};

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { seedCategories, seedProducts, seedAdminUser };
