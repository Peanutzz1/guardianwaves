#!/usr/bin/env node

/**
 * Firebase Authentication User Deletion Script
 * 
 * This script deletes users from Firebase Authentication based on email domain
 * 
 * Usage:
 * node delete-gmail-users.js --help
 * node delete-gmail-users.js --list-gmail-users
 * node delete-gmail-users.js --delete-gmail-users
 * node delete-gmail-users.js --delete-by-domain @gmail.com
 * node delete-gmail-users.js --delete-by-email specific@email.com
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
  project_id: "your-project-id",
  private_key_id: "your-private-key-id",
  private_key: "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk-xxxxx@your-project-id.iam.gserviceaccount.com",
  client_id: "your-client-id",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-xxxxx%40your-project-id.iam.gserviceaccount.com"
  */
};

class FirebaseUserDeleter {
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
      process.exit(1);
    }
  }

  async listUsersByDomain(domain) {
    console.log(`\n🔍 Searching for users with domain: ${domain}`);
    console.log('=' .repeat(50));
    
    try {
      const listUsersResult = await this.auth.listUsers();
      const users = listUsersResult.users;
      
      const filteredUsers = users.filter(user => {
        const email = user.email || '';
        return email.toLowerCase().includes(domain.toLowerCase());
      });
      
      if (filteredUsers.length === 0) {
        console.log(`❌ No users found with domain: ${domain}`);
        return [];
      }
      
      console.log(`📧 Found ${filteredUsers.length} users with domain ${domain}:`);
      console.log('');
      
      filteredUsers.forEach((user, index) => {
        console.log(`${index + 1}. ${user.email || 'No email'}`);
        console.log(`   UID: ${user.uid}`);
        console.log(`   Created: ${user.metadata.creationTime}`);
        console.log(`   Last Sign In: ${user.metadata.lastSignInTime || 'Never'}`);
        console.log(`   Providers: ${user.providerData.map(p => p.providerId).join(', ')}`);
        console.log('');
      });
      
      return filteredUsers;
    } catch (error) {
      console.error('❌ Error listing users:', error.message);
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

  async deleteUsersByDomain(domain, confirm = false) {
    const users = await this.listUsersByDomain(domain);
    
    if (users.length === 0) {
      return;
    }
    
    if (!confirm) {
      console.log(`\n⚠️ WARNING: This will delete ${users.length} users with domain ${domain}`);
      console.log('This action cannot be undone!');
      
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      
      const answer = await new Promise((resolve) => {
        rl.question('Are you sure you want to proceed? (yes/no): ', resolve);
      });
      
      rl.close();
      
      if (answer.toLowerCase() !== 'yes') {
        console.log('❌ Operation cancelled');
        return;
      }
    }
    
    console.log(`\n🗑️ Starting deletion of ${users.length} users...`);
    console.log('=' .repeat(50));
    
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
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log('\n📊 Deletion Summary:');
    console.log(`✅ Successfully deleted: ${successCount} users`);
    console.log(`❌ Failed to delete: ${failCount} users`);
    console.log(`📧 Total processed: ${users.length} users`);
  }

  async deleteUserByEmail(email) {
    try {
      const user = await this.auth.getUserByEmail(email);
      return await this.deleteUserByUid(user.uid, email);
    } catch (error) {
      console.error(`❌ User not found: ${email}`, error.message);
      return false;
    }
  }

  showHelp() {
    console.log(`
🚀 Firebase Authentication User Deletion Script
===============================================

Usage:
  node delete-gmail-users.js [options]

Options:
  --help                    Show this help message
  --list-gmail-users        List all users with @gmail.com domain
  --delete-gmail-users      Delete all users with @gmail.com domain
  --delete-by-domain <domain>  Delete users by specific domain
  --delete-by-email <email>    Delete specific user by email
  --confirm                 Skip confirmation prompt (use with caution!)

Examples:
  node delete-gmail-users.js --list-gmail-users
  node delete-gmail-users.js --delete-gmail-users
  node delete-gmail-users.js --delete-by-domain @gmail.com
  node delete-gmail-users.js --delete-by-email user@gmail.com

⚠️  IMPORTANT SETUP REQUIRED:
1. Download service account key from Firebase Console
2. Replace the serviceAccount object in this script
3. Make sure you have proper permissions

🔒 SECURITY NOTE:
- This script requires Firebase Admin SDK credentials
- Only run this on trusted environments
- Test with --list-gmail-users first before deleting
`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help')) {
    const deleter = new FirebaseUserDeleter();
    deleter.showHelp();
    return;
  }
  
  const deleter = new FirebaseUserDeleter();
  
  try {
    if (args.includes('--list-gmail-users')) {
      await deleter.listUsersByDomain('@gmail.com');
    } else if (args.includes('--delete-gmail-users')) {
      const confirm = args.includes('--confirm');
      await deleter.deleteUsersByDomain('@gmail.com', confirm);
    } else if (args.includes('--delete-by-domain')) {
      const domainIndex = args.indexOf('--delete-by-domain');
      const domain = args[domainIndex + 1];
      if (!domain) {
        console.error('❌ Please provide a domain after --delete-by-domain');
        return;
      }
      const confirm = args.includes('--confirm');
      await deleter.deleteUsersByDomain(domain, confirm);
    } else if (args.includes('--delete-by-email')) {
      const emailIndex = args.indexOf('--delete-by-email');
      const email = args[emailIndex + 1];
      if (!email) {
        console.error('❌ Please provide an email after --delete-by-email');
        return;
      }
      await deleter.deleteUserByEmail(email);
    } else {
      console.error('❌ Unknown command. Use --help for usage information.');
    }
  } catch (error) {
    console.error('❌ Script error:', error.message);
  }
}

// Run the script
main().catch(console.error);
