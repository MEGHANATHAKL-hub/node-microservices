# E-Commerce Microservices Platform

A complete serverless e-commerce application built with AWS Lambda microservices, DynamoDB, API Gateway, and the Serverless Framework.

## Architecture Overview

This application consists of 11 microservices:

1. **User Management** - Authentication, registration, profile management
2. **Product Catalog** - Product and category management
3. **Shopping Cart** - Cart operations and management
4. **Order Management** - Order creation, tracking, and management
5. **Payment Processing** - Stripe integration for payments
6. **Notification** - Email notifications via AWS SES
7. **Review & Rating** - Product reviews and ratings
8. **Shipping** - Shipping calculations and tracking
9. **Analytics** - Business analytics and reporting
10. **Search** - Product search and filtering
11. **Recommendation** - Product recommendations

## Technology Stack

- **Runtime**: Node.js 18.x
- **Framework**: Serverless Framework v3
- **Database**: AWS DynamoDB
- **Storage**: AWS S3
- **Email**: AWS SES
- **Events**: AWS EventBridge
- **Payment**: Stripe
- **Authentication**: JWT (JSON Web Tokens)

## Project Structure

```
ecommerce-microservices/
├── services/
│   ├── user-management/
│   │   └── src/
│   │       ├── register.js
│   │       ├── login.js
│   │       ├── profile.js
│   │       └── password.js
│   ├── product-catalog/
│   │   └── src/
│   │       ├── products.js
│   │       └── categories.js
│   ├── shopping-cart/
│   │   └── src/
│   │       └── cart.js
│   ├── order-management/
│   │   └── src/
│   │       └── orders.js
│   ├── payment-processing/
│   │   └── src/
│   │       └── payments.js
│   ├── notification/
│   │   └── src/
│   │       └── email.js
│   ├── review-rating/
│   │   └── src/
│   │       └── reviews.js
│   ├── analytics/
│   │   └── src/
│   │       └── analytics.js
│   └── search/
│       └── src/
│           └── search.js
├── shared/
│   ├── config/
│   │   ├── database.js
│   │   └── env.js
│   ├── middleware/
│   │   └── auth.js
│   └── utils/
│       ├── auth.js
│       ├── response.js
│       └── validation.js
├── scripts/
│   └── seed-data.js
├── serverless.yml
├── package.json
└── README.md
```

## Prerequisites

- Node.js 18.x or higher
- AWS Account with CLI configured
- Stripe Account (for payments)
- Serverless Framework CLI

## Installation

### 1. Clone and Install Dependencies

```bash
cd ecommerce-microservices
npm install
```

### 2. Configure Environment Variables

Copy the example environment file and update with your values:

```bash
cp .env.example .env
```

Edit `.env` and add your:
- JWT secrets
- Stripe API keys
- AWS SES email addresses
- Other service credentials

### 3. Configure AWS CLI

Ensure your AWS CLI is configured with proper credentials:

```bash
aws configure
```

### 4. Install Serverless Framework Globally

```bash
npm install -g serverless
```

## Deployment

### Deploy to Development

```bash
npm run deploy-dev
```

Or:

```bash
serverless deploy --stage dev
```

### Deploy to Production

```bash
npm run deploy-prod
```

Or:

```bash
serverless deploy --stage prod
```

### Deploy Specific Function

```bash
serverless deploy function -f userRegister --stage dev
```

## Seeding Data

After deployment, seed the database with sample data:

```bash
node scripts/seed-data.js
```

This will create:
- 5 product categories
- 6 sample products
- 1 admin user (email: admin@ecommerce.com, password: admin123)

## API Endpoints

### User Management

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/users/register | Register new user | No |
| POST | /api/users/login | User login | No |
| GET | /api/users/profile | Get user profile | Yes |
| PUT | /api/users/profile | Update profile | Yes |
| DELETE | /api/users/account | Delete account | Yes |
| POST | /api/users/forgot-password | Request password reset | No |
| POST | /api/users/reset-password | Reset password | No |
| POST | /api/users/change-password | Change password | Yes |

### Product Catalog

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/products | Create product | Admin |
| GET | /api/products | List products | No |
| GET | /api/products/{id} | Get product | No |
| PUT | /api/products/{id} | Update product | Admin |
| DELETE | /api/products/{id} | Delete product | Admin |
| POST | /api/categories | Create category | Admin |
| GET | /api/categories | List categories | No |

### Shopping Cart

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | /api/cart | Get cart | Yes |
| POST | /api/cart/items | Add item | Yes |
| PUT | /api/cart/items/{itemId} | Update item | Yes |
| DELETE | /api/cart/items/{itemId} | Remove item | Yes |
| DELETE | /api/cart | Clear cart | Yes |

