/**
 * Email Service for sending OTP codes
 * Supports multiple email services:
 * 1. EmailJS (Recommended - No CORS issues, 200 emails/month free)
 * 2. Resend API (Alternative - 100 emails/day free, may have CORS issues)
 */

/**
 * Send OTP email using EmailJS (Primary) or Resend API (Fallback)
 * @param {string} email - Recipient email address
 * @param {string} otpCode - 6-digit OTP code
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const sendOTPEmail = async (email, otpCode) => {
  console.log('📧 sendOTPEmail called with:', { email, otpCode: otpCode ? '***' : 'missing' });
  
  // Try EmailJS first (no CORS issues), then fallback to Resend
  const USE_EMAILJS = process.env.REACT_APP_USE_EMAILJS !== 'false'; // Default to true
  console.log('📧 Email service preference:', USE_EMAILJS ? 'EmailJS' : 'Resend');
  console.log('📧 Environment variables:', {
    REACT_APP_USE_EMAILJS: process.env.REACT_APP_USE_EMAILJS,
    hasEmailJSConfig: !!(process.env.REACT_APP_EMAILJS_SERVICE_ID && process.env.REACT_APP_EMAILJS_TEMPLATE_ID && process.env.REACT_APP_EMAILJS_PUBLIC_KEY),
    hasResendConfig: !!process.env.REACT_APP_RESEND_API_KEY
  });
  
  if (USE_EMAILJS) {
    console.log('📧 Attempting to send via EmailJS...');
    return await sendOTPEmailViaEmailJS(email, otpCode);
  } else {
    console.log('📧 Attempting to send via Resend...');
    return await sendOTPEmailViaResend(email, otpCode);
  }
};

/**
 * Send OTP email using EmailJS (Recommended - No CORS issues)
 * @param {string} email - Recipient email address
 * @param {string} otpCode - 6-digit OTP code
 * @returns {Promise<{success: boolean, error?: string}>}
 */
const sendOTPEmailViaEmailJS = async (email, otpCode) => {
  try {
    console.log('📧 sendOTPEmailViaEmailJS - Starting...');
    // Dynamic import to avoid errors if package not installed
    console.log('📧 Importing @emailjs/browser...');
    const emailjs = await import('@emailjs/browser');
    console.log('✅ @emailjs/browser imported successfully');
    
    const EMAILJS_SERVICE_ID = process.env.REACT_APP_EMAILJS_SERVICE_ID || '';
    const EMAILJS_TEMPLATE_ID = process.env.REACT_APP_EMAILJS_TEMPLATE_ID || '';
    const EMAILJS_PUBLIC_KEY = process.env.REACT_APP_EMAILJS_PUBLIC_KEY || '';
    
    console.log('📧 Attempting to send OTP email via EmailJS to:', email);
    console.log('📧 EmailJS Configuration:', {
      hasServiceId: !!EMAILJS_SERVICE_ID,
      hasTemplateId: !!EMAILJS_TEMPLATE_ID,
      hasPublicKey: !!EMAILJS_PUBLIC_KEY,
      serviceIdLength: EMAILJS_SERVICE_ID.length,
      templateIdLength: EMAILJS_TEMPLATE_ID.length,
      publicKeyLength: EMAILJS_PUBLIC_KEY.length
    });
    
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
      console.warn('⚠️ EmailJS not configured, falling back to Resend API');
      return await sendOTPEmailViaResend(email, otpCode);
    }
    
    // Initialize EmailJS (only once, but safe to call multiple times)
    emailjs.init(EMAILJS_PUBLIC_KEY);
    
    // Send email using EmailJS
    // Note: EmailJS "One-Time Password" template typically uses {{code}} variable
    // We send multiple variable names to support different template variations
    // Also include common EmailJS template variable names
    // EmailJS "One-Time Password" template typically uses {{code}} and {{user_email}}
    // Send multiple variable name variations to cover all possibilities
    const templateParams = {
      // OTP code variables (covers all template variations)
      code: otpCode,                    // Standard EmailJS OTP template variable (MOST COMMON)
      otp_code: otpCode,                // Alternative
      verification_code: otpCode,      // Another alternative
      otp: otpCode,                     // Simple alternative
      
      // Email variables (EmailJS often uses user_email instead of to_email)
      to_email: email,                  // Our naming
      user_email: email,                // EmailJS common naming (IMPORTANT!)
      email: email,                     // Simple alternative
      to_name: email.split('@')[0],     // Recipient name
      user_name: email.split('@')[0],  // EmailJS common naming
      name: email.split('@')[0],        // Simple alternative
      
      // Optional fields
      subject: 'Your Guardian Waves Verification Code',
      message: `Your Guardian Waves verification code is: ${otpCode}`,
      from_name: 'Guardian Waves',
      reply_to: email,
    };
    
    console.log('📧 EmailJS template params:', {
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      public_key: EMAILJS_PUBLIC_KEY.substring(0, 10) + '...',
      params_keys: Object.keys(templateParams)
    });
    
    // EmailJS send method signature: send(serviceID, templateID, templateParams, publicKey?)
    // Public key is optional if already initialized with init()
    const result = await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams
    );
    
    console.log('✅ OTP email sent via EmailJS:', result);
    return { success: true, emailId: result.text || result.status?.toString() };
  } catch (error) {
    console.error('❌ EmailJS error:', error);
    console.error('❌ EmailJS error details:', {
      status: error?.status,
      text: error?.text,
      message: error?.message,
      error: error
    });
    
    // 422 error usually means template variables don't match or service/template issues
    if (error?.status === 422) {
      console.error('⚠️ EmailJS 422 Error - This usually means:');
      console.error('   1. Template variables don\'t match expected names');
      console.error('   2. Service/Template ID mismatch');
      console.error('   3. Email service not properly connected');
      console.error('   4. Missing required template variables');
      console.error('💡 Our code sends these variables:');
      console.error('   - code, otp_code, verification_code, to_email, subject, message, from_name');
      console.error('💡 Check Network tab → Click api.emailjs.com request → Response tab');
      console.error('   It will show the EXACT error message from EmailJS!');
      
      // Try to get more details from error object
      if (error?.text) {
        console.error('📋 EmailJS error response:', error.text);
      }
    }
    
    console.warn('⚠️ EmailJS failed, falling back to Resend API');
    // Fallback to Resend
    return await sendOTPEmailViaResend(email, otpCode);
  }
};

