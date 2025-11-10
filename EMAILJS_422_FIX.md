# Fixing EmailJS 422 Error

## The Problem
EmailJS is returning **422 (Unprocessable Entity)** error. This means:
- ✅ Request reached EmailJS successfully (no CORS issue!)
- ❌ Template variables don't match what the template expects

## The Solution

### Step 1: Check Template Variables in EmailJS

1. Go to EmailJS Dashboard → **Email Templates**
2. Click on your **"One-Time Password"** template (`template_sztbhol`)
3. Look at the template content - find where the OTP code is displayed
4. Check what variable name it uses (usually `{{code}}` or similar)

### Step 2: Common Variable Names in EmailJS Templates

The EmailJS "One-Time Password" template typically uses:
- `{{code}}` - Most common (this is what we're sending)
- `{{otp_code}}` - Alternative
- `{{verification_code}}` - Another alternative

### Step 3: Verify Template Configuration

In EmailJS template editor:
1. Make sure the template shows: `{{code}}` where the OTP should appear
2. If it shows something else, note the exact variable name
3. We can update the code to match

### Step 4: Check Required Fields

EmailJS might require specific fields. Check:
- `to_email` or `to_name` - Recipient email
- `code` - The OTP code itself
- `subject` - Email subject (might be auto-set in template)

### Step 5: Test Connection

1. Go to EmailJS Dashboard → **Email Services**
2. Click on your service (`service_ikaxb13`)
3. Make sure it's **connected** and shows "Active"
4. Test the connection if there's a "Test" button

## Quick Fix Options

### Option A: Check Network Tab Response

1. Open browser DevTools (F12)
2. Go to **Network** tab
3. Try sending OTP again
4. Click on the `api.emailjs.com` request
5. Go to **Response** tab
6. Look for error details - it will tell you what's wrong!

### Option B: Update Template Variables

If the template uses a different variable name:
1. Tell me the exact variable name from your template
2. I'll update the code to match it

### Option C: Use Simple Test Template

You can create a simple test template:
- Variable: `{{code}}`
- Subject: `Your Guardian Waves Verification Code`
- Body: `Your code is: {{code}}`

## Current Code Sends:

```javascript
{
  to_email: email,
  code: otpCode,                    // Most common
  otp_code: otpCode,                // Alternative
  verification_code: otpCode,       // Another alternative
  subject: 'Your Guardian Waves Verification Code',
  message: `Your Guardian Waves verification code is: ${otpCode}`,
  from_name: 'Guardian Waves',
}
```

## Next Steps

1. **Check Network tab Response** for exact error message
2. **Verify template variables** match what we're sending
3. **Test EmailJS service connection**
4. **Share the exact error details** from Network tab

The 422 error is fixable - we just need to match the template variables! 🚀

