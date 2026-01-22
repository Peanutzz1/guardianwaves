# Vessel Approval Email Notification Setup Guide

This guide will help you set up Gmail email notifications for clients when their vessels get approved.

> **⚠️ Note**: This guide uses Firebase Cloud Functions which requires a Blaze plan.  
> **✅ Alternative**: If you can't upgrade to Blaze plan, use **EmailJS instead** (no upgrade needed)!  
> See: **[VESSEL_APPROVAL_EMAIL_SETUP_EMAILJS.md](./VESSEL_APPROVAL_EMAIL_SETUP_EMAILJS.md)** for the EmailJS setup guide.

## Overview

When a vessel reaches **Step 5 (Fully Approved)**, the system will automatically send an email notification to the client's registered email address.

## Prerequisites

1. A Gmail account (or another email service that supports SMTP)
2. Firebase CLI installed (`npm install -g firebase-tools`)
3. Node.js 18 or higher
4. Firebase project configured

## Setup Steps

### Step 1: Configure Gmail App Password

1. **Enable 2-Step Verification** on your Google Account:
   - Go to https://myaccount.google.com/security
   - Enable "2-Step Verification"

2. **Generate an App Password**:
   - Go to https://myaccount.google.com/apppasswords
   - Create an app password for "Mail"
   - Copy the 16-character password (it will look like: `abcd efgh ijkl mnop`)

### Step 2: Set Firebase Functions Configuration

Configure your Gmail credentials in Firebase:

**For PowerShell (Windows):**
```powershell
# Navigate to project root
cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves

# Set your Gmail address (replace with your actual Gmail)
firebase functions:config:set email.user="your-email@gmail.com"

# Set your App Password (replace with the 16-character password from Step 1)
firebase functions:config:set email.pass="abcdefghijklmnop"
```

**For Bash (Linux/Mac):**
```bash
# Navigate to project root
cd guardianwaves

# Set your Gmail address
firebase functions:config:set email.user="your-email@gmail.com"

# Set your App Password
firebase functions:config:set email.pass="abcdefghijklmnop"
```

**Example:**
```powershell
firebase functions:config:set email.user="guardianwaves@gmail.com"
firebase functions:config:set email.pass="abcd efgh ijkl mnop"
```

⚠️ **Note**: Use the 16-character App Password (you can include or remove spaces, both work)

### Step 3: Verify Configuration

Check that your configuration was saved correctly:

```powershell
firebase functions:config:get
```

You should see:
```json
{
  "email": {
    "user": "your-email@gmail.com",
    "pass": "your-app-password"
  }
}
```

### Step 4: Deploy the Cloud Function

Deploy the vessel approval email function to Firebase:

```powershell
# Make sure you're in the project root
cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves

# Deploy the vessel approval email function
firebase deploy --only functions:sendVesselApprovalEmail
```

**Expected output:**
```
✔  functions[sendVesselApprovalEmail(us-central1)] Successful create operation.

Function URL (callable): https://us-central1-guardianwaves-68df1.cloudfunctions.net/sendVesselApprovalEmail
```

⏱️ **Wait time**: Deployment takes 2-5 minutes. Be patient!

### Step 5: Test the Setup

#### Option A: Test via Admin Panel (Recommended)

1. **Start your React app**:
   ```powershell
   cd guardianwaves
   npm start
   ```

2. **Login as Admin** and navigate to the vessel review page

3. **Approve a vessel** to Step 5 (Fully Approved)

4. **Check the client's email inbox** for the approval notification

#### Option B: Test via Browser Console

1. Open your app in the browser and login

2. Open browser console (F12)

3. Run this test code:
   ```javascript
   import { sendVesselApprovalEmail } from './services/vesselApprovalEmailService';
   
   sendVesselApprovalEmail(
     'test-vessel-id',
     'Test Vessel Name',
     'client-email@example.com',
     'Client Name'
   ).then(result => {
     console.log('Email result:', result);
   });
   ```

## How It Works

1. **When a vessel is approved** (reaches Step 5):
   - The system automatically fetches the client's email from the `client` collection
   - Calls the Firebase Cloud Function `sendVesselApprovalEmail`
   - The function sends a beautifully formatted HTML email to the client

2. **Email Content**:
   - Professional HTML email template
   - Vessel name and approval status
   - Approval date
   - Link to client dashboard
   - Guardian Waves branding

3. **Error Handling**:
   - If email sending fails, the approval process still completes
   - Errors are logged to the console for debugging
   - No impact on vessel approval workflow

## Troubleshooting

### Email Not Sending

1. **Check Firebase Functions logs**:
   ```powershell
   firebase functions:log
   ```

2. **Verify Gmail credentials**:
   ```powershell
   firebase functions:config:get
   ```

3. **Check client email exists**:
   - Ensure the vessel has a valid `userId`
   - Verify the client document has an `email` field in the `client` collection

### Common Issues

**Issue**: "Email configuration not found"
- **Solution**: Make sure you've set the Firebase config (Step 2)

**Issue**: "Authentication failed"
- **Solution**: Verify your Gmail App Password is correct and 2-Step Verification is enabled

**Issue**: "Client email not found"
- **Solution**: Ensure the vessel document has a valid `userId` and the client document exists with an `email` field

**Issue**: Function not deployed
- **Solution**: Run `firebase deploy --only functions:sendVesselApprovalEmail` again

## Email Template Customization

To customize the email template, edit the `mailOptions.html` section in:
```
guardianwaves/functions/index.js
```

Look for the `sendVesselApprovalEmail` function (around line 247) and modify the HTML template.

## Production Considerations

For production, consider:

1. **Using a dedicated email service** (SendGrid, Mailgun, AWS SES) instead of Gmail
2. **Setting up email templates** in a template service
3. **Adding email tracking** and analytics
4. **Implementing retry logic** for failed emails
5. **Setting up email queues** for high-volume scenarios

## Support

If you encounter any issues:
1. Check the Firebase Functions logs
2. Verify all configuration steps were completed
3. Ensure Gmail App Password is valid and not expired
4. Check browser console for frontend errors

## Files Modified/Created

- ✅ `guardianwaves/functions/index.js` - Added `sendVesselApprovalEmail` function
- ✅ `guardianwaves/src/services/vesselApprovalEmailService.js` - New service for calling the function
- ✅ `guardianwaves/src/services/vesselApprovalService.js` - Integrated email notification on approval

---

**Setup Complete!** 🎉

Your vessel approval email notifications are now configured. Clients will receive an email automatically when their vessels are approved!

