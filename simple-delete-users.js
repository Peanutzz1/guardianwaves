#!/usr/bin/env node

/**
 * Simple Firebase Authentication User Deletion Script
 * 
 * This is a simpler version that uses Firebase Client SDK
 * for cases where Admin SDK setup is not available
 * 
 * Usage:
 * node simple-delete-users.js
 */

import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, deleteUser } from 'firebase/auth';
import readline from 'readline';

// Firebase configuration - replace with your actual config
const firebaseConfig = {
  apiKey: "your-api-key",
  authDomain: "your-auth-domain", 
  projectId: "your-project-id",
  storageBucket: "your-storage-bucket",
  messagingSenderId: "your-messaging-sender-id",
  appId: "your-app-id"
};

class SimpleUserDeleter {
  constructor() {
    this.app = initializeApp(firebaseConfig);
    this.auth = getAuth(this.app);
  }

  async loginAsAdmin() {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    console.log('🔐 Admin Login Required');
    console.log('You need to login with an admin account to delete users');
    console.log('');

    const email = await new Promise((resolve) => {
      rl.question('Enter admin email: ', resolve);
    });

    const password = await new Promise((resolve) => {
      rl.question('Enter admin password: ', resolve);
    });

    rl.close();

    try {
      const userCredential = await signInWithEmailAndPassword(this.auth, email, password);
      console.log('✅ Successfully logged in as admin');
      return userCredential.user;
    } catch (error) {
      console.error('❌ Login failed:', error.message);
      return null;
    }
  }

  async deleteUserByEmail(targetEmail) {
    try {
      console.log(`🗑️ Attempting to delete user: ${targetEmail}`);
      
      // Note: This method has limitations - you can only delete users
      // that are currently signed in, or users that you have admin access to
      // For bulk deletion, you really need Firebase Admin SDK
      
      console.log('⚠️ Note: This method has limitations.');
      console.log('For bulk deletion of Gmail users, use the Firebase Console or Admin SDK script.');
      console.log('');
      console.log('Manual deletion steps:');
      console.log('1. Go to Firebase Console > Authentication > Users');
      console.log('2. Search for Gmail users using the search bar');
      console.log('3. Click on each user and delete them individually');
      console.log('4. Or use the Admin SDK script (delete-gmail-users.js)');
      
      return false;
    } catch (error) {
      console.error('❌ Error:', error.message);
      return false;
    }
  }

  showInstructions() {
    console.log(`
🚀 Simple User Deletion Instructions
===================================

Since bulk user deletion requires Firebase Admin SDK, here are your options:

📋 OPTION 1: Firebase Console (Manual)
=====================================
1. Go to Firebase Console > Authentication > Users
2. Use the search bar to filter by email domain
3. Search for "@gmail.com" to find Gmail users
4. Click on each user and delete them individually
5. This is the safest method for small numbers of users

📋 OPTION 2: Firebase Admin SDK Script (Recommended)
==================================================
1. Use the delete-gmail-users.js script I created
2. Download service account key from Firebase Console
3. Replace the serviceAccount object in the script
4. Run: node delete-gmail-users.js --list-gmail-users
5. Run: node delete-gmail-users.js --delete-gmail-users

📋 OPTION 3: Firebase CLI
========================
1. Install Firebase CLI: npm install -g firebase-tools
2. Login: firebase login
3. List users: firebase auth:export users.json
4. Delete users: firebase auth:delete [uid]

⚠️  IMPORTANT NOTES:
- Always backup your data before bulk deletion
- Test with a single user first
- Gmail users might be using Google Sign-In provider
- Check both Authentication and Firestore for user data

🔍 To find Gmail users in your console:
- Use search bar: "@gmail.com"
- Look for users with Google provider
- Check creation dates to identify test accounts
`);
  }
}

async function main() {
  const deleter = new SimpleUserDeleter();
  
  console.log('🚀 GuardianWaves User Deletion Helper');
  console.log('=====================================');
  
  deleter.showInstructions();
  
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const answer = await new Promise((resolve) => {
    rl.question('\nDo you want to try the simple deletion method? (yes/no): ', resolve);
  });

  rl.close();

  if (answer.toLowerCase() === 'yes') {
    const adminUser = await deleter.loginAsAdmin();
    if (adminUser) {
      const targetEmail = await new Promise((resolve) => {
        const rl2 = readline.createInterface({
          input: process.stdin,
          output: process.stdout
        });
        rl2.question('Enter the email of user to delete: ', (email) => {
          rl2.close();
          resolve(email);
        });
      });
      
      await deleter.deleteUserByEmail(targetEmail);
    }
  } else {
    console.log('✅ Use the instructions above to delete Gmail users manually or with Admin SDK');
  }
}

main().catch(console.error);
