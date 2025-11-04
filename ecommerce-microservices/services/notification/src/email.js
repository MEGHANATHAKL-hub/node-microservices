const AWS = require('aws-sdk');
const ses = new AWS.SES({ region: process.env.AWS_REGION || 'us-east-1' });
const env = require('../../../shared/config/env');

/**
 * Send Email Notification
 */
const sendEmail = async (to, subject, htmlBody, textBody) => {
  const params = {
    Source: env.EMAIL_FROM,
    Destination: {
      ToAddresses: Array.isArray(to) ? to : [to]
    },
    Message: {
      Subject: {
        Data: subject,
        Charset: 'UTF-8'
      },
      Body: {
        Html: {
          Data: htmlBody,
          Charset: 'UTF-8'
        },
        Text: {
          Data: textBody || htmlBody.replace(/<[^>]*>/g, ''),
          Charset: 'UTF-8'
        }
      }
    }
  };

  try {
    const result = await ses.sendEmail(params).promise();
    return { success: true, messageId: result.MessageId };
  } catch (error) {
    console.error('Email send error:', error);
    throw error;
  }
};

/**
 * Send Welcome Email
 */
const sendWelcomeEmail = async (email, name) => {
  const subject = 'Welcome to Our E-Commerce Store!';
  const htmlBody = `
    <html>
      <body>
        <h1>Welcome ${name}!</h1>
        <p>Thank you for registering with us.</p>
        <p>Start shopping now and enjoy exclusive deals!</p>
      </body>
    </html>
  `;

  return sendEmail(email, subject, htmlBody);
};

/**
 * Send Order Confirmation Email
 */
const sendOrderConfirmationEmail = async (email, orderDetails) => {
  const subject = `Order Confirmation - ${orderDetails.orderNumber}`;
  const htmlBody = `
    <html>
      <body>
        <h1>Order Confirmed!</h1>
        <p>Thank you for your order.</p>
        <p><strong>Order Number:</strong> ${orderDetails.orderNumber}</p>
        <p><strong>Total:</strong> $${orderDetails.total}</p>
        <h3>Items:</h3>
        <ul>
          ${orderDetails.items.map(item => `
            <li>${item.productName} - Quantity: ${item.quantity} - $${item.subtotal}</li>
          `).join('')}
        </ul>
        <p>We'll send you another email when your order ships.</p>
      </body>
    </html>
  `;

  return sendEmail(email, subject, htmlBody);
};

/**
 * Send Shipping Notification Email
 */
const sendShippingEmail = async (email, orderDetails, trackingNumber) => {
  const subject = `Your Order Has Shipped - ${orderDetails.orderNumber}`;
  const htmlBody = `
    <html>
      <body>
        <h1>Your Order is on the Way!</h1>
        <p><strong>Order Number:</strong> ${orderDetails.orderNumber}</p>
        <p><strong>Tracking Number:</strong> ${trackingNumber}</p>
        <p>You can track your package using the tracking number above.</p>
      </body>
    </html>
  `;

  return sendEmail(email, subject, htmlBody);
};

/**
 * Send Password Reset Email
 */
const sendPasswordResetEmail = async (email, resetToken) => {
  const resetLink = `https://yourstore.com/reset-password?token=${resetToken}`;
  const subject = 'Password Reset Request';
  const htmlBody = `
    <html>
      <body>
        <h1>Password Reset</h1>
        <p>You requested to reset your password.</p>
        <p>Click the link below to reset your password (valid for 1 hour):</p>
        <a href="${resetLink}">${resetLink}</a>
        <p>If you didn't request this, please ignore this email.</p>
      </body>
    </html>
  `;

  return sendEmail(email, subject, htmlBody);
};

/**
 * EventBridge Handler for Order Events
 */
module.exports.handleOrderEvent = async (event) => {
  try {
    const detail = event.detail;

    switch (event['detail-type']) {
      case 'OrderCreated':
        // Get user email from user service
        // For now, we'll assume email is in the event
        await sendOrderConfirmationEmail(detail.userEmail, {
          orderNumber: detail.orderNumber,
          total: detail.total,
          items: detail.items
        });
        break;

      case 'OrderShipped':
        await sendShippingEmail(detail.userEmail, {
          orderNumber: detail.orderNumber
        }, detail.trackingNumber);
        break;

      default:
        console.log(`Unhandled event type: ${event['detail-type']}`);
    }

    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  } catch (error) {
    console.error('Notification handler error:', error);
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};

module.exports.sendEmail = sendEmail;
module.exports.sendWelcomeEmail = sendWelcomeEmail;
module.exports.sendOrderConfirmationEmail = sendOrderConfirmationEmail;
module.exports.sendShippingEmail = sendShippingEmail;
module.exports.sendPasswordResetEmail = sendPasswordResetEmail;