/**
 * Send OTP email using Resend API (Fallback)
 * @param {string} email - Recipient email address
 * @param {string} otpCode - 6-digit OTP code
 * @returns {Promise<{success: boolean, error?: string}>}
 */
const sendOTPEmailViaResend = async (email, otpCode) => {
  try {
    console.log('📧 sendOTPEmailViaResend - Starting...');
    // Option 2: Using Resend (Fallback - Free tier: 100 emails/day)
    // Try environment variable first, then fallback to hardcoded key for immediate testing
    const RESEND_API_KEY = process.env.REACT_APP_RESEND_API_KEY || 're_crd8tq6E_HUAwUZQX95tnLcoFMJrNaNog';
    
    console.log('📧 Attempting to send OTP email via Resend to:', email);
    console.log('🔑 Resend API Key exists:', !!RESEND_API_KEY);
    console.log('🔑 Resend API Key length:', RESEND_API_KEY ? RESEND_API_KEY.length : 0);
    
    if (!RESEND_API_KEY || RESEND_API_KEY === '') {
      console.error('❌ Resend API key not found! Check your .env file.');
      return { success: false, error: 'Email service not configured. API key missing.' };
    }

    // Add CORS mode explicitly and better error handling
    const fetchOptions = {
      method: 'POST',
      mode: 'cors', // Explicitly enable CORS
      cache: 'no-cache',
      credentials: 'omit', // Don't send cookies
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Guardian Waves <onboarding@resend.dev>', // Change to your verified domain
        to: [email],
        subject: 'Your Guardian Waves Verification Code',
        html: getEmailHTML(otpCode),
        text: getEmailText(otpCode),
      }),
    };

    console.log('📡 Fetch request details:', {
      url: 'https://api.resend.com/emails',
      method: 'POST',
      hasBody: !!fetchOptions.body,
      bodyLength: fetchOptions.body?.length
    });

    const response = await fetch('https://api.resend.com/emails', fetchOptions);

    // Handle network errors before trying to parse JSON
    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
        console.error('❌ Resend API Error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorData
        });
      } catch (parseError) {
        // Response might not be JSON
        const textResponse = await response.text();
        console.error('❌ Resend API Error (non-JSON):', {
          status: response.status,
          statusText: response.statusText,
          body: textResponse
        });
        errorMessage = `Failed to send email (Status: ${response.status})`;
      }
      throw new Error(errorMessage);
    }

    // Parse successful response
    let responseData;
    try {
      responseData = await response.json();
    } catch (parseError) {
      console.error('❌ Failed to parse response as JSON:', parseError);
      throw new Error('Invalid response from email service');
    }

    console.log('✅ OTP email sent via Resend:', {
      emailId: responseData.id,
      to: email,
      status: responseData
    });
    return { success: true, emailId: responseData.id };
  } catch (error) {
    // Handle network errors (CORS, connection refused, etc.)
    if (error.name === 'TypeError' && (error.message.includes('fetch') || error.message === 'Failed to fetch')) {
      console.error('❌ Network error - Failed to reach Resend API:', error);
      console.error('❌ Error name:', error.name);
      console.error('❌ Error message:', error.message);
      console.error('❌ Full error:', error);
      
      // More specific error messages
      let errorDetails = 'Network error: Unable to connect to email service. ';
      
      if (error.message.includes('CORS')) {
        errorDetails += 'CORS policy is blocking the request. ';
        console.error('⚠️ CORS Issue: Browser is blocking cross-origin request');
        console.error('💡 Solution: Use a backend proxy or Firebase Cloud Function');
      } else if (error.message.includes('network')) {
        errorDetails += 'Network connection issue detected. ';
      } else {
        errorDetails += 'Possible causes: ';
      }
      
      console.error('❌ Troubleshooting steps:');
      console.error('   1. Open browser DevTools → Network tab');
      console.error('   2. Try the request again');
      console.error('   3. Check if request shows as "blocked" or "CORS error"');
      console.error('   4. Check firewall/antivirus settings');
      console.error('   5. Try disabling browser extensions (ad blockers, privacy tools)');
      console.error('   6. The OTP code is available in console for testing');
      
      errorDetails += 'Check browser console Network tab for details. The OTP code is still available for testing.';
      
      return { 
        success: false, 
        error: errorDetails
      };
    }
    
    // Handle AbortError (request cancelled)
    if (error.name === 'AbortError') {
      console.error('❌ Request was aborted');
      return { 
        success: false, 
        error: 'Request was cancelled. Please try again.' 
      };
    }
    
    // Handle other errors
    console.error('❌ Error sending OTP email:', error);
    console.error('❌ Error details:', {
      name: error.name,
      message: error.message,
      stack: error.stack
    });
    
    return { 
      success: false, 
      error: error.message || 'Failed to send verification email. Please try again.' 
    };
  }
};

