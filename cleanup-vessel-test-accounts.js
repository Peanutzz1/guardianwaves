#!/usr/bin/env node

/**
 * Vessel Test Accounts Cleanup Script
 * 
 * This script specifically targets the test vessel accounts created on October 9, 2025
 * that follow the pattern: *@vessel.guardianwaves.internal
 * 
 * Usage:
 * node cleanup-vessel-test-accounts.js --list-vessel-users
 * node cleanup-vessel-test-accounts.js --delete-vessel-users
 * node cleanup-vessel-test-accounts.js --delete-by-date 2025-10-09
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import readline from 'readline';

// Firebase Admin SDK configuration
// You need to download your service account key from Firebase Console
// Go to Project Settings > Service Accounts > Generate New Private Key
const serviceAccount = {
  // Replace with your actual service account credentials
  // You can either:
  // 1. Put the JSON content directly here
  // 2. Use process.env.GOOGLE_APPLICATION_CREDENTIALS to point to a file
  // 3. Use the path to your service account key file
  
  // Example structure (replace with your actual values):
  /*
  type: "service_account",
  project_id: "guardianwaves-68df1",
  private_key_id: "your-private-key-id",
  private_key: "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk-xxxxx@guardianwaves-68df1.iam.gserviceaccount.com",
  client_id: "your-client-id",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-xxxxx%40guardianwaves-68df1.iam.gserviceaccount.com"
  */
};

class VesselTestAccountCleaner {
  constructor() {
    try {
      // Initialize Firebase Admin SDK
      const app = initializeApp({
        credential: cert(serviceAccount)
      });
      
      this.auth = getAuth(app);
      this.db = getFirestore(app);
      console.log('✅ Firebase Admin SDK initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Firebase Admin SDK:', error.message);
      console.log('\n📋 Setup Instructions:');
      console.log('1. Go to Firebase Console > Project Settings > Service Accounts');
      console.log('2. Click "Generate New Private Key"');
      console.log('3. Download the JSON file');
      console.log('4. Replace the serviceAccount object in this script with the JSON content');
      console.log('\n🔧 Quick Setup:');
      console.log('1. Copy your service account JSON content');
      console.log('2. Replace the serviceAccount object above');
      console.log('3. Run the script again');
      process.exit(1);
    }
  }

  async listVesselTestUsers() {
    console.log('\n🔍 Searching for vessel test accounts...');
    console.log('=' .repeat(60));
    
    try {
      const listUsersResult = await this.auth.listUsers();
      const users = listUsersResult.users;
      
      // Filter for vessel test accounts
      const vesselUsers = users.filter(user => {
        const email = user.email || '';
        return email.toLowerCase().includes('@vessel.guardianwaves.internal');
      });
      
      if (vesselUsers.length === 0) {
        console.log('❌ No vessel test accounts found');
        return [];
      }
      
      console.log(`📧 Found ${vesselUsers.length} vessel test accounts:`);
      console.log('');
      
      vesselUsers.forEach((user, index) => {
        const createdDate = new Date(user.metadata.creationTime);
        const lastSignIn = user.metadata.lastSignInTime ? new Date(user.metadata.lastSignInTime) : null;
        
        console.log(`${index + 1}. ${user.email || 'No email'}`);
        console.log(`   UID: ${user.uid}`);
        console.log(`   Created: ${createdDate.toLocaleDateString()} ${createdDate.toLocaleTimeString()}`);
        console.log(`   Last Sign In: ${lastSignIn ? lastSignIn.toLocaleDateString() + ' ' + lastSignIn.toLocaleTimeString() : 'Never'}`);
        console.log(`   Providers: ${user.providerData.map(p => p.providerId).join(', ')}`);
        console.log('');
      });
      
      return vesselUsers;
    } catch (error) {
      console.error('❌ Error listing users:', error.message);
      return [];
    }
  }

