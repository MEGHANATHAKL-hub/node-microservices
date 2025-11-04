# API Usage Examples

This document provides practical examples for testing the E-Commerce Microservices API.

## Base URL

Replace `YOUR_API_URL` with your actual API Gateway endpoint:
```
https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/dev
```

---

## 1. User Management

### Register a New User

```bash
curl -X POST https://YOUR_API_URL/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123",
    "name": "John Doe",
    "phone": "+1234567890"
  }'
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "userId": "uuid-here",
    "email": "john.doe@example.com",
    "name": "John Doe",
    "role": "user",
    "isVerified": false,
    "createdAt": "2025-10-30T12:00:00.000Z"
  }
}
```

### Login

```bash
curl -X POST https://YOUR_API_URL/api/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123"
  }'
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "userId": "uuid-here",
      "email": "john.doe@example.com",
      "name": "John Doe",
      "role": "user"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### Get User Profile

```bash
curl -X GET https://YOUR_API_URL/api/users/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Update Profile

```bash
curl -X PUT https://YOUR_API_URL/api/users/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe Updated",
    "phone": "+1987654321",
    "address": {
      "street": "123 Main St",
      "city": "New York",
      "state": "NY",
      "zipCode": "10001"
    }
  }'
```

---

## 2. Product Catalog

### Get All Products

```bash
curl -X GET "https://YOUR_API_URL/api/products?page=1&limit=20"
```

### Get Single Product

```bash
curl -X GET https://YOUR_API_URL/api/products/PRODUCT_ID
```

### Create Product (Admin Only)

```bash
curl -X POST https://YOUR_API_URL/api/products \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Wireless Mouse",
    "description": "Ergonomic wireless mouse with rechargeable battery",
    "price": 29.99,
    "sku": "WM-001",
    "categoryId": "CATEGORY_ID",
    "stock": 100,
    "images": [
      "https://example.com/mouse-1.jpg",
      "https://example.com/mouse-2.jpg"
    ]
  }'
```

### Update Product (Admin Only)

```bash
curl -X PUT https://YOUR_API_URL/api/products/PRODUCT_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "price": 24.99,
    "stock": 150
  }'
```

### Get Categories

```bash
curl -X GET https://YOUR_API_URL/api/categories
```

---

## 3. Shopping Cart

### Get Cart

```bash
curl -X GET https://YOUR_API_URL/api/cart \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "cartItemId": "uuid",
        "productId": "uuid",
        "quantity": 2,
        "product": {
          "name": "Wireless Mouse",
          "price": 29.99,
          "stock": 100
        },
        "subtotal": 59.98
      }
    ],
    "summary": {
      "itemCount": 1,
      "subtotal": 59.98,
      "tax": 6.00,
      "total": 65.98
    }
  }
}
```

### Add Item to Cart

```bash
curl -X POST https://YOUR_API_URL/api/cart/items \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "productId": "PRODUCT_ID",
    "quantity": 2
  }'
```

### Update Cart Item

```bash
curl -X PUT https://YOUR_API_URL/api/cart/items/CART_ITEM_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 3
  }'
```

### Remove Item from Cart

```bash
curl -X DELETE https://YOUR_API_URL/api/cart/items/CART_ITEM_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Clear Cart

```bash
curl -X DELETE https://YOUR_API_URL/api/cart \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## 4. Orders

### Create Order

```bash
curl -X POST https://YOUR_API_URL/api/orders \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "shippingAddress": {
      "street": "123 Main St",
      "city": "New York",
      "state": "NY",
      "zipCode": "10001",
      "country": "USA"
    },
    "paymentMethodId": "pm_card_visa"
  }'
```

**Response:**
```json
{
  "success": true,
  "message": "Order created successfully",
  "data": {
    "orderId": "uuid",
    "orderNumber": "ORD-1698765432-123",
    "status": "pending",
    "items": [...],
    "subtotal": 59.98,
    "tax": 6.00,
    "shipping": 10.00,
    "total": 75.98,
    "createdAt": "2025-10-30T12:00:00.000Z"
  }
}
```

### Get User Orders

```bash
curl -X GET https://YOUR_API_URL/api/orders \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Get Order Details

```bash
curl -X GET https://YOUR_API_URL/api/orders/ORDER_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Update Order Status (Admin Only)

```bash
curl -X PUT https://YOUR_API_URL/api/orders/ORDER_ID/status \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "shipped"
  }'
```

### Cancel Order

