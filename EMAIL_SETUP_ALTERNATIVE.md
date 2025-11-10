# Alternative Email Setup (Without Firebase Blaze Plan)

Since Firebase Cloud Functions require the Blaze plan, here's a free alternative using **Resend** API.

## Why Resend?

- ✅ **100 emails/day FREE** (perfect for development/testing)
- ✅ No credit card required
- ✅ Easy to set up (5 minutes)
- ✅ Professional email delivery
- ✅ Simple API

## Setup Steps

### Step 1: Sign Up for Resend

1. Go to: https://resend.com/signup
2. Sign up with your email (free account)
3. Verify your email address

### Step 2: Get API Key

1. After login, go to: https://resend.com/api-keys
2. Click **"Create API Key"**
3. Name it: **"Guardian Waves OTP"**
4. Copy the API key (starts with `re_...`)

⚠️ **Important**: Copy the key immediately - you won't see it again!

### Step 3: Configure in Your App

#### Option A: Environment Variable (Recommended for Production)

1. Create a `.env` file in the `guardianwaves` folder:
   ```
   REACT_APP_RESEND_API_KEY=re_your_api_key_here
   ```

2. Restart your React app:
   ```powershell
   npm start
   ```

#### Option B: Hardcode for Testing (Quick Setup)

1. Open `guardianwaves/src/services/emailService.js`
2. Find line with: `const RESEND_API_KEY = process.env.REACT_APP_RESEND_API_KEY || '';`
3. Replace with: `const RESEND_API_KEY = 're_your_api_key_here';`

⚠️ **Security Warning**: Don't commit hardcoded keys to Git!

### Step 4: Test It

1. Start your app: `npm start`
2. Sign in with Google as a **NEW user**
3. Check the user's email inbox
4. You should receive the OTP email!

## Alternative Email Services

If Resend doesn't work for you, here are other free options:

### Option 2: SendGrid (100 emails/day FREE)
1. Sign up: https://signup.sendgrid.com/
2. Get API key from Settings → API Keys
3. Update `emailService.js` to use SendGrid API

### Option 3: Mailgun (5000 emails/month FREE)
1. Sign up: https://www.mailgun.com/
2. Get API key from Dashboard
3. Update `emailService.js` to use Mailgun API

## Current Implementation

The code is already set up to use Resend. You just need to:

1. ✅ Get Resend API key
2. ✅ Add it to `.env` file as `REACT_APP_RESEND_API_KEY`
3. ✅ Restart your app
4. ✅ Test!

## Verification Domain (Optional - For Production)

By default, Resend sends from `onboarding@resend.dev`. For production:

1. Add your domain in Resend dashboard
2. Update the `from` field in `emailService.js`:
   ```javascript
   from: 'Guardian Waves <noreply@yourdomain.com>',
   ```

## Troubleshooting

### "Email service not configured"
- Check that `REACT_APP_RESEND_API_KEY` is set in `.env`
- Restart your React app after adding the key
- Make sure the key starts with `re_`

### Email not received
- Check spam folder
- Verify the email address is correct
- Check Resend dashboard for delivery status
- Check browser console for errors

### API Key not working
- Verify the key is correct (starts with `re_`)
- Check Resend dashboard to ensure key is active
- Make sure you're using the correct key

## Files Modified

- ✅ `src/services/emailService.js` - New email service using Resend
- ✅ `src/services/otpService.js` - Updated to use new email service

## Cost Comparison

| Service | Free Tier | Paid Plans |
|---------|-----------|------------|
| **Resend** | 100 emails/day | $20/month for 50k emails |
| SendGrid | 100 emails/day | $15/month for 40k emails |
| Mailgun | 5,000 emails/month | $35/month for 50k emails |
| Firebase Functions | Requires Blaze plan | Free tier includes functions |

## Quick Setup Command

```powershell
# 1. Create .env file in guardianwaves folder
echo REACT_APP_RESEND_API_KEY=re_your_key_here > guardianwaves\.env

# 2. Restart app
cd guardianwaves
npm start
```

That's it! Your OTP emails should now work without needing Firebase Blaze plan! 🎉



