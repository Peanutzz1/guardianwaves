// Firestore Users Restoration Script
// This script recreates essential admin accounts in Firestore
// Note: This only affects Firestore database, NOT Firebase Authentication

import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc } from 'firebase/firestore';

// Your Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyAbVNA09E5yHKOpdwUTax_0yv1SfJxvEO4",
  authDomain: "guardianwaves-68df1.firebaseapp.com",
  projectId: "guardianwaves-68df1",
  storageBucket: "guardianwaves-68df1.appspot.com",
  messagingSenderId: "268881505490",
  appId: "1:268881505490:web:67983a7869fae4c2af110b",
  measurementId: "G-H2W1ZSWCK2"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function restoreEssentialUsers() {
  console.log('🔄 Restoring essential Firestore users...');
  
  try {
    // Create initial admin account
    const initialAdminData = {
      email: 'admin@guardianwaves.com',
      password: 'Admin123!',
      username: 'System Administrator',
      role: 'admin',
      createdAt: new Date().toISOString(),
      isActive: true,
      isInitialAdmin: true
    };
    
    await setDoc(doc(db, 'users', 'initial_admin'), initialAdminData);
    console.log('✅ Restored initial admin account');
    
    // Create a test client account
    const testClientData = {
      username: 'Test Client',
      password: 'Test123!',
      email: 'test@example.com',
      role: 'client',
      idNumber: 'TEST001',
      accountStatus: 'active',
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      createdBy: 'system-restore'
    };
    
    await setDoc(doc(db, 'client', 'test_client'), testClientData);
    console.log('✅ Restored test client account');
    
    console.log('');
    console.log('✅ Firestore users restoration completed!');
    console.log('');
    console.log('📝 Restored accounts:');
    console.log('👤 Admin: admin@guardianwaves.com / Admin123!');
    console.log('👤 Client: test@example.com / Test123!');
    console.log('');
    console.log('⚠️  Important: This only restored Firestore users.');
    console.log('🔐 Firebase Authentication users are separate and unaffected.');
    
  } catch (error) {
    console.error('❌ Error restoring users:', error);
  }
}

async function explainUserTypes() {
  console.log('');
  console.log('📚 Understanding User Types:');
  console.log('============================');
  console.log('');
  console.log('🔐 Firebase Authentication Users:');
  console.log('   - Created by Google login, email/password auth');
  console.log('   - Managed in Firebase Console > Authentication > Users');
  console.log('   - These are the ones causing your registration issue');
  console.log('');
  console.log('🗄️  Firestore Database Users:');
  console.log('   - Created by your custom registration system');
  console.log('   - Stored in "users" and "client" collections');
  console.log('   - These were accidentally deleted (now restored)');
  console.log('');
  console.log('💡 To fix your registration issue:');
  console.log('   1. Go to Firebase Console > Authentication > Users');
  console.log('   2. Delete akylyka2003@gmail.com from Firebase Auth');
  console.log('   3. Then you can register with that email again');
}

async function main() {
  console.log('🚀 GuardianWaves Firestore Users Restoration');
  console.log('=============================================');
  
  await restoreEssentialUsers();
  await explainUserTypes();
}

// Run the restoration
main().catch(console.error);
