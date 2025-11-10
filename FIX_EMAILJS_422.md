# Fixing EmailJS 422 Error - Step by Step

## ✅ Good News!
- Request is reaching EmailJS (no CORS issue!)
- API keys are loaded correctly
- The 422 error is a **configuration issue**, not a network issue

## 🔍 What 422 Error Means:
**422 = Unprocessable Entity** - EmailJS received the request but rejected it because:
1. Template variables don't match
2. Service/Template ID wrong  
3. Email service not connected
4. Missing required variables

## 📋 Step-by-Step Fix:

### Step 1: Get the EXACT Error Message

1. Open DevTools (F12)
2. Go to **Network** tab
3. Try sending OTP again (click "Resend Code")
4. Find the request: `api.emailjs.com/api/v1.0/email/send`
5. **Click on it**
6. Go to **"Response"** tab
7. Copy the error message (it will tell you exactly what's wrong!)

### Step 2: Check Your EmailJS Template

1. Go to EmailJS Dashboard: https://dashboard.emailjs.com/
2. Go to **"Email Templates"**
3. Click on your template: **"One-Time Password"** (`template_sztbhol`)
4. Check what variable names it uses:
   - Look for `{{code}}` or `{{otp_code}}` or similar
   - Note the EXACT variable names (case-sensitive!)

### Step 3: Check Email Service Connection

1. Go to EmailJS Dashboard → **"Email Services"**
2. Click on `service_ikaxb13`
3. Make sure it shows:
   - ✅ **"Connected"** status
   - ✅ **"Active"** status
   - Gmail account is linked

### Step 4: Common Variable Names

EmailJS "One-Time Password" template typically uses:
- `{{code}}` ← **Most common!**
- `{{user_email}}` or `{{email}}` (not `{{to_email}}`)
- `{{user_name}}` or `{{name}}` (optional)

**Our code currently sends:**
- `code` ✅
- `otp_code` ✅
- `verification_code` ✅
- `to_email` ⚠️ (template might want `user_email`)
- `to_name` ⚠️ (template might want `user_name`)

### Step 5: Quick Fix - Update Variable Names

If the template uses `{{user_email}}` instead of `{{to_email}}`, I can update the code to match!

**Tell me:**
1. What does the Network tab Response say? (the exact error)
2. OR what variable names does your template use?

## 🚀 Most Likely Fix:

The EmailJS "One-Time Password" template probably expects:
- `{{code}}` - for OTP (we're sending this ✅)
- `{{user_email}}` - for recipient (we're sending `to_email` ❌)

**Quick test:** Check the Network tab Response - it will tell you exactly!

---

## Alternative: Use Simple Template

If the pre-built template is causing issues, you can create a simple custom template:

1. Create New Template in EmailJS
2. Subject: `Your Guardian Waves Verification Code`
3. Body:
   ```
   Your verification code is: {{code}}
   
   This code expires in 10 minutes.
   ```
4. Use variable: `{{code}}` (we're already sending this!)

---

**The Network tab Response will show the exact error - check that first!** 📊