  async listUsersByDate(targetDate) {
    console.log(`\n🔍 Searching for users created on: ${targetDate}`);
    console.log('=' .repeat(60));
    
    try {
      const listUsersResult = await this.auth.listUsers();
      const users = listUsersResult.users;
      
      const targetDateObj = new Date(targetDate);
      const startOfDay = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate());
      const endOfDay = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate() + 1);
      
      const usersOnDate = users.filter(user => {
        const createdDate = new Date(user.metadata.creationTime);
        return createdDate >= startOfDay && createdDate < endOfDay;
      });
      
      if (usersOnDate.length === 0) {
        console.log(`❌ No users found created on ${targetDate}`);
        return [];
      }
      
      console.log(`📧 Found ${usersOnDate.length} users created on ${targetDate}:`);
      console.log('');
      
      usersOnDate.forEach((user, index) => {
        const createdDate = new Date(user.metadata.creationTime);
        const lastSignIn = user.metadata.lastSignInTime ? new Date(user.metadata.lastSignInTime) : null;
        
        console.log(`${index + 1}. ${user.email || 'No email'}`);
        console.log(`   UID: ${user.uid}`);
        console.log(`   Created: ${createdDate.toLocaleDateString()} ${createdDate.toLocaleTimeString()}`);
        console.log(`   Last Sign In: ${lastSignIn ? lastSignIn.toLocaleDateString() + ' ' + lastSignIn.toLocaleTimeString() : 'Never'}`);
        console.log(`   Providers: ${user.providerData.map(p => p.providerId).join(', ')}`);
        console.log('');
      });
      