/**
 * Email HTML template
 */
const getEmailHTML = (otpCode) => {
  return `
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
  `;
};

/**
 * Email plain text template
 */
const getEmailText = (otpCode) => {
  return `
Guardian Waves - Account Verification Code

Hello,

You've requested a verification code for your Guardian Waves account.

Your verification code is: ${otpCode}

This code will expire in 10 minutes. Do not share this code with anyone.

If you didn't request this code, please ignore this email.

© ${new Date().getFullYear()} Guardian Waves
Philippine Coast Guard File Management System
  `.trim();
};

/**
 * Send password reset code email using EmailJS (Primary) or Resend API (Fallback)
 * @param {string} email - Recipient email address
 * @param {string} resetCode - 6-digit reset code
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const sendPasswordResetCodeEmail = async (email, resetCode) => {
  const USE_EMAILJS = process.env.REACT_APP_USE_EMAILJS !== 'false'; // Default to true
  
  if (USE_EMAILJS) {
    return await sendPasswordResetCodeEmailViaEmailJS(email, resetCode);
  } else {
    return await sendPasswordResetCodeEmailViaResend(email, resetCode);
  }
};

/**
 * Send password reset code email using EmailJS
 */
const sendPasswordResetCodeEmailViaEmailJS = async (email, resetCode) => {
  try {
    const emailjs = await import('@emailjs/browser');
    
    const EMAILJS_SERVICE_ID = process.env.REACT_APP_EMAILJS_SERVICE_ID || '';
    const EMAILJS_TEMPLATE_ID = process.env.REACT_APP_EMAILJS_TEMPLATE_ID || '';
    const EMAILJS_PUBLIC_KEY = process.env.REACT_APP_EMAILJS_PUBLIC_KEY || '';
    
    console.log('📧 Attempting to send password reset code email via EmailJS to:', email);
    
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
      console.warn('⚠️ EmailJS not configured, falling back to Resend API');
      return await sendPasswordResetCodeEmailViaResend(email, resetCode);
    }
    
    emailjs.init(EMAILJS_PUBLIC_KEY);
    
    const templateParams = {
      code: resetCode,
      reset_code: resetCode,
      verification_code: resetCode,
      otp_code: resetCode,
      otp: resetCode,
      to_email: email,
      user_email: email,
      email: email,
      to_name: email.split('@')[0],
      user_name: email.split('@')[0],
      name: email.split('@')[0],
      subject: 'Reset Your Guardian Waves Password',
      message: `Your password reset code is: ${resetCode}`,
      from_name: 'Guardian Waves',
    };
    
    const result = await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams
    );
    
    console.log('✅ Password reset code email sent via EmailJS:', result);
    return { success: true, emailId: result.text || result.status?.toString() };
  } catch (error) {
    console.error('❌ EmailJS error:', error);
    console.warn('⚠️ EmailJS failed, falling back to Resend API');
    return await sendPasswordResetCodeEmailViaResend(email, resetCode);
  }
};

