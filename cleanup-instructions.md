# Quick Cleanup Instructions for 283 Vessel Test Accounts

## 🚀 Fastest Method: Firebase Console Manual Cleanup

Since you have **283 vessel test accounts** to delete, here's the quickest approach:

### Step 1: Go to Firebase Console
1. Open [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `guardianwaves`
3. Go to **Authentication** → **Users**

### Step 2: Filter to Show Only Vessel Accounts
1. In the search bar at the top, type: `@vessel.guardian`
2. This will filter to show only the vessel test accounts
3. You should see all 283 accounts listed

### Step 3: Bulk Delete (if available)
1. Look for a "Select All" checkbox or bulk action button
2. If available, select all vessel accounts and delete in batches
3. If not available, proceed to individual deletion

### Step 4: Individual Deletion
1. Click on the first vessel account
2. Click the **Delete user** button (trash icon)
3. Confirm the deletion
4. Repeat for all 283 accounts

## 🤖 Alternative: Browser Console Script

If you want to try automated cleanup:

### Step 1: Open Browser Console
1. Stay on the Firebase Console Authentication page
2. Press **F12** to open Developer Tools
3. Go to the **Console** tab

### Step 2: Run the Cleanup Script
1. Copy the entire content of `browser-cleanup-script.js`
2. Paste it into the console
3. Press **Enter** to execute

### Step 3: Monitor Progress
- The script will automatically find and delete vessel accounts
- Watch the console for progress updates
- It will show a summary when complete

## 📊 What You're Deleting

### Target Accounts (283 total):
- **Pattern**: `*@vessel.guardian...`
- **Created**: October 9, 2025
- **Examples**:
  - `princess_sapphire@ves...`
  - `smv_loader@vessel.gu...`
  - `rocco@vessel.guardian...`
  - `filipinas_nasipit@vessel.guardian...`
  - `jeric_jay@vessel.guardian...`
  - And 278 more...

### Safe Accounts (NOT deleted):
- Real user accounts
- Admin accounts
- Production accounts

## ⚡ Quick Commands

### For Manual Cleanup:
1. Search: `@vessel.guardian`
2. Delete each account individually
3. Verify: Search again should show 0 results

### For Automated Cleanup:
1. Open console (F12)
2. Paste browser script
3. Wait for completion

## ✅ Verification

After cleanup:
1. Search for `@vessel.guardian` in Firebase Console
2. Should show **0 results**
3. Total user count should decrease by ~283

## 🚨 Important Notes

- **Backup**: These appear to be test accounts, but ensure no important data
- **Time**: Manual deletion of 283 accounts may take 10-15 minutes
- **Batches**: Delete in small batches to avoid overwhelming the system
- **Verification**: Always verify the cleanup was successful

## 🆘 If You Need Help

If the automated script doesn't work:
1. Use the manual method (most reliable)
2. Delete in batches of 10-20 accounts
3. Take breaks between batches
4. Verify progress by searching periodically

---

**🎯 Goal**: Remove all 283 vessel test accounts created on October 9, 2025
**⏱️ Estimated Time**: 10-15 minutes for manual cleanup
**✅ Success Criteria**: Search for `@vessel.guardian` returns 0 results