      return usersOnDate;
    } catch (error) {
      console.error('❌ Error listing users by date:', error.message);
      return [];
    }
  }

  async deleteUserByUid(uid, email) {
    try {
      console.log(`🗑️ Deleting user: ${email} (${uid})`);
      
      // Delete from Firebase Authentication
      await this.auth.deleteUser(uid);
      
      // Also delete from Firestore if exists
      try {
        const userDoc = await this.db.collection('users').doc(uid).get();
        if (userDoc.exists) {
          await this.db.collection('users').doc(uid).delete();
          console.log(`   ✅ Deleted from Firestore users collection`);
        }
        
        const clientDoc = await this.db.collection('client').doc(uid).get();
        if (clientDoc.exists) {
          await this.db.collection('client').doc(uid).delete();
          console.log(`   ✅ Deleted from Firestore client collection`);
        }
      } catch (firestoreError) {
        console.log(`   ⚠️ Warning: Could not delete from Firestore: ${firestoreError.message}`);
      }
      
      console.log(`   ✅ Successfully deleted user: ${email}`);
      return true;
    } catch (error) {
      console.error(`   ❌ Failed to delete user ${email}:`, error.message);
      return false;
    }
  }

  async deleteVesselTestUsers(confirm = false) {
    const users = await this.listVesselTestUsers();
    
    if (users.length === 0) {
      return;
    }
    
    if (!confirm) {
      console.log(`\n⚠️ WARNING: This will delete ${users.length} vessel test accounts`);
      console.log('This action cannot be undone!');
      console.log('\n📋 Accounts to be deleted:');
      users.forEach((user, index) => {
        console.log(`${index + 1}. ${user.email}`);
      });
      
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      
      const answer = await new Promise((resolve) => {
        rl.question('\nAre you sure you want to proceed? (yes/no): ', resolve);
      });
      
      rl.close();
      
      if (answer.toLowerCase() !== 'yes') {
        console.log('❌ Operation cancelled');
        return;
      }
    }
    
    console.log(`\n🗑️ Starting deletion of ${users.length} vessel test accounts...`);
    console.log('=' .repeat(60));
    
    let successCount = 0;
    let failCount = 0;
    
    for (const user of users) {
      const success = await this.deleteUserByUid(user.uid, user.email);
      if (success) {
        successCount++;
      } else {
        failCount++;
      }
      
      // Add a small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    console.log('\n📊 Deletion Summary:');
    console.log(`✅ Successfully deleted: ${successCount} vessel test accounts`);
    console.log(`❌ Failed to delete: ${failCount} vessel test accounts`);
    console.log(`📧 Total processed: ${users.length} accounts`);
  }

  async deleteUsersByDate(targetDate, confirm = false) {
    const users = await this.listUsersByDate(targetDate);
    
    if (users.length === 0) {
      return;
    }
    
    if (!confirm) {
      console.log(`\n⚠️ WARNING: This will delete ${users.length} users created on ${targetDate}`);
      console.log('This action cannot be undone!');
      console.log('\n📋 Accounts to be deleted:');
      users.forEach((user, index) => {
        console.log(`${index + 1}. ${user.email}`);
      });
      
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      
      const answer = await new Promise((resolve) => {
        rl.question('\nAre you sure you want to proceed? (yes/no): ', resolve);
      });
      
      rl.close();
      
      if (answer.toLowerCase() !== 'yes') {
        console.log('❌ Operation cancelled');
        return;
      }
    }
    
    console.log(`\n🗑️ Starting deletion of ${users.length} users created on ${targetDate}...`);
    console.log('=' .repeat(60));
    
    let successCount = 0;
    let failCount = 0;
    
    for (const user of users) {
      const success = await this.deleteUserByUid(user.uid, user.email);
      if (success) {
        successCount++;
      } else {
        failCount++;
      }
      
      // Add a small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    console.log('\n📊 Deletion Summary:');
    console.log(`✅ Successfully deleted: ${successCount} users`);
    console.log(`❌ Failed to delete: ${failCount} users`);
    console.log(`📧 Total processed: ${users.length} users`);
  }

  showHelp() {
    console.log(`
🚀 Vessel Test Accounts Cleanup Script
======================================

This script specifically targets the test vessel accounts created on October 9, 2025
that follow the pattern: *@vessel.guardianwaves.internal

Usage:
  node cleanup-vessel-test-accounts.js [options]

Options:
  --help                    Show this help message
  --list-vessel-users       List all vessel test accounts
  --delete-vessel-users     Delete all vessel test accounts
  --delete-by-date <date>   Delete users created on specific date (YYYY-MM-DD)
  --confirm                 Skip confirmation prompt (use with caution!)

Examples:
  node cleanup-vessel-test-accounts.js --list-vessel-users
  node cleanup-vessel-test-accounts.js --delete-vessel-users
  node cleanup-vessel-test-accounts.js --delete-by-date 2025-10-09

⚠️  IMPORTANT SETUP REQUIRED:
1. Download service account key from Firebase Console
2. Replace the serviceAccount object in this script
3. Make sure you have proper permissions

🔒 SECURITY NOTE:
- This script requires Firebase Admin SDK credentials
- Only run this on trusted environments
- Test with --list-vessel-users first before deleting

📋 Target Accounts:
- Pattern: *@vessel.guardianwaves.internal
- Created: October 9, 2025
- Purpose: Test accounts for vessel management system
`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help')) {
    const cleaner = new VesselTestAccountCleaner();
    cleaner.showHelp();
    return;
  }
  
  const cleaner = new VesselTestAccountCleaner();
  
  try {
    if (args.includes('--list-vessel-users')) {
      await cleaner.listVesselTestUsers();
    } else if (args.includes('--delete-vessel-users')) {
      const confirm = args.includes('--confirm');
      await cleaner.deleteVesselTestUsers(confirm);
    } else if (args.includes('--delete-by-date')) {
      const dateIndex = args.indexOf('--delete-by-date');
      const date = args[dateIndex + 1];
      if (!date) {
        console.error('❌ Please provide a date after --delete-by-date (format: YYYY-MM-DD)');
        return;
      }
      const confirm = args.includes('--confirm');
      await cleaner.deleteUsersByDate(date, confirm);
    } else {
      console.error('❌ Unknown command. Use --help for usage information.');
    }
  } catch (error) {
    console.error('❌ Script error:', error.message);
  }
}

// Run the script
main().catch(console.error);