/**
 * Send password reset code email using Resend API
 */
const sendPasswordResetCodeEmailViaResend = async (email, resetCode) => {
  try {
    const RESEND_API_KEY = process.env.REACT_APP_RESEND_API_KEY || 're_crd8tq6E_HUAwUZQX95tnLcoFMJrNaNog';
    
    console.log('📧 Attempting to send password reset code email via Resend to:', email);
    
    if (!RESEND_API_KEY || RESEND_API_KEY === '') {
      console.error('❌ Resend API key not found!');
      return { success: false, error: 'Email service not configured. API key missing.' };
    }

    const fetchOptions = {
      method: 'POST',
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Guardian Waves <onboarding@resend.dev>',
        to: [email],
        subject: 'Reset Your Guardian Waves Password',
        html: getPasswordResetCodeEmailHTML(resetCode),
        text: getPasswordResetCodeEmailText(resetCode),
      }),
    };

    const response = await fetch('https://api.resend.com/emails', fetchOptions);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch (parseError) {
        const textResponse = await response.text();
        errorMessage = `Failed to send email (Status: ${response.status})`;
      }
      throw new Error(errorMessage);
    }

    const responseData = await response.json();

    console.log('✅ Password reset code email sent via Resend:', {
      emailId: responseData.id,
      to: email,
    });
    return { success: true, emailId: responseData.id };
  } catch (error) {
    console.error('❌ Error sending password reset code email:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to send password reset email. Please try again.' 
    };
  }
};

/**
 * Password reset code email HTML template
 */
const getPasswordResetCodeEmailHTML = (resetCode) => {
  return `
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
        .button {
          display: inline-block;
          padding: 12px 30px;
          background-color: #0A4D68;
          color: #ffffff;
          text-decoration: none;
          border-radius: 6px;
          margin: 20px 0;
          font-weight: bold;
        }
        .button:hover {
          background-color: #088395;
        }
        .token-box {
          background-color: #f0f8ff;
          border: 2px dashed #0A4D68;
          border-radius: 8px;
          padding: 15px;
          margin: 20px 0;
          font-family: 'Courier New', monospace;
          word-break: break-all;
          text-align: center;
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
        
        <h2 style="color: #0A4D68;">Password Reset Code</h2>
        
        <p class="message">
          Hello,<br><br>
          You've requested to reset your password for your Guardian Waves account. 
          Please use the code below to reset your password:
        </p>
        
        <div class="otp-code">
          <div style="margin-bottom: 10px; color: #666; font-size: 14px;">Your password reset code:</div>
          <div class="code">${resetCode}</div>
        </div>
        
        <div class="warning">
          <strong>⚠️ Security Notice:</strong><br>
          This code will expire in 10 minutes. Do not share this code with anyone.
          If you didn't request this password reset, please ignore this email.
        </div>
        
        <p class="message">
          If you didn't request a password reset, please ignore this email or contact support if you have concerns.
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
  `;
};

/**
 * Password reset code email plain text template
 */
const getPasswordResetCodeEmailText = (resetCode) => {
  return `
Guardian Waves - Password Reset Code

Hello,

You've requested to reset your password for your Guardian Waves account.

Your password reset code is: ${resetCode}

This code will expire in 10 minutes. Do not share this code with anyone.

If you didn't request this password reset, please ignore this email.

© ${new Date().getFullYear()} Guardian Waves
Philippine Coast Guard File Management System
  `.trim();
};



