/**
 * Browser-Based Vessel Test Accounts Cleanup Script
 * 
 * This script can be run directly in your browser console on the Firebase Console page
 * to clean up the 283 vessel test accounts created on October 9, 2025
 * 
 * Instructions:
 * 1. Go to Firebase Console > Authentication > Users
 * 2. Open browser console (F12)
 * 3. Copy and paste this entire script
 * 4. Press Enter to execute
 */

console.log('🚀 Starting Vessel Test Accounts Cleanup...');
console.log('📋 This will clean up accounts with pattern: @vessel.guardian...');
console.log('⚠️ Make sure you are on the Firebase Console Authentication page');

// Function to simulate clicking delete button for each user
async function cleanupVesselTestAccounts() {
    try {
        // Get all user rows from the current page
        const userRows = document.querySelectorAll('[data-testid="user-row"], .user-row, tr[data-uid]');
        
        if (userRows.length === 0) {
            console.log('❌ No user rows found. Make sure you are on the Authentication > Users page');
            return;
        }
        
        console.log(`🔍 Found ${userRows.length} user rows on current page`);
        
        let vesselAccountCount = 0;
        let deletedCount = 0;
        
        // Process each user row
        for (let i = 0; i < userRows.length; i++) {
            const row = userRows[i];
            
            // Look for email in the row
            const emailElement = row.querySelector('[data-testid="user-email"], .user-email, td:nth-child(1)');
            if (!emailElement) continue;
            
            const email = emailElement.textContent.trim();
            
            // Check if this is a vessel test account
            if (email.includes('@vessel.guardian') || email.includes('@vessel.gu...')) {
                vesselAccountCount++;
                console.log(`🎯 Found vessel test account: ${email}`);
                
                try {
                    // Look for delete button in this row
                    const deleteButton = row.querySelector('[data-testid="delete-user"], .delete-user, button[aria-label*="delete"], button[title*="delete"]');
                    
                    if (deleteButton) {
                        console.log(`🗑️ Attempting to delete: ${email}`);
                        
                        // Click the delete button
                        deleteButton.click();
                        
                        // Wait for confirmation dialog
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        
                        // Look for confirmation button
                        const confirmButton = document.querySelector('[data-testid="confirm-delete"], .confirm-delete, button[aria-label*="confirm"], button:contains("Delete")');
                        
                        if (confirmButton) {
                            confirmButton.click();
                            deletedCount++;
                            console.log(`✅ Deleted: ${email}`);
                            
                            // Wait before next deletion
                            await new Promise(resolve => setTimeout(resolve, 2000));
                        } else {
                            console.log(`⚠️ Could not find confirmation button for: ${email}`);
                        }
                    } else {
                        console.log(`⚠️ Could not find delete button for: ${email}`);
                    }
                } catch (error) {
                    console.error(`❌ Error deleting ${email}:`, error);
                }
            }
        }
        
        console.log(`\n📊 Cleanup Summary:`);
        console.log(`🎯 Vessel test accounts found: ${vesselAccountCount}`);
        console.log(`✅ Successfully deleted: ${deletedCount}`);
        console.log(`📄 Processed page: ${window.location.href}`);
        
        if (vesselAccountCount > 0 && deletedCount < vesselAccountCount) {
            console.log(`\n⚠️ Note: ${vesselAccountCount - deletedCount} accounts could not be deleted automatically`);
            console.log('💡 You may need to delete them manually or refresh the page and run the script again');
        }
        
    } catch (error) {
        console.error('❌ Script error:', error);
    }
}

// Alternative: Manual deletion helper
function showManualDeletionSteps() {
    console.log(`
📋 Manual Deletion Steps (Alternative Method):
=============================================

1. 🔍 Search for vessel accounts:
   - In the search bar, type: @vessel.guardian
   - This will filter to show only vessel test accounts

2. 🗑️ Delete each account:
   - Click on each vessel account
   - Click the "Delete user" button (trash icon)
   - Confirm the deletion

3. 📊 Expected results:
   - Should delete ~283 vessel test accounts
   - All created on October 9, 2025
   - Pattern: *@vessel.guardian...

4. ✅ Verification:
   - Search again for @vessel.guardian
   - Should show 0 results after cleanup

💡 Tip: You can select multiple accounts and delete them in batches if the UI supports it.
`);
}

// Main execution
console.log('🚀 Vessel Test Accounts Cleanup Script Loaded');
console.log('📋 Choose your cleanup method:');
console.log('1. Run: cleanupVesselTestAccounts() - for automatic cleanup');
console.log('2. Run: showManualDeletionSteps() - for manual steps');

// Auto-start the cleanup
console.log('\n🔄 Starting automatic cleanup in 3 seconds...');
console.log('⏹️ Press Ctrl+C to cancel');

setTimeout(() => {
    cleanupVesselTestAccounts();
}, 3000);
