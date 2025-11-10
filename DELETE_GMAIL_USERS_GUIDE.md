# How to Delete Gmail Users from Firebase Authentication

## Overview
Based on your Firebase Authentication console screenshot, I can see you have users with various email domains, but I don't see any Gmail addresses (`@gmail.com`) in the visible list. However, here are comprehensive methods to delete Gmail users from Firebase Authentication.

## Method 1: Firebase Console (Manual) - Easiest

### Steps:
1. **Go to Firebase Console**
   - Navigate to your project: `guardianwaves`
   - Click on "Authentication" in the left sidebar

2. **Search for Gmail Users**
   - In the search bar, type: `@gmail.com`
   - This will filter and show only users with Gmail addresses
   - If no results appear, there might not be any Gmail users

3. **Delete Individual Users**
   - Click on each Gmail user in the list
   - Click the "Delete user" button (usually a trash icon)
   - Confirm the deletion

### Screenshot Reference:
From your screenshot, I can see:
- Search bar: "Search by email address, phone number, or user UID"
- Users table with columns: Identifier, Providers, Created, Signed In, User UID
- No visible Gmail addresses in the current view

## Method 2: Firebase Admin SDK Script (Recommended for Bulk)

I've created a script for you: `delete-gmail-users.js`

### Setup Steps:
1. **Download Service Account Key**
   - Go to Firebase Console > Project Settings > Service Accounts
   - Click "Generate New Private Key"
   - Download the JSON file

2. **Configure the Script**
   - Open `delete-gmail-users.js`
   - Replace the `serviceAccount` object with your downloaded JSON content

3. **Run the Script**
   ```bash
   # List Gmail users first
   node delete-gmail-users.js --list-gmail-users
   
   # Delete all Gmail users
   node delete-gmail-users.js --delete-gmail-users
   
   # Delete users by specific domain
   node delete-gmail-users.js --delete-by-domain @gmail.com
   ```

## Method 3: Firebase CLI

### Setup:
```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# List all users
firebase auth:export users.json

# Delete specific user by UID
firebase auth:delete [user-uid]
```

## Method 4: Programmatic Deletion (Web App)

If you want to add this functionality to your web app:

```javascript
// Add this to your admin panel
async function deleteGmailUsers() {
  const users = await auth.listUsers();
  const gmailUsers = users.users.filter(user => 
    user.email && user.email.includes('@gmail.com')
  );
  
  for (const user of gmailUsers) {
    await auth.deleteUser(user.uid);
    console.log(`Deleted: ${user.email}`);
  }
}
```

## Important Notes

### ⚠️ Before Deleting:
1. **Backup Data**: Export user data if needed
2. **Check Dependencies**: Ensure no critical data depends on these users
3. **Test First**: Try with one user before bulk deletion

### 🔍 Finding Gmail Users:
- Search in Firebase Console: `@gmail.com`
- Look for Google Sign-In provider users
- Check creation dates for test accounts
- Users might be using Google OAuth instead of email/password

### 📊 From Your Screenshot:
- I see users with domains like `@vessel.g...` and `@guardian...`
- No Gmail addresses are visible in the current view
- All users appear to use email/password authentication (envelope icon)

## Quick Check Commands

```bash
# Check if you have any Gmail users
node delete-gmail-users.js --list-gmail-users

# If you want to delete all Gmail users
node delete-gmail-users.js --delete-gmail-users

# For specific email
node delete-gmail-users.js --delete-by-email user@gmail.com
```

## Troubleshooting

### If No Gmail Users Found:
1. They might be using Google Sign-In (different provider)
2. Check the "Providers" column in your screenshot
3. Search for `gmail.com` instead of `@gmail.com`

### If Deletion Fails:
1. Check Firebase permissions
2. Ensure you're using Admin SDK for bulk operations
3. Verify service account has proper roles

## Security Considerations

- Only run deletion scripts in secure environments
- Test with non-production data first
- Keep audit logs of deleted users
- Consider soft deletion instead of hard deletion

---

**Next Steps:**
1. Try searching for `@gmail.com` in your Firebase Console
2. If you find Gmail users, use Method 1 (Console) for small numbers
3. For bulk deletion, set up and use the Admin SDK script
4. Always backup important data before deletion
