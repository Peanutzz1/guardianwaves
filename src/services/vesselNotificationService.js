/**
 * Vessel Status Change Notification Service
 * Handles creation and management of vessel status change notifications
 */

import { 
  collection, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  getDocs,
  limit,
  doc,
  updateDoc,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  createVesselStatusNotification, 
  createDocumentStatusNotification, 
  createBatchDocumentNotification 
} from '../utils/notificationUtils';

class VesselNotificationService {
  constructor() {
    this.collectionName = 'notifications';
  }

  /**
   * Create a vessel status change notification
   * @param {Object} vessel - The vessel object
   * @param {string} newStatus - The new status ('approved', 'declined', 'pending')
   * @param {string} reviewComments - Optional review comments
   * @param {string} reviewedBy - Who reviewed the vessel
   * @returns {Promise<Object>} Created notification
   */
  async createVesselStatusNotification(vessel, newStatus, reviewComments = '', reviewedBy = 'Admin') {
    try {
      console.log(`🔔 Creating vessel status notification for ${vessel.vesselName} - Status: ${newStatus}`);
      
      // Create notification using utility function
      const notification = createVesselStatusNotification(
        vessel, 
        newStatus, 
        reviewComments, 
        reviewedBy
      );

      // Add to Firestore
      const docRef = await addDoc(collection(db, this.collectionName), {
        ...notification,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      console.log(`✅ Vessel status notification created with ID: ${docRef.id}`);
      
      return {
        id: docRef.id,
        ...notification
      };
    } catch (error) {
      console.error('❌ Error creating vessel status notification:', error);
      throw error;
    }
  }

  /**
   * Get notifications for a specific user
   * @param {string} userId - User ID
   * @param {number} limitCount - Maximum number of notifications to fetch
   * @returns {Promise<Array>} Array of notifications
   */
  async getUserNotifications(userId, limitCount = 50) {
    try {
      // First try with orderBy (requires index)
      try {
        const notificationsQuery = query(
          collection(db, this.collectionName),
          where('userId', '==', userId),
          orderBy('timestamp', 'desc'),
          limit(limitCount)
        );

        const snapshot = await getDocs(notificationsQuery);
        const notifications = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        console.log(`📬 Retrieved ${notifications.length} notifications for user ${userId}`);
        return notifications;
      } catch (indexError) {
        console.warn('⚠️ Index not available, falling back to simple query:', indexError.message);
        
        // Fallback: Simple query without orderBy
        const simpleQuery = query(
          collection(db, this.collectionName),
          where('userId', '==', userId),
          limit(limitCount)
        );

        const snapshot = await getDocs(simpleQuery);
        const notifications = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        // Sort manually by timestamp
        notifications.sort((a, b) => {
          const timestampA = new Date(a.timestamp || a.createdAt?.toDate?.() || 0);
          const timestampB = new Date(b.timestamp || b.createdAt?.toDate?.() || 0);
          return timestampB - timestampA; // Newest first
        });

        console.log(`📬 Retrieved ${notifications.length} notifications for user ${userId} (fallback method)`);
        return notifications;
      }
    } catch (error) {
      console.error('❌ Error fetching user notifications:', error);
      throw error;
    }
  }

  /**
   * Mark notification as read
   * @param {string} notificationId - Notification ID
   * @returns {Promise<void>}
   */
  async markAsRead(notificationId) {
    try {
      await updateDoc(doc(db, this.collectionName, notificationId), {
        isRead: true,
        readAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      console.log(`✅ Notification ${notificationId} marked as read`);
    } catch (error) {
      console.error('❌ Error marking notification as read:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read for a user
   * @param {string} userId - User ID
   * @returns {Promise<void>}
   */
  async markAllAsRead(userId) {
    try {
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('userId', '==', userId),
        where('isRead', '==', false)
      );

      const snapshot = await getDocs(notificationsQuery);
      const updatePromises = snapshot.docs.map(doc => 
        updateDoc(doc.ref, {
          isRead: true,
          readAt: Timestamp.now(),
          updatedAt: Timestamp.now()
        })
      );

      await Promise.all(updatePromises);
      console.log(`✅ Marked ${snapshot.docs.length} notifications as read for user ${userId}`);
    } catch (error) {
      console.error('❌ Error marking all notifications as read:', error);
      throw error;
    }
  }

  /**
   * Get unread notification count for a user
   * @param {string} userId - User ID
   * @returns {Promise<number>} Count of unread notifications
   */
  async getUnreadCount(userId) {
    try {
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('userId', '==', userId),
        where('isRead', '==', false)
      );

      const snapshot = await getDocs(notificationsQuery);
      return snapshot.size;
    } catch (error) {
      console.error('❌ Error getting unread count:', error);
      return 0;
    }
  }

  /**
   * Delete old notifications (cleanup)
   * @param {string} userId - User ID
   * @param {number} daysOld - Delete notifications older than this many days
   * @returns {Promise<number>} Number of notifications deleted
   */
  async deleteOldNotifications(userId, daysOld = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);
      
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('userId', '==', userId),
        where('timestamp', '<', cutoffDate.toISOString())
      );

      const snapshot = await getDocs(notificationsQuery);
      const deletePromises = snapshot.docs.map(doc => doc.ref.delete());
      
      await Promise.all(deletePromises);
      console.log(`🗑️ Deleted ${snapshot.docs.length} old notifications for user ${userId}`);
      
      return snapshot.docs.length;
    } catch (error) {
      console.error('❌ Error deleting old notifications:', error);
      return 0;
    }
  }

  /**
   * Delete notifications for a specific vessel
   * @param {string} vesselId - Vessel ID to delete notifications for
   * @returns {Promise<number>} Number of notifications deleted
   */
  async deleteVesselNotifications(vesselId) {
    try {
      console.log(`🗑️ Deleting notifications for vessel: ${vesselId}`);
      
      // Query notifications that reference this vessel
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('vesselId', '==', vesselId)
      );

      const snapshot = await getDocs(notificationsQuery);
      
      if (snapshot.empty) {
        console.log(`✅ No notifications found for vessel ${vesselId}`);
        return 0;
      }

      console.log(`📋 Found ${snapshot.docs.length} notifications for vessel ${vesselId}`);
      
      // Delete all notifications for this vessel
      const deletePromises = snapshot.docs.map(doc => {
        console.log(`🗑️ Deleting notification: ${doc.data().title || 'Unknown'} (${doc.id})`);
        return doc.ref.delete();
      });
      
      await Promise.all(deletePromises);
      console.log(`✅ Successfully deleted ${snapshot.docs.length} notifications for vessel ${vesselId}`);
      
      return snapshot.docs.length;
    } catch (error) {
      console.error(`❌ Error deleting notifications for vessel ${vesselId}:`, error);
      return 0;
    }
  }

  /**
   * Create a document status notification
   * @param {Object} document - The document object
   * @param {string} status - The new status ('approved', 'rejected', 'submitted')
   * @param {string} reviewComments - Optional review comments/rejection reasons
   * @param {string} reviewedBy - Who reviewed the document
   * @param {Object} vessel - Optional vessel object for context
   * @returns {Promise<Object>} Created notification
   */
  async createDocumentStatusNotification(document, status, reviewComments = '', reviewedBy = 'Admin', vessel = null) {
    try {
      console.log(`🔔 Creating document status notification for ${document.name || document.documentType} - Status: ${status}`);
      
      // Create notification using utility function
      const notification = createDocumentStatusNotification(
        document, 
        status, 
        reviewComments, 
        reviewedBy,
        vessel
      );

      // Add to Firestore
      const docRef = await addDoc(collection(db, this.collectionName), {
        ...notification,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      console.log(`✅ Document status notification created with ID: ${docRef.id}`);
      
      return {
        id: docRef.id,
        ...notification
      };
    } catch (error) {
      console.error('❌ Error creating document status notification:', error);
      throw error;
    }
  }

  /**
   * Create a batch document notification
   * @param {Array} documents - Array of document objects
   * @param {string} status - The new status ('approved', 'rejected')
   * @param {string} reviewComments - Optional review comments
   * @param {string} reviewedBy - Who reviewed the documents
   * @param {Object} vessel - Optional vessel object for context
   * @returns {Promise<Object>} Created notification
   */
  async createBatchDocumentNotification(documents, status, reviewComments = '', reviewedBy = 'Admin', vessel = null) {
    try {
      console.log(`🔔 Creating batch document notification for ${documents.length} documents - Status: ${status}`);
      
      // Create notification using utility function
      const notification = createBatchDocumentNotification(
        documents, 
        status, 
        reviewComments, 
        reviewedBy,
        vessel
      );

      // Add to Firestore
      const docRef = await addDoc(collection(db, this.collectionName), {
        ...notification,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      console.log(`✅ Batch document notification created with ID: ${docRef.id}`);
      
      return {
        id: docRef.id,
        ...notification
      };
    } catch (error) {
      console.error('❌ Error creating batch document notification:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const vesselNotificationService = new VesselNotificationService();
export default vesselNotificationService;