```bash
curl -X POST https://YOUR_API_URL/api/orders/ORDER_ID/cancel \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## 5. Payments

### Create Payment Intent

```bash
curl -X POST https://YOUR_API_URL/api/payments/create-intent \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "ORDER_ID",
    "amount": 75.98,
    "currency": "usd"
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "paymentId": "uuid",
    "clientSecret": "pi_xxx_secret_xxx",
    "amount": 75.98,
    "currency": "usd"
  }
}
```

### Confirm Payment

```bash
curl -X POST https://YOUR_API_URL/api/payments/confirm \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "paymentId": "PAYMENT_ID"
  }'
```

### Get Payment Status

```bash
curl -X GET https://YOUR_API_URL/api/payments/PAYMENT_ID/status \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## 6. Reviews

### Create Review

```bash
curl -X POST https://YOUR_API_URL/api/reviews \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "productId": "PRODUCT_ID",
    "rating": 5,
    "title": "Excellent Product!",
    "comment": "This product exceeded my expectations. Highly recommended!"
  }'
```

### Get Product Reviews

```bash
curl -X GET "https://YOUR_API_URL/api/reviews/product/PRODUCT_ID?limit=20"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "reviews": [
      {
        "reviewId": "uuid",
        "productId": "uuid",
        "userId": "uuid",
        "rating": 5,
        "title": "Excellent Product!",
        "comment": "This product exceeded my expectations...",
        "isVerifiedPurchase": true,
        "helpfulCount": 10,
        "createdAt": "2025-10-30T12:00:00.000Z"
      }
    ],
    "summary": {
      "totalReviews": 42,
      "averageRating": 4.5,
      "ratingDistribution": {
        "5": 25,
        "4": 10,
        "3": 5,
        "2": 1,
        "1": 1
      }
    }
  }
}
```

### Mark Review as Helpful

```bash
curl -X POST https://YOUR_API_URL/api/reviews/REVIEW_ID/helpful \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## 7. Search

### Search Products

```bash
curl -X GET "https://YOUR_API_URL/api/search?q=wireless&category=CATEGORY_ID&minPrice=10&maxPrice=100&sortBy=price-asc"
```

**Query Parameters:**
- `q` - Search query
- `category` - Filter by category ID
- `minPrice` - Minimum price
- `maxPrice` - Maximum price
- `sortBy` - Sort order (relevance, price-asc, price-desc, popularity, rating, newest)

### Autocomplete

```bash
curl -X GET "https://YOUR_API_URL/api/search/autocomplete?q=wire"
```

### Get Search Filters

```bash
curl -X GET https://YOUR_API_URL/api/search/filters
```

---

## 8. Analytics (Admin Only)

### Get Dashboard

```bash
curl -X GET "https://YOUR_API_URL/api/analytics/dashboard?startDate=2025-01-01&endDate=2025-10-30" \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

### Get Revenue Data

```bash
curl -X GET https://YOUR_API_URL/api/analytics/revenue \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

---

## Common Response Formats

### Success Response

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {
    // Response data
  }
}
```

### Error Response

```json
{
  "success": false,
  "message": "Error message",
  "errors": [
    {
      "field": "email",
      "message": "Email is required"
    }
  ]
}
```

### HTTP Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request / Validation Error
- `401` - Unauthorized (Missing or invalid token)
- `403` - Forbidden (Insufficient permissions)
- `404` - Not Found
- `409` - Conflict (e.g., user already exists)
- `500` - Internal Server Error

---

## Testing with Postman

1. Import the API endpoints into Postman
2. Create an environment variable for `API_URL`
3. Create an environment variable for `ACCESS_TOKEN`
4. Set up pre-request scripts to automatically use the token

**Pre-request Script Example:**
```javascript
pm.environment.set("ACCESS_TOKEN", pm.environment.get("ACCESS_TOKEN"));
```

**Authorization Header:**
```
Key: Authorization
Value: Bearer {{ACCESS_TOKEN}}
```

---

## Testing Flow

1. **Register** a new user → Get user details
2. **Login** → Get access token
3. **Browse products** → Get product list
4. **Add to cart** → Add products to cart
5. **View cart** → Check cart items
6. **Create order** → Place order from cart
7. **Create payment** → Get payment intent
8. **Confirm payment** → Complete payment
9. **View orders** → Check order history
10. **Add review** → Review purchased products

---

## Admin Testing Flow

1. **Login as admin** (admin@ecommerce.com / admin123)
2. **Create categories** → Set up product categories
3. **Create products** → Add products to catalog
4. **Update order status** → Manage orders
5. **View analytics** → Check dashboard
6. **Process refunds** → Handle refunds

---

## Notes

- All timestamps are in ISO 8601 format (UTC)
- Prices are in USD with 2 decimal places
- Product IDs, User IDs, Order IDs are UUIDs
- Pagination uses `page` and `limit` query parameters
- Default pagination: page=1, limit=20
