# Complete Gmail OTP Setup Guide - Step by Step

This guide will walk you through setting up Gmail to send OTP verification emails for Guardian Waves.

## Prerequisites Checklist

- [ ] Gmail account
- [ ] Firebase CLI installed (`firebase-tools`)
- [ ] Node.js installed
- [ ] Firebase project access

---

## Step 1: Enable 2-Step Verification on Gmail

1. **Go to Google Account Security**:
   - Visit: https://myaccount.google.com/security
   - Sign in with your Gmail account

2. **Enable 2-Step Verification**:
   - Scroll to "How you sign in to Google"
   - Click on **"2-Step Verification"**
   - Follow the prompts to enable it (you'll need your phone)
   - Complete the setup process

   ⚠️ **Important**: You MUST enable 2-Step Verification to generate App Passwords

---

## Step 2: Generate Gmail App Password

1. **Go to App Passwords**:
   - Visit: https://myaccount.google.com/apppasswords
   - Or navigate: Google Account → Security → 2-Step Verification → App Passwords

2. **Create App Password**:
   - Select app: Choose **"Mail"**
   - Select device: Choose **"Other (Custom name)"**
   - Enter name: Type **"Guardian Waves OTP"**
   - Click **"Generate"**

3. **Copy the App Password**:
   - Google will show a 16-character password like: `abcd efgh ijkl mnop`
   - **IMPORTANT**: Copy this password immediately (remove spaces: `abcdefghijklmnop`)
   - You won't be able to see it again!

   💡 **Tip**: Store this password securely. You'll need it in the next step.

---

## Step 3: Install Firebase Functions Dependencies

Open PowerShell or Command Prompt and navigate to your project:

```powershell
# Navigate to GuardianWaves directory
cd C:\Users\eljun\Desktop\GuardianWaves

# Navigate to functions directory
cd guardianwaves\functions

# Install dependencies
npm install --legacy-peer-deps
```

Wait for installation to complete. You should see "added X packages".

---

## Step 4: Login to Firebase CLI

Make sure you're logged in to Firebase:

```powershell
# Check if logged in
firebase login:list

# If not logged in, run:
firebase login
```

Follow the browser prompt to authenticate with Firebase.

---

## Step 5: Set Firebase Functions Configuration

Configure your Gmail credentials in Firebase:

```powershell
# Navigate back to project root
cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves

# Set your Gmail address (replace with your actual Gmail)
firebase functions:config:set email.user="your-email@gmail.com"

# Set your App Password (replace with the 16-character password from Step 2)
firebase functions:config:set email.pass="abcdefghijklmnop"
```

**Example**:
```powershell
firebase functions:config:set email.user="guardianwaves@gmail.com"
firebase functions:config:set email.pass="abcd efgh ijkl mnop"
```

⚠️ **Note**: Use the 16-character App Password (you can include or remove spaces, both work)

---

## Step 6: Verify Configuration

Check that your configuration was saved correctly:

```powershell
firebase functions:config:get
```

You should see:
```
{
  "email": {
    "user": "your-email@gmail.com",
    "pass": "your-app-password"
  }
}
```

---

## Step 7: Deploy the Cloud Function

Deploy the function to Firebase:

```powershell
# Make sure you're in the project root
cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves

# Deploy only the OTP email function
firebase deploy --only functions:sendOTPEmail
```

**Expected output**:
```
✔  functions[sendOTPEmail(us-central1)] Successful create operation.

Function URL (callable): https://us-central1-guardianwaves-68df1.cloudfunctions.net/sendOTPEmail
```

⏱️ **Wait time**: Deployment takes 2-5 minutes. Be patient!

---

## Step 8: Test the Setup

### Option A: Test via Browser Console (Quick Test)

1. **Start your React app**:
   ```powershell
   cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves
   npm start
   ```

2. **Open browser console** (F12)
3. **Sign in with Google** as a **NEW user** (use a test Gmail account)
4. **Check the browser console** - you should see:
   - `✅ OTP email sent successfully` OR
   - `🔐 DEV MODE: OTP Code: XXXXXX` (if email fails but OTP was generated)

5. **Check the email inbox** of the user who signed in
6. **Look for email from**: `Guardian Waves <your-email@gmail.com>`
7. **Subject**: "Your Guardian Waves Verification Code"

### Option B: Check Firebase Logs

If email doesn't arrive, check function logs:

```powershell
firebase functions:log --only sendOTPEmail
```

Look for errors or success messages.

---

## Troubleshooting

### ❌ "Email configuration not found"

**Problem**: Environment variables not set correctly.

**Solution**:
```powershell
# Re-set the configuration
firebase functions:config:set email.user="your-email@gmail.com"
firebase functions:config:set email.pass="your-app-password"

# Redeploy
firebase deploy --only functions:sendOTPEmail
```

### ❌ "Invalid login credentials"

**Problem**: Wrong App Password or 2-Step Verification not enabled.

**Solutions**:
1. Verify 2-Step Verification is enabled: https://myaccount.google.com/security
2. Generate a new App Password: https://myaccount.google.com/apppasswords
3. Update config with new password:
   ```powershell
   firebase functions:config:set email.pass="new-app-password"
   firebase deploy --only functions:sendOTPEmail
   ```

### ❌ "OTP email may not have been sent"

**Problem**: Function deployed but email service error.

**Solutions**:
1. Check Firebase logs: `firebase functions:log`
2. Verify App Password is correct (no spaces or special characters)
3. Make sure Gmail account isn't restricted or locked
4. Check spam folder in recipient's email

### ❌ Email goes to spam

**Problem**: Gmail filters marking as spam.

**Solutions**:
1. Ask recipient to mark as "Not Spam"
2. Consider using a dedicated email service (SendGrid) for production
3. Add SPF/DKIM records (advanced)

---

## Quick Reference Commands

```powershell
# Install dependencies
cd guardianwaves\functions
npm install --legacy-peer-deps

# Set email config
cd ..\..
firebase functions:config:set email.user="your-email@gmail.com"
firebase functions:config:set email.pass="your-app-password"

# Verify config
firebase functions:config:get

# Deploy function
firebase deploy --only functions:sendOTPEmail

# View logs
firebase functions:log --only sendOTPEmail

# Test locally
cd guardianwaves
npm start
```

---

## Success Indicators

✅ **You're all set when**:
- Function deploys successfully
- No errors in Firebase logs
- Users receive OTP emails within 10-30 seconds
- Email subject shows "Your Guardian Waves Verification Code"
- Email contains 6-digit OTP code

---

## Security Reminders

- 🔒 **Never commit** `.env` files or App Passwords to Git
- 🔐 App Passwords are safer than regular passwords
- 📧 Consider upgrading to SendGrid/Mailgun for production
- 🛡️ Keep your App Password secure

---

## Need Help?

Check these resources:
- Firebase Functions Docs: https://firebase.google.com/docs/functions
- Gmail App Passwords: https://support.google.com/accounts/answer/185833
- Firebase Logs: `firebase functions:log`

---

## Next Steps After Setup

Once working:
1. Test with multiple email addresses
2. Monitor email delivery rates
3. Consider customizing email template in `functions/index.js`
4. Set up email analytics (optional)
5. Plan for production email service upgrade



