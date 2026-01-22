const functions = require('firebase-functions');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');

// Initialize Firebase Admin
admin.initializeApp();

// Configure email transporter
// You can use Gmail, SendGrid, or any SMTP service
const createTransporter = () => {
  // Get email credentials from environment variables or Firebase config
  const emailUser = process.env.EMAIL_USER || functions.config().email?.user;
  const emailPass = process.env.EMAIL_PASS || functions.config().email?.pass;
  
  // Option 1: Gmail SMTP (for development/testing)
  // You'll need to use an "App Password" from your Google Account
  if (emailUser && emailPass) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser, // Your Gmail address
        pass: emailPass   // App Password (not regular password)
      }
    });
  }

  // Option 2: Custom SMTP (for production with other email services)
  // Uncomment and configure if using SendGrid, Mailgun, etc.
  /*
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
  */

  throw new Error('Email configuration not found. Please set EMAIL_USER and EMAIL_PASS environment variables.');
};

/**
 * Cloud Function to send OTP code via email
 * Triggered via HTTPS callable function
 */
exports.sendOTPEmail = functions.https.onCall(async (data, context) => {
  try {
    // Verify the request has valid authentication
    if (!context.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'User must be authenticated to send OTP'
      );
    }

    const { email, otpCode } = data;

    // Validate input
    if (!email || !otpCode) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Email and OTP code are required'
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Invalid email format'
      );
    }

    // Create email transporter
    const transporter = createTransporter();

    // Get sender email
    const senderEmail = process.env.EMAIL_USER || functions.config().email?.user || 'noreply@guardianwaves.com';
    
    // Email content
    const mailOptions = {
      from: `Guardian Waves <${senderEmail}>`,
      to: email,
      subject: 'Your Guardian Waves Verification Code',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
              background-color: #f4f4f4;
            }
            .container {
              background-color: #ffffff;
              border-radius: 8px;
              padding: 30px;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header {
              text-align: center;
              margin-bottom: 30px;
              padding-bottom: 20px;
              border-bottom: 2px solid #0A4D68;
            }
            .logo {
              font-size: 24px;
              font-weight: bold;
              color: #0A4D68;
              margin-bottom: 10px;
            }
            .otp-code {
              background-color: #f0f8ff;
              border: 2px dashed #0A4D68;
              border-radius: 8px;
              padding: 20px;
              text-align: center;
              margin: 30px 0;
            }
            .otp-code .code {
              font-size: 32px;
              font-weight: bold;
              color: #0A4D68;
              letter-spacing: 8px;
              font-family: 'Courier New', monospace;
            }
            .message {
              color: #666;
              margin: 20px 0;
            }
            .footer {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 1px solid #eee;
              font-size: 12px;
              color: #999;
              text-align: center;
            }
            .warning {
              background-color: #fff3cd;
              border-left: 4px solid #ffc107;
              padding: 15px;
              margin: 20px 0;
              border-radius: 4px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <div class="logo">🌊 Guardian Waves</div>
              <p style="margin: 5px 0; color: #666;">Maritime File Management System</p>
            </div>
            
            <h2 style="color: #0A4D68;">Account Verification Code</h2>
            
            <p class="message">
              Hello,<br><br>
              You've requested a verification code for your Guardian Waves account. 
              Please use the code below to complete your account verification.
            </p>
            
            <div class="otp-code">
              <div style="margin-bottom: 10px; color: #666; font-size: 14px;">Your verification code:</div>
              <div class="code">${otpCode}</div>
            </div>
            
            <div class="warning">
              <strong>⚠️ Security Notice:</strong><br>
              This code will expire in 10 minutes. Do not share this code with anyone.
            </div>
            
            <p class="message">
              If you didn't request this code, please ignore this email or contact support if you have concerns.
            </p>
            
            <div class="footer">
              <p>© ${new Date().getFullYear()} Guardian Waves. All rights reserved.</p>
              <p>Philippine Coast Guard File Management System</p>
              <p style="margin-top: 10px; color: #999;">
                This is an automated email. Please do not reply to this message.
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
Guardian Waves - Account Verification Code

Hello,

You've requested a verification code for your Guardian Waves account.

Your verification code is: ${otpCode}

This code will expire in 10 minutes. Do not share this code with anyone.

If you didn't request this code, please ignore this email.

© ${new Date().getFullYear()} Guardian Waves
Philippine Coast Guard File Management System
      `.trim()
    };

    // Send email
    await transporter.sendMail(mailOptions);

    console.log(`✅ OTP email sent successfully to ${email}`);

    return { 
      success: true, 
      message: 'OTP email sent successfully' 
    };

  } catch (error) {
    console.error('❌ Error sending OTP email:', error);
    
    // Handle specific errors
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    // Generic error
    throw new functions.https.HttpsError(
      'internal',
      'Failed to send OTP email. Please try again.',
      error.message
    );
  }
});

/**
 * Cloud Function to send vessel approval notification email
 * Triggered via HTTPS callable function
 */
exports.sendVesselApprovalEmail = functions.https.onCall(async (data, context) => {
  try {
    // Verify the request has valid authentication (admin only)
    if (!context.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'User must be authenticated to send approval emails'
      );
    }

    const { vesselId, vesselName, clientEmail, clientName } = data;

    // Validate input
    if (!vesselId || !vesselName || !clientEmail) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Vessel ID, vessel name, and client email are required'
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(clientEmail)) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Invalid email format'
      );
    }

    // Create email transporter
    const transporter = createTransporter();

    // Get sender email
    const senderEmail = process.env.EMAIL_USER || functions.config().email?.user || 'noreply@guardianwaves.com';
    
    // Email content
    const mailOptions = {
      from: `Guardian Waves <${senderEmail}>`,
      to: clientEmail,
      subject: `🎉 Your Vessel "${vesselName}" Has Been Approved!`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
              background-color: #f4f4f4;
            }
            .container {
              background-color: #ffffff;
              border-radius: 8px;
              padding: 30px;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header {
              text-align: center;
              margin-bottom: 30px;
              padding-bottom: 20px;
              border-bottom: 2px solid #0A4D68;
            }
            .logo {
              font-size: 24px;
              font-weight: bold;
              color: #0A4D68;
              margin-bottom: 10px;
            }
            .success-banner {
              background: linear-gradient(135deg, #10b981 0%, #059669 100%);
              color: white;
              padding: 25px;
              border-radius: 8px;
              text-align: center;
              margin: 30px 0;
            }
            .success-banner h2 {
              margin: 0;
              font-size: 28px;
              color: white;
            }
            .vessel-info {
              background-color: #f0f8ff;
              border-left: 4px solid #0A4D68;
              padding: 20px;
              margin: 30px 0;
              border-radius: 4px;
            }
            .vessel-info h3 {
              margin-top: 0;
              color: #0A4D68;
            }
            .message {
              color: #666;
              margin: 20px 0;
            }
            .footer {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 1px solid #eee;
              font-size: 12px;
              color: #999;
              text-align: center;
            }
            .button {
              display: inline-block;
              padding: 12px 30px;
              background-color: #0A4D68;
              color: white;
              text-decoration: none;
              border-radius: 6px;
              margin: 20px 0;
              font-weight: bold;
            }
            .button:hover {
              background-color: #0c5d7a;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <div class="logo">🌊 Guardian Waves</div>
              <p style="margin: 5px 0; color: #666;">Maritime File Management System</p>
            </div>
            
            <div class="success-banner">
              <h2>🎉 Vessel Approved!</h2>
            </div>
            
            <p class="message">
              ${clientName ? `Dear ${clientName},` : 'Hello,'}<br><br>
              We are pleased to inform you that your vessel registration has been <strong>fully approved</strong>!
            </p>
            
            <div class="vessel-info">
              <h3>Vessel Details</h3>
              <p style="margin: 5px 0;"><strong>Vessel Name:</strong> ${vesselName}</p>
              <p style="margin: 5px 0;"><strong>Status:</strong> <span style="color: #10b981; font-weight: bold;">Fully Approved</span></p>
              <p style="margin: 5px 0;"><strong>Approval Date:</strong> ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
            
            <p class="message">
              Your vessel registration is now complete and active in the Guardian Waves system. 
              You can now access all vessel information and manage your maritime documents through your dashboard.
            </p>
            
            <div style="text-align: center;">
              <a href="https://guardianwaves-68df1.web.app/dashboard" class="button">View Your Dashboard</a>
            </div>
            
            <p class="message">
              If you have any questions or need assistance, please don't hesitate to contact our support team.
            </p>
            
            <div class="footer">
              <p>© ${new Date().getFullYear()} Guardian Waves. All rights reserved.</p>
              <p>Philippine Coast Guard File Management System</p>
              <p style="margin-top: 10px; color: #999;">
                This is an automated email. Please do not reply to this message.
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
Guardian Waves - Vessel Approval Notification

${clientName ? `Dear ${clientName},` : 'Hello,'}

We are pleased to inform you that your vessel registration has been FULLY APPROVED!

Vessel Details:
- Vessel Name: ${vesselName}
- Status: Fully Approved
- Approval Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}

Your vessel registration is now complete and active in the Guardian Waves system. 
You can now access all vessel information and manage your maritime documents through your dashboard.

Visit your dashboard: https://guardianwaves-68df1.web.app/dashboard

If you have any questions or need assistance, please don't hesitate to contact our support team.

© ${new Date().getFullYear()} Guardian Waves
Philippine Coast Guard File Management System

This is an automated email. Please do not reply to this message.
      `.trim()
    };

    // Send email
    await transporter.sendMail(mailOptions);

    console.log(`✅ Vessel approval email sent successfully to ${clientEmail} for vessel: ${vesselName}`);

    return { 
      success: true, 
      message: 'Vessel approval email sent successfully' 
    };

  } catch (error) {
    console.error('❌ Error sending vessel approval email:', error);
    
    // Handle specific errors
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    // Generic error
    throw new functions.https.HttpsError(
      'internal',
      'Failed to send vessel approval email. Please try again.',
      error.message
    );
  }
});