### Orders

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/orders | Create order | Yes |
| GET | /api/orders | List user orders | Yes |
| GET | /api/orders/{id} | Get order | Yes |
| PUT | /api/orders/{id}/status | Update status | Admin |
| POST | /api/orders/{id}/cancel | Cancel order | Yes |

### Payments

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/payments/create-intent | Create payment | Yes |
| POST | /api/payments/confirm | Confirm payment | Yes |
| GET | /api/payments/{id}/status | Get payment status | Yes |
| POST | /api/payments/refund | Process refund | Admin |
| POST | /api/payments/webhook | Stripe webhook | No |

### Reviews

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/reviews | Create review | Yes |
| GET | /api/reviews/product/{productId} | Get reviews | No |
| PUT | /api/reviews/{id} | Update review | Yes |
| DELETE | /api/reviews/{id} | Delete review | Yes |
| POST | /api/reviews/{id}/helpful | Mark helpful | Yes |
| POST | /api/reviews/{id}/report | Report review | Yes |

### Analytics

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | /api/analytics/event | Track event | No |
| GET | /api/analytics/dashboard | Get dashboard | Admin |
| GET | /api/analytics/revenue | Get revenue | Admin |

### Search

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | /api/search | Search products | No |
| GET | /api/search/autocomplete | Autocomplete | No |
| GET | /api/search/filters | Get filters | No |

## Authentication

### Register a New User

```bash
curl -X POST https://your-api-url/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123",
    "name": "John Doe",
    "phone": "+1234567890"
  }'
```

### Login

```bash
curl -X POST https://your-api-url/api/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123"
  }'
```

Response includes `accessToken` - use this in Authorization header for protected endpoints:

```bash
curl -X GET https://your-api-url/api/users/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

## Local Development

Run the application locally using Serverless Offline:

```bash
npm install serverless-offline --save-dev
serverless offline
```

The API will be available at `http://localhost:3000`

## Testing

Run tests:

```bash
npm test
```

## Monitoring and Logging

- **CloudWatch Logs**: All Lambda functions log to CloudWatch
- **X-Ray**: Enable X-Ray for distributed tracing
- **CloudWatch Metrics**: Monitor invocations, errors, duration

## Cost Optimization

- DynamoDB uses PAY_PER_REQUEST billing mode
- Lambda functions optimized with 512MB memory
- S3 lifecycle policies for old assets
- Consider Reserved Capacity for predictable workloads

## Security Best Practices

1. **Environment Variables**: Never commit `.env` file
2. **JWT Secrets**: Use strong, random secrets
3. **IAM Roles**: Follow principle of least privilege
4. **HTTPS Only**: API Gateway enforces HTTPS
5. **Input Validation**: All inputs validated with Joi
6. **Password Hashing**: bcrypt with salt rounds
7. **Rate Limiting**: Configure API Gateway throttling

## Stripe Integration

### Setup

1. Get API keys from Stripe Dashboard
2. Add to `.env`:
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```

3. Configure webhook endpoint in Stripe Dashboard:
   ```
   https://your-api-url/api/payments/webhook
   ```

### Test Cards

- Success: 4242 4242 4242 4242
- Decline: 4000 0000 0000 0002

## Database Schema

### Users Table
- **Primary Key**: userId
- **GSI**: email-index

### Products Table
- **Primary Key**: productId
- **GSI**: categoryId-index

### Cart Table
- **Primary Key**: userId (HASH), cartItemId (RANGE)

### Orders Table
- **Primary Key**: orderId
- **GSI**: userId-index

### Reviews Table
- **Primary Key**: reviewId
- **GSI**: productId-index

## Event-Driven Architecture

Services communicate via AWS EventBridge:

- **OrderCreated** → Triggers notification email
- **OrderShipped** → Triggers shipping notification
- **OrderStatusUpdated** → Updates analytics

## Troubleshooting

### Deployment Issues

```bash
# Check CloudFormation stack status
aws cloudformation describe-stacks --stack-name ecommerce-microservices-dev

# View recent logs
serverless logs -f userRegister --stage dev --tail
```

### Database Issues

```bash
# List DynamoDB tables
aws dynamodb list-tables

# Scan table
aws dynamodb scan --table-name ecommerce-microservices-dev-users
```

## Removing the Stack

```bash
serverless remove --stage dev
```

This will delete all AWS resources including Lambda functions, API Gateway, and DynamoDB tables.

## Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Create Pull Request

## License

MIT License

## Support

For issues and questions:
- Open an issue on GitHub
- Check the requirements document: `ECOMMERCE_MICROSERVICES_REQUIREMENTS.md`

## Next Steps

1. Implement OpenSearch for advanced search
2. Add Redis caching layer
3. Implement recommendation engine
4. Add shipping service integrations
5. Build frontend application
6. Add comprehensive test coverage
7. Set up CI/CD pipeline
8. Implement rate limiting
9. Add API documentation (Swagger/OpenAPI)
10. Set up monitoring dashboards
