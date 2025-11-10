# EmailJS Setup Guide (Recommended - No CORS Issues!)

EmailJS is designed for client-side email sending and handles CORS automatically. This avoids the "Failed to fetch" errors you're experiencing with Resend API.

## Why EmailJS?
- ✅ **200 emails/month FREE** (perfect for development/testing)
- ✅ **No CORS issues** - Designed for browser use
- ✅ **Easy setup** - 5 minutes
- ✅ **Automatic fallback** - Falls back to Resend if EmailJS fails

## Quick Setup (5 minutes)

### Step 1: Sign Up for EmailJS
1. Go to: https://www.emailjs.com/
2. Click **"Sign Up"** (free account)
3. Sign up with your email
4. Verify your email address

### Step 2: Create Email Service
1. After login, go to **"Email Services"** in dashboard
2. Click **"Add New Service"**
3. Choose **"Gmail"** (or your preferred email provider)
4. Follow the setup instructions:
   - For Gmail: Connect your Gmail account
   - Authorize EmailJS to send emails on your behalf
5. **Copy the Service ID** (looks like: `service_xxxxxxx`)

✅ **Your Service ID:** `service_ikaxb13` (already configured!)

### Step 3: Select/Create Email Template
1. Go to **"Email Templates"** in dashboard
2. Click **"Create New Template"** OR **Select "One-Time Password"** from the template library
3. **✅ Choose "One-Time Password" template** (already available in EmailJS)
4. **✅ Use "Desktop" view** (you can also preview Mobile)
5. Customize the template with Guardian Waves branding:

**Subject:**
```
Your Guardian Waves Verification Code
```

**Body (HTML):**
```html
<h2>Guardian Waves - Account Verification</h2>
<p>Hello,</p>
<p>Your verification code is:</p>
<h1 style="font-size: 32px; color: #0A4D68; letter-spacing: 5px;">{{otp_code}}</h1>
<p>This code will expire in 10 minutes.</p>
<p>If you didn't request this code, please ignore this email.</p>
<p><br>Best regards,<br>Guardian Waves Team</p>
```

4. **Template Variables to Use:**
   - `{{to_email}}` - Recipient email
   - `{{otp_code}}` - The 6-digit OTP code
   - `{{subject}}` - Email subject
   - `{{message}}` - Custom message (optional)

5. **Copy the Template ID** (looks like: `template_xxxxxxx`)

### Step 4: Get Public Key
1. Go to **"Account"** → **"General"**
2. Find **"Public Key"** (looks like: `xxxxxxx_xxxxxxxxxxxx`)
3. **Copy the Public Key**

### Step 5: Configure in Your App
1. Open `guardianwaves/.env` file
2. Add these three variables:

```env
REACT_APP_EMAILJS_SERVICE_ID=service_xxxxxxx
REACT_APP_EMAILJS_TEMPLATE_ID=template_xxxxxxx
REACT_APP_EMAILJS_PUBLIC_KEY=xxxxxxx_xxxxxxxxxxxx
```

**Example:**
```env
REACT_APP_EMAILJS_SERVICE_ID=service_abc123
REACT_APP_EMAILJS_TEMPLATE_ID=template_xyz789
REACT_APP_EMAILJS_PUBLIC_KEY=user_abcdefghijklmnop
REACT_APP_RESEND_API_KEY=re_crd8tq6E_HUAwUZQX95tnLcoFMJrNaNog
```

### Step 6: Restart React App
```powershell
# Stop current app (Ctrl+C)
# Then restart:
npm start
```

### Step 7: Test It!
1. Sign in with Google as a **NEW user**
2. Check your email inbox
3. You should receive the OTP email! 🎉

## How It Works

The code automatically:
1. ✅ Tries EmailJS first (no CORS issues)
2. ✅ Falls back to Resend API if EmailJS fails
3. ✅ Shows OTP in console if both fail (dev mode)

## Troubleshooting

### EmailJS not sending emails
- Check that Service ID, Template ID, and Public Key are correct
- Verify email service is connected (Gmail account authorized)
- Check EmailJS dashboard for error logs
- Make sure template variables match (`{{otp_code}}`, `{{to_email}}`)

### Still seeing "Failed to fetch"
- This means EmailJS is not configured yet
- The code will automatically fallback to Resend
- Once EmailJS is configured, it should work!

### Want to use Resend instead?
Add to `.env`:
```env
REACT_APP_USE_EMAILJS=false
```

## Free Tier Limits

| Service | Free Tier |
|---------|-----------|
| **EmailJS** | 200 emails/month |
| Resend | 100 emails/day |

Both are more than enough for development and testing!

## Files Modified
- ✅ `src/services/emailService.js` - Added EmailJS support with automatic fallback
- ✅ `package.json` - Added `@emailjs/browser` package

That's it! Once configured, EmailJS should work immediately without CORS issues! 🚀

