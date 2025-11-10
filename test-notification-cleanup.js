/**
 * Test script for notification cleanup functionality
 * This script tests the new notification cleanup features
 */

import { db } from './src/firebase.js';
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  addDoc, 
  deleteDoc, 
  doc,
  Timestamp 
} from 'firebase/firestore';

class NotificationCleanupTester {
  constructor() {
    this.testUserId = 'test-user-' + Date.now();
    this.testVesselId = 'test-vessel-' + Date.now();
  }

  /**
   * Create test notifications for a vessel
   */
  async createTestNotifications() {
    console.log('🧪 Creating test notifications...');
    
    const testNotifications = [
      {
        userId: this.testUserId,
        vesselId: this.testVesselId,
        title: 'CARGO SHIP SAFETY CERTIFICATE for MV EASTERN CEBU will expire in 5 days',
        message: 'Certificate Expiring This Week',
        type: 'warning',
        certificateType: 'CARGO SHIP SAFETY CERTIFICATE',
        timestamp: new Date().toISOString(),
        isRead: false,
        createdAt: Timestamp.now()
      },
      {
        userId: this.testUserId,
        vesselId: this.testVesselId,
        title: 'CARGO SECURING MANUAL COMPLIANCE CERTIFICATE for MV EASTERN CEBU will expire in 9 days',
        message: 'Certificate Expiring Soon',
        type: 'info',
        certificateType: 'CARGO SECURING MANUAL COMPLIANCE CERTIFICATE',
        timestamp: new Date().toISOString(),
        isRead: false,
        createdAt: Timestamp.now()
      }
    ];

    const createdNotifications = [];
    for (const notification of testNotifications) {
      const docRef = await addDoc(collection(db, 'notifications'), notification);
      createdNotifications.push({ id: docRef.id, ...notification });
      console.log(`✅ Created test notification: ${notification.title}`);
    }

    return createdNotifications;
  }

  /**
   * Test the deleteVesselNotifications function
   */
  async testDeleteVesselNotifications() {
    console.log('🧪 Testing deleteVesselNotifications function...');
    
    // Import the service
    const { vesselNotificationService } = await import('./src/services/vesselNotificationService.js');
    
    // Create test notifications
    const testNotifications = await this.createTestNotifications();
    console.log(`📋 Created ${testNotifications.length} test notifications`);
    
    // Verify notifications exist
    const beforeQuery = query(
      collection(db, 'notifications'),
      where('vesselId', '==', this.testVesselId)
    );
    const beforeSnapshot = await getDocs(beforeQuery);
    console.log(`📊 Before cleanup: ${beforeSnapshot.docs.length} notifications found`);
    
    // Test the cleanup function
    const deletedCount = await vesselNotificationService.deleteVesselNotifications(this.testVesselId);
    console.log(`🗑️ Cleanup function returned: ${deletedCount} notifications deleted`);
    
    // Verify notifications are gone
    const afterQuery = query(
      collection(db, 'notifications'),
      where('vesselId', '==', this.testVesselId)
    );
    const afterSnapshot = await getDocs(afterQuery);
    console.log(`📊 After cleanup: ${afterSnapshot.docs.length} notifications found`);
    
    // Test results
    const success = afterSnapshot.docs.length === 0 && deletedCount === testNotifications.length;
    console.log(success ? '✅ Test PASSED' : '❌ Test FAILED');
    
    return success;
  }

  /**
   * Test the cleanupDeletedVesselNotifications function
   */
  async testCleanupDeletedVesselNotifications() {
    console.log('🧪 Testing cleanupDeletedVesselNotifications function...');
    
    // Import the service
    const { realtimeNotificationService } = await import('./src/services/realtimeNotificationService.js');
    
    // Create test notifications for a non-existent vessel
    const testNotifications = await this.createTestNotifications();
    console.log(`📋 Created ${testNotifications.length} test notifications for vessel ${this.testVesselId}`);
    
    // Verify notifications exist
    const beforeQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', this.testUserId)
    );
    const beforeSnapshot = await getDocs(beforeQuery);
    console.log(`📊 Before cleanup: ${beforeSnapshot.docs.length} notifications found for user`);
    
    // Test the cleanup function (this should find orphaned notifications since the vessel doesn't exist)
    await realtimeNotificationService.cleanupDeletedVesselNotifications(this.testUserId);
    
    // Verify orphaned notifications are gone
    const afterQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', this.testUserId)
    );
    const afterSnapshot = await getDocs(afterQuery);
    console.log(`📊 After cleanup: ${afterSnapshot.docs.length} notifications found for user`);
    
    // Test results
    const success = afterSnapshot.docs.length === 0;
    console.log(success ? '✅ Test PASSED' : '❌ Test FAILED');
    
    return success;
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('🚀 Starting notification cleanup tests...');
    console.log(`📝 Test User ID: ${this.testUserId}`);
    console.log(`📝 Test Vessel ID: ${this.testVesselId}`);
    
    try {
      const test1Result = await this.testDeleteVesselNotifications();
      const test2Result = await this.testCleanupDeletedVesselNotifications();
      
      console.log('\n📊 Test Results:');
      console.log(`Test 1 (deleteVesselNotifications): ${test1Result ? 'PASSED' : 'FAILED'}`);
      console.log(`Test 2 (cleanupDeletedVesselNotifications): ${test2Result ? 'PASSED' : 'FAILED'}`);
      
      const allPassed = test1Result && test2Result;
      console.log(`\n${allPassed ? '🎉 All tests PASSED!' : '❌ Some tests FAILED!'}`);
      
      return allPassed;
    } catch (error) {
      console.error('❌ Test execution failed:', error);
      return false;
    }
  }

  /**
   * Cleanup test data
   */
  async cleanup() {
    console.log('🧹 Cleaning up test data...');
    
    try {
      // Delete any remaining test notifications
      const query = query(
        collection(db, 'notifications'),
        where('userId', '==', this.testUserId)
      );
      const snapshot = await getDocs(query);
      
      const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      
      console.log(`✅ Cleaned up ${snapshot.docs.length} test notifications`);
    } catch (error) {
      console.error('❌ Error during cleanup:', error);
    }
  }
}

// Export for use
export { NotificationCleanupTester };

// If running directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const tester = new NotificationCleanupTester();
  
  tester.runAllTests()
    .then((success) => {
      console.log(`\n🏁 Test suite ${success ? 'completed successfully' : 'failed'}`);
      return tester.cleanup();
    })
    .then(() => {
      console.log('✅ All cleanup completed');
      process.exit(success ? 0 : 1);
    })
    .catch((error) => {
      console.error('❌ Test suite failed:', error);
      process.exit(1);
    });
}
