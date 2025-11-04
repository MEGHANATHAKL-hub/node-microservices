const AWS = require('aws-sdk');

// DynamoDB Configuration
const dynamoDB = new AWS.DynamoDB.DocumentClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.IS_OFFLINE && {
    endpoint: 'http://localhost:8000',
    accessKeyId: 'local',
    secretAccessKey: 'local'
  })
});

// RDS Configuration (using PostgreSQL)
const rdsConfig = {
  host: process.env.RDS_HOST,
  port: process.env.RDS_PORT || 5432,
  database: process.env.RDS_DATABASE,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  ssl: process.env.NODE_ENV === 'production'
};

// S3 Configuration
const s3 = new AWS.S3({
  region: process.env.AWS_REGION || 'us-east-1'
});

// SQS Configuration
const sqs = new AWS.SQS({
  region: process.env.AWS_REGION || 'us-east-1'
});

// SNS Configuration
const sns = new AWS.SNS({
  region: process.env.AWS_REGION || 'us-east-1'
});

// EventBridge Configuration
const eventBridge = new AWS.EventBridge({
  region: process.env.AWS_REGION || 'us-east-1'
});

module.exports = {
  dynamoDB,
  rdsConfig,
  s3,
  sqs,
  sns,
  eventBridge
};
