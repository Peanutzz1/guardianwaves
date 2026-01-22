# Vessel Approval Email Notification Setup Guide (EmailJS)

This guide will help you set up email notifications for clients when their vessels get approved using **EmailJS** (no Firebase Blaze plan required!).

## Overview

When a vessel reaches **Step 5 (Fully Approved)**, the system will automatically send an email notification to the client's registered email address using EmailJS.

## Prerequisites

1. An EmailJS account (free tier: 200 emails/month)
2. Your existing EmailJS credentials (already configured for OTP emails)

## Setup Steps

### Step 1: Check Your Current EmailJS Configuration

Your EmailJS is already set up for OTP emails. You can either:
- **Option A**: Use the same template (simpler, but less customized)
- **Option B**: Create a new template specifically for vessel approvals (recommended)

### Step 2: Create EmailJS Template for Vessel Approvals (Recommended)

1. **Go to EmailJS Dashboard**: https://dashboard.emailjs.com/admin/template

2. **Click "Create New Template"**

3. **Template Settings**:
   - **Template Name**: "Vessel Approval Notification"
   - **Subject**: `🎉 Your Vessel "{{vessel_name}}" Has Been Approved!`

4. **Email Content** (HTML):
   ```html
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
         {{#if client_name}}Dear {{client_name}},{{else}}Hello,{{/if}}<br><br>
         We are pleased to inform you that your vessel registration has been <strong>fully approved</strong>!
       </p>
       
       <div class="vessel-info">
         <h3>Vessel Details</h3>
         <p style="margin: 5px 0;"><strong>Vessel Name:</strong> {{vessel_name}}</p>
         <p style="margin: 5px 0;"><strong>Status:</strong> <span style="color: #10b981; font-weight: bold;">Fully Approved</span></p>
         <p style="margin: 5px 0;"><strong>Approval Date:</strong> {{approval_date}}</p>
       </div>
       
       <p class="message">
         Your vessel registration is now complete and active in the Guardian Waves system. 
         You can now access all vessel information and manage your maritime documents through your dashboard.
       </p>
       
       <div style="text-align: center;">
         <a href="{{dashboard_url}}" class="button">View Your Dashboard</a>
       </div>
       
       <p class="message">
         If you have any questions or need assistance, please don't hesitate to contact our support team.
       </p>
       
       <div class="footer">
         <p>© 2025 Guardian Waves. All rights reserved.</p>
         <p>Philippine Coast Guard File Management System</p>
         <p style="margin-top: 10px; color: #999;">
           This is an automated email. Please do not reply to this message.
         </p>
       </div>
     </div>
   </body>
   </html>
   ```

5. **Plain Text Version** (optional but recommended):
   ```
   Guardian Waves - Vessel Approval Notification

   {{#if client_name}}Dear {{client_name}},{{else}}Hello,{{/if}}

   We are pleased to inform you that your vessel registration has been FULLY APPROVED!

   Vessel Details:
   - Vessel Name: {{vessel_name}}
   - Status: Fully Approved
   - Approval Date: {{approval_date}}

   Your vessel registration is now complete and active in the Guardian Waves system. 
   You can now access all vessel information and manage your maritime documents through your dashboard.

   Visit your dashboard: {{dashboard_url}}

   If you have any questions or need assistance, please don't hesitate to contact our support team.

   © 2025 Guardian Waves
   Philippine Coast Guard File Management System

   This is an automated email. Please do not reply to this message.
   ```

6. **Save the template** and copy the **Template ID** (looks like: `template_xxxxxxx`)

### Step 3: Configure Environment Variables

Add the vessel approval template ID to your `.env` file in the `guardianwaves` directory:

```env
# Your existing EmailJS configuration
REACT_APP_EMAILJS_SERVICE_ID=service_ikaxb13
REACT_APP_EMAILJS_PUBLIC_KEY=your_public_key_here

# OTP Template (existing)
REACT_APP_EMAILJS_TEMPLATE_ID=template_xxxxxxx

# Vessel Approval Template (new - optional, will use OTP template if not set)
REACT_APP_EMAILJS_VESSEL_APPROVAL_TEMPLATE_ID=template_yyyyyyy
```

**Note**: If you don't set `REACT_APP_EMAILJS_VESSEL_APPROVAL_TEMPLATE_ID`, the system will use your OTP template as a fallback.

### Step 4: Restart Your React App

```powershell
# Stop current app (Ctrl+C)
# Then restart:
cd guardianwaves
npm start
```

### Step 5: Test It!

1. **Login as Admin** and navigate to the vessel review page
2. **Approve a vessel** to Step 5 (Fully Approved)
3. **Check the client's email inbox** for the approval notification

## How It Works

1. **When a vessel is approved** (reaches Step 5):
   - The system automatically fetches the client's email from the `client` collection
   - Calls EmailJS API with vessel approval details
   - EmailJS sends a beautifully formatted HTML email to the client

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

## Template Variables Available

The following variables are sent to your EmailJS template:

- `vessel_name` - The vessel name
- `vessel_id` - The vessel ID
- `client_email` - The client's email address
- `client_name` - The client's name (if available)
- `approval_date` - Formatted approval date
- `status` - "Fully Approved"
- `dashboard_url` - Link to client dashboard
- `subject` - Email subject line
- `message` - Approval message

## Troubleshooting

### Email Not Sending

1. **Check browser console** for error messages
2. **Verify EmailJS credentials** in your `.env` file
3. **Check EmailJS dashboard** for email logs and errors
4. **Verify template ID** matches your EmailJS template

### Common Issues

**Issue**: "EmailJS not configured"
- **Solution**: Make sure your `.env` file has `REACT_APP_EMAILJS_SERVICE_ID`, `REACT_APP_EMAILJS_PUBLIC_KEY`, and at least `REACT_APP_EMAILJS_TEMPLATE_ID`

**Issue**: "Template variables don't match" (422 error)
- **Solution**: Make sure your EmailJS template uses the variables listed above (e.g., `{{vessel_name}}`, `{{client_email}}`, etc.)

**Issue**: "Client email not found"
- **Solution**: Ensure the vessel document has a valid `userId` and the client document exists with an `email` field

## Using Existing OTP Template (Quick Start)

If you want to test quickly without creating a new template:

1. The system will use your existing OTP template
2. The email will include vessel approval information in the template variables
3. You can customize your OTP template to handle both OTP and approval emails

**Note**: For best results, create a dedicated template for vessel approvals.

## EmailJS Free Tier Limits

- **200 emails/month** on the free tier
- If you exceed this, consider upgrading to a paid plan or using a different email service

## Files Modified

- ✅ `guardianwaves/src/services/vesselApprovalEmailService.js` - Updated to use EmailJS
- ✅ `guardianwaves/src/services/vesselApprovalService.js` - Integrated email notification on approval

---

**Setup Complete!** 🎉

Your vessel approval email notifications are now configured using EmailJS. No Firebase Blaze plan required!

Clients will receive an email automatically when their vessels are approved!

