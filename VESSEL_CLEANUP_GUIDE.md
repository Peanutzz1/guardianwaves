# Vessel Test Accounts Cleanup Guide

## Overview
This guide will help you clean up the test vessel accounts that were created on October 9, 2025. These accounts follow the pattern `*@vessel.guardianwaves.internal` and appear to be test data for the maritime management system.

## Quick Setup (5 minutes)

### Step 1: Download Firebase Service Account Key
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `guardianwaves`
3. Click the gear icon ⚙️ → **Project Settings**
4. Go to **Service Accounts** tab
5. Click **Generate New Private Key**
6. Download the JSON file (keep it secure!)

### Step 2: Configure the Cleanup Script
1. Open `cleanup-vessel-test-accounts.js`
2. Find the `serviceAccount` object (around line 25)
3. Replace the placeholder with your downloaded JSON content:

```javascript
const serviceAccount = {
  type: "service_account",
  project_id: "guardianwaves-68df1",
  private_key_id: "your-actual-private-key-id",
  private_key: "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk-xxxxx@guardianwaves-68df1.iam.gserviceaccount.com",
  client_id: "your-actual-client-id",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-xxxxx%40guardianwaves-68df1.iam.gserviceaccount.com"
};
```

### Step 3: Install Dependencies
```bash
cd guardianwaves
npm install firebase-admin readline
```

### Step 4: Test the Script
```bash
# First, list the vessel test accounts to see what will be deleted
node cleanup-vessel-test-accounts.js --list-vessel-users
```

### Step 5: Execute Cleanup
```bash
# Delete all vessel test accounts
node cleanup-vessel-test-accounts.js --delete-vessel-users

# Or delete all accounts created on October 9, 2025
node cleanup-vessel-test-accounts.js --delete-by-date 2025-10-09
```

## Alternative: Manual Cleanup via Firebase Console

If you prefer manual cleanup:

### Steps:
1. Go to [Firebase Console](https://console.firebase.google.com/) → `guardianwaves` → **Authentication** → **Users**
2. In the search bar, type: `@vessel.guardianwaves.internal`
3. This will show all vessel test accounts
4. Click on each account and click **Delete user**
5. Confirm each deletion

## What Gets Cleaned Up

### Target Accounts:
- **Pattern**: `*@vessel.guardianwaves.internal`
- **Created**: October 9, 2025
- **Examples**:
  - `filipinas_nasipit@vessel.guardianwaves.internal`
  - `filipinas_ozamis@vessel.guardianwaves.internal`
  - `filipinas_surigao_del_no...@vessel.guardianwaves.internal`
  - `filipinas_cebu@vessel.guardianwaves.internal`
  - `filipinas_iloilo@vessel.guardianwaves.internal`
  - `jeric_jay@vessel.guardianwaves.internal`
  - `csk_seis@vessel.guardianwaves.internal`
  - `everwin_15@vessel.guardianwaves.internal`
  - `olivia@vessel.guardianwaves.internal`
  - `kheri_2@vessel.guardianwaves.internal`

### What Gets Deleted:
- ✅ Firebase Authentication user accounts
- ✅ Firestore user documents (if any)
- ✅ Firestore client documents (if any)

### What Stays Safe:
- ✅ Real user accounts (not test accounts)
- ✅ Admin accounts
- ✅ Production data

## Safety Features

### Built-in Protections:
- **Confirmation prompts** before deletion
- **List command** to preview what will be deleted
- **Individual error handling** - if one fails, others continue
- **Rate limiting** to avoid Firebase API limits
- **Detailed logging** of all operations

### Before Running:
1. **Backup important data** (if needed)
2. **Test with list command first**
3. **Verify the accounts are indeed test accounts**
4. **Run during low-traffic periods**

## Troubleshooting

### Common Issues:

#### "Failed to initialize Firebase Admin SDK"
- **Solution**: Check your service account JSON is correctly formatted
- **Check**: Make sure all required fields are present

#### "Permission denied"
- **Solution**: Ensure your service account has proper roles:
  - Firebase Authentication Admin
  - Cloud Firestore User

#### "No vessel test accounts found"
- **Possible reasons**:
  - Accounts were already deleted
  - Different email pattern
  - Script configuration issue

### Getting Help:
1. Check the console output for specific error messages
2. Verify your Firebase project ID matches
3. Ensure your service account has proper permissions

## Verification

After cleanup, verify success:

### Check Firebase Console:
1. Go to Authentication → Users
2. Search for `@vessel.guardianwaves.internal`
3. Should show no results

### Check Script Output:
The script will show a summary:
```
📊 Deletion Summary:
✅ Successfully deleted: X vessel test accounts
❌ Failed to delete: 0 vessel test accounts
📧 Total processed: X accounts
```

## Next Steps

After cleanup:
1. **Monitor** for any new test accounts
2. **Implement** better test data management
3. **Consider** using a separate Firebase project for testing
4. **Document** this cleanup process for future reference

---

## Quick Commands Reference

```bash
# List vessel test accounts
node cleanup-vessel-test-accounts.js --list-vessel-users

# Delete vessel test accounts
node cleanup-vessel-test-accounts.js --delete-vessel-users

# Delete accounts created on specific date
node cleanup-vessel-test-accounts.js --delete-by-date 2025-10-09

# Skip confirmation (use with caution!)
node cleanup-vessel-test-accounts.js --delete-vessel-users --confirm
```

**⚠️ Remember**: Always test with `--list-vessel-users` first to see what will be deleted!

