# OTP Email Setup Guide

This guide will help you set up email sending for OTP verification codes in Guardian Waves.

## Prerequisites

1. A Gmail account (or another email service that supports SMTP)
2. Firebase CLI installed (`npm install -g firebase-tools`)
3. Node.js 18 or higher

## Setup Steps

### Step 1: Install Firebase Functions Dependencies

Navigate to the functions directory and install dependencies:

**For PowerShell (Windows):**
```powershell
cd guardianwaves\functions
npm install --legacy-peer-deps
```

**For Bash (Linux/Mac):**
```bash
cd guardianwaves/functions
npm install --legacy-peer-deps
```

Note: The `--legacy-peer-deps` flag is needed to resolve dependency conflicts between firebase-admin versions.

### Step 2: Configure Email Service

#### Option A: Using Gmail (Recommended for Development/Testing)

1. **Enable 2-Step Verification** on your Google Account:
   - Go to https://myaccount.google.com/security
   - Enable "2-Step Verification"

2. **Generate an App Password**:
   - Go to https://myaccount.google.com/apppasswords
   - Create an app password for "Mail"
   - Copy the 16-character password (it will look like: `abcd efgh ijkl mnop`)

3. **Set Environment Variables**:

   For local testing:
   ```bash
   # In functions directory, create .env file (don't commit this!)
   echo "EMAIL_USER=your-email@gmail.com" > .env
   echo "EMAIL_PASS=your-16-char-app-password" >> .env
   ```

   For Firebase deployment, set them in Firebase Console:
   ```bash
   firebase functions:config:set email.user="your-email@gmail.com"
   firebase functions:config:set email.pass="your-16-char-app-password"
   ```

#### Option B: Using SendGrid (Recommended for Production)

1. Sign up at https://sendgrid.com
2. Get your API key from SendGrid dashboard
3. Update `functions/index.js` to use SendGrid SMTP
4. Set environment variables with SendGrid credentials

#### Option C: Using Custom SMTP

Update the `createTransporter()` function in `functions/index.js` to use your SMTP settings.

### Step 3: Deploy Cloud Function

```bash
# Make sure you're logged in to Firebase
firebase login

# Deploy the function
cd guardianwaves
firebase deploy --only functions:sendOTPEmail
```

### Step 4: Test the Setup

1. Start your React app: `npm start`
2. Sign in with Google as a new user
3. Check your email for the OTP code
4. Enter the code to verify your account

## Troubleshooting

### Email Not Being Sent

1. **Check Firebase Function Logs**:
   ```bash
   firebase functions:log
   ```

2. **Verify Environment Variables**:
   ```bash
   firebase functions:config:get
   ```

3. **Test Locally** (with Firebase Emulator):
   ```bash
   cd functions
   npm run serve
   ```

### Common Errors

- **"Email configuration not found"**: Set EMAIL_USER and EMAIL_PASS environment variables
- **"Invalid credentials"**: Check your Gmail app password is correct
- **"Authentication failed"**: Verify 2-Step Verification is enabled and app password is valid

### Security Notes

- ⚠️ **Never commit `.env` files or environment variables to Git**
- 🔒 Use Firebase Functions environment config for production
- 📧 Consider using a dedicated email service (SendGrid, Mailgun) for production
- 🔐 App passwords are more secure than regular passwords

## Production Recommendations

1. **Use a Professional Email Service**: 
   - SendGrid, Mailgun, or AWS SES for better deliverability
   - Better spam handling and analytics

2. **Rate Limiting**: 
   - Already implemented (10-minute expiration, max 5 attempts)

3. **Email Templates**: 
   - Customize the HTML template in `functions/index.js`
   - Add your branding

4. **Monitoring**: 
   - Set up Firebase Functions alerts
   - Monitor email delivery rates

## Files Modified

- ✅ `functions/index.js` - Cloud Function for sending emails
- ✅ `functions/package.json` - Dependencies
- ✅ `firebase.json` - Functions configuration
- ✅ `src/services/otpService.js` - Updated to call Cloud Function

## Next Steps

After deployment:
1. Test with a real email address
2. Monitor function logs for any errors
3. Consider setting up email analytics
4. Update email template with your branding

