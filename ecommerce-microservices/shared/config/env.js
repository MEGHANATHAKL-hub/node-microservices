module.exports = {
  // Application
  NODE_ENV: process.env.NODE_ENV || 'development',
  STAGE: process.env.STAGE || 'dev',

  // AWS
  AWS_REGION: process.env.AWS_REGION || 'us-east-1',

  // JWT
  JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Database
  USERS_TABLE: process.env.USERS_TABLE || 'ecommerce-users',
  PRODUCTS_TABLE: process.env.PRODUCTS_TABLE || 'ecommerce-products',
  CART_TABLE: process.env.CART_TABLE || 'ecommerce-cart',
  ORDERS_TABLE: process.env.ORDERS_TABLE || 'ecommerce-orders',
  REVIEWS_TABLE: process.env.REVIEWS_TABLE || 'ecommerce-reviews',

  // RDS
  RDS_HOST: process.env.RDS_HOST,
  RDS_PORT: process.env.RDS_PORT || 5432,
  RDS_DATABASE: process.env.RDS_DATABASE || 'ecommerce',
  RDS_USER: process.env.RDS_USER,
  RDS_PASSWORD: process.env.RDS_PASSWORD,

  // S3
  S3_BUCKET: process.env.S3_BUCKET || 'ecommerce-assets',

  // Stripe
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,

  // Email (SES)
  EMAIL_FROM: process.env.EMAIL_FROM || 'noreply@ecommerce.com',

  // Twilio
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER,

  // Queue
  NOTIFICATION_QUEUE_URL: process.env.NOTIFICATION_QUEUE_URL,
  ORDER_QUEUE_URL: process.env.ORDER_QUEUE_URL,

  // OpenSearch
  OPENSEARCH_ENDPOINT: process.env.OPENSEARCH_ENDPOINT,

  // Redis
  REDIS_HOST: process.env.REDIS_HOST,
  REDIS_PORT: process.env.REDIS_PORT || 6379
};
