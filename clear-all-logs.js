/**
 * Script to clear all admin audit logs and system logs
 * 
 * This script will:
 * 1. Delete all documents from the 'system_logs' collection
 * 2. Delete all documents from the 'audit_logs' collection (if it exists)
 * 
 * Usage:
 *   node clear-all-logs.js
 * 
 * WARNING: This operation is irreversible!
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, deleteDoc, doc, writeBatch } from 'firebase/firestore';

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

/**
 * Delete all documents from a collection using batch writes
 * Firestore allows up to 500 operations per batch
 */
async function deleteCollection(collectionName) {
  console.log(`\n🗑️  Starting deletion of '${collectionName}' collection...`);
  
  try {
    const collectionRef = collection(db, collectionName);
    let totalDeleted = 0;
    let batchCount = 0;
    
    // Keep fetching and deleting in batches until no more documents
    while (true) {
      // Fetch documents (limit to 500 per batch for efficient deletion)
      const snapshot = await getDocs(collectionRef);
      
      if (snapshot.empty) {
        console.log(`✅ No more documents in '${collectionName}' collection`);
        break;
      }
      
      console.log(`📊 Found ${snapshot.size} documents in batch ${batchCount + 1}`);
      
      // Create a batch for deletion
      const batch = writeBatch(db);
      let batchSize = 0;
      
      snapshot.docs.forEach((docSnapshot) => {
        batch.delete(doc(db, collectionName, docSnapshot.id));
        batchSize++;
      });
      
      // Commit the batch
      await batch.commit();
      totalDeleted += batchSize;
      batchCount++;
      
      console.log(`✅ Deleted ${batchSize} documents (Total: ${totalDeleted})`);
      
      // If we got less than 500 documents, we're done
      if (snapshot.size < 500) {
        break;
      }
    }
    
    console.log(`\n✅ Successfully deleted ${totalDeleted} documents from '${collectionName}' collection`);
    return { success: true, deleted: totalDeleted };
    
  } catch (error) {
    if (error.code === 'not-found' || error.message?.includes('not found')) {
      console.log(`ℹ️  Collection '${collectionName}' does not exist or is empty`);
      return { success: true, deleted: 0, message: 'Collection does not exist' };
    }
    
    console.error(`❌ Error deleting '${collectionName}' collection:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Main function to clear all logs
 */
async function clearAllLogs() {
  console.log('🚀 Starting log cleanup process...');
  console.log('⚠️  WARNING: This will permanently delete all admin audit logs and system logs!');
  console.log('');
  
  const results = {
    system_logs: null,
    audit_logs: null
  };
  
  // Delete from system_logs collection
  results.system_logs = await deleteCollection('system_logs');
  
  // Delete from audit_logs collection (if it exists)
  results.audit_logs = await deleteCollection('audit_logs');
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 CLEANUP SUMMARY');
  console.log('='.repeat(60));
  console.log(`system_logs: ${results.system_logs.success ? '✅' : '❌'} ${results.system_logs.deleted || 0} documents deleted`);
  console.log(`audit_logs: ${results.audit_logs.success ? '✅' : '❌'} ${results.audit_logs.deleted || 0} documents deleted`);
  
  const totalDeleted = (results.system_logs.deleted || 0) + (results.audit_logs.deleted || 0);
  console.log(`\n🎉 Total documents deleted: ${totalDeleted}`);
  console.log('='.repeat(60));
  
  if (results.system_logs.success && results.audit_logs.success) {
    console.log('\n✅ All logs have been successfully cleared!');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some errors occurred during cleanup. Please review the output above.');
    process.exit(1);
  }
}

// Run the script
clearAllLogs().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});

