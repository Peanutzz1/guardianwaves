/**
 * Document Review Service
 * Handles admin review (approval/rejection) of documents with automatic notifications
 */

import { doc, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { vesselNotificationService } from './vesselNotificationService';
import loggingService from './loggingService';

class DocumentReviewService {
  /**
   * Approve a document
   * @param {Object} document - The document object
   * @param {Object} vessel - The vessel object the document belongs to
   * @param {Object} admin - Admin user object (with uid, displayName, email)
   * @param {string} comments - Optional approval comments
   * @returns {Promise<Object>} Result object
   */
  async approveDocument(document, vessel, admin, comments = '') {
    try {
      console.log(`📄 Approving document: ${document.name || document.documentType}`);
      
      const currentTimestamp = new Date().toISOString();
      
      // Update document status in the vessel's documents/certificates
      // Note: The actual structure depends on how documents are stored
      // This is a generic approach - adjust based on your specific data structure
      
      const updateData = {
        status: 'approved',
        reviewedAt: currentTimestamp,
        reviewedBy: admin.uid,
        reviewerName: admin.displayName || admin.email,
        reviewComments: comments,
        lastUpdated: currentTimestamp
      };

      // If document is stored as a subcollection, update it there
      if (document.firestorePath) {
        await updateDoc(doc(db, document.firestorePath), updateData);
      }
      // If document is part of vessel document, update the vessel document
      else if (vessel && vessel.id) {
        // This assumes documents are stored in an array within the vessel document
        // You may need to adjust this based on your actual data structure
        console.log('⚠️ Document approval: Update vessel document with approved status');
        // Additional update logic here based on your data structure
      }

      // Create notification for the user
      try {
        await vesselNotificationService.createDocumentStatusNotification(
          {
            ...document,
            userId: vessel.userId || document.userId
          },
          'approved',
          comments,
          admin.displayName || admin.email || 'Admin',
          vessel
        );
        console.log('✅ Document approval notification sent');
      } catch (notificationError) {
        console.error('❌ Error creating document approval notification:', notificationError);
        // Don't fail the entire operation if notification fails
      }

      // Log admin action
      try {
        await loggingService.logAdminEvent(
          'DOCUMENT_APPROVED',
          admin.uid,
          admin.email,
          'Admin',
          `Approved document: ${document.name || document.documentType} for vessel ${vessel?.vesselName || 'Unknown'}`,
          {
            documentId: document.id,
            documentType: document.documentType || document.certificateType,
            vesselId: vessel?.id,
            vesselName: vessel?.vesselName,
            userId: vessel?.userId || document.userId,
            reviewComments: comments
          }
        );
      } catch (logError) {
        console.error('❌ Error logging document approval:', logError);
      }

      return {
        success: true,
        message: 'Document approved successfully',
        document: {
          ...document,
          ...updateData
        }
      };
    } catch (error) {
      console.error('❌ Error approving document:', error);
      return {
        success: false,
        message: error.message || 'Failed to approve document',
        error
      };
    }
  }

  /**
   * Reject a document
   * @param {Object} document - The document object
   * @param {Object} vessel - The vessel object the document belongs to
   * @param {Object} admin - Admin user object (with uid, displayName, email)
   * @param {string} reason - Rejection reason (required)
   * @returns {Promise<Object>} Result object
   */
  async rejectDocument(document, vessel, admin, reason) {
    try {
      if (!reason || reason.trim() === '') {
        throw new Error('Rejection reason is required');
      }

      console.log(`❌ Rejecting document: ${document.name || document.documentType}`);
      
      const currentTimestamp = new Date().toISOString();
      
      const updateData = {
        status: 'rejected',
        reviewedAt: currentTimestamp,
        reviewedBy: admin.uid,
        reviewerName: admin.displayName || admin.email,
        reviewComments: reason,
        rejectionReason: reason,
        lastUpdated: currentTimestamp
      };

      // If document is stored as a subcollection, update it there
      if (document.firestorePath) {
        await updateDoc(doc(db, document.firestorePath), updateData);
      }
      // If document is part of vessel document, update the vessel document
      else if (vessel && vessel.id) {
        console.log('⚠️ Document rejection: Update vessel document with rejected status');
        // Additional update logic here based on your data structure
      }

      // Create notification for the user
      try {
        await vesselNotificationService.createDocumentStatusNotification(
          {
            ...document,
            userId: vessel.userId || document.userId
          },
          'rejected',
          reason,
          admin.displayName || admin.email || 'Admin',
          vessel
        );
        console.log('✅ Document rejection notification sent');
      } catch (notificationError) {
        console.error('❌ Error creating document rejection notification:', notificationError);
        // Don't fail the entire operation if notification fails
      }

      // Log admin action
      try {
        await loggingService.logAdminEvent(
          'DOCUMENT_REJECTED',
          admin.uid,
          admin.email,
          'Admin',
          `Rejected document: ${document.name || document.documentType} for vessel ${vessel?.vesselName || 'Unknown'}`,
          {
            documentId: document.id,
            documentType: document.documentType || document.certificateType,
            vesselId: vessel?.id,
            vesselName: vessel?.vesselName,
            userId: vessel?.userId || document.userId,
            rejectionReason: reason
          }
        );
      } catch (logError) {
        console.error('❌ Error logging document rejection:', logError);
      }

      return {
        success: true,
        message: 'Document rejected successfully',
        document: {
          ...document,
          ...updateData
        }
      };
    } catch (error) {
      console.error('❌ Error rejecting document:', error);
      return {
        success: false,
        message: error.message || 'Failed to reject document',
        error
      };
    }
  }

  /**
   * Approve multiple documents at once
   * @param {Array} documents - Array of document objects
   * @param {Object} vessel - The vessel object the documents belong to
   * @param {Object} admin - Admin user object
   * @param {string} comments - Optional batch approval comments
   * @returns {Promise<Object>} Result object
   */
  async approveDocumentsBatch(documents, vessel, admin, comments = '') {
    try {
      console.log(`📄 Batch approving ${documents.length} documents`);
      
      const results = await Promise.allSettled(
        documents.map(doc => this.approveDocument(doc, vessel, admin, comments))
      );

      const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failed = results.length - successful;

      // Create a single batch notification instead of individual ones
      if (successful > 0) {
        try {
          const approvedDocs = documents.slice(0, successful).map(doc => ({
            ...doc,
            userId: vessel.userId || doc.userId
          }));
          
          await vesselNotificationService.createBatchDocumentNotification(
            approvedDocs,
            'approved',
            comments,
            admin.displayName || admin.email || 'Admin',
            vessel
          );
          console.log('✅ Batch document approval notification sent');
        } catch (notificationError) {
          console.error('❌ Error creating batch approval notification:', notificationError);
        }
      }

      return {
        success: failed === 0,
        message: `Approved ${successful} of ${documents.length} documents${failed > 0 ? `, ${failed} failed` : ''}`,
        successful,
        failed,
        results
      };
    } catch (error) {
      console.error('❌ Error in batch document approval:', error);
      return {
        success: false,
        message: error.message || 'Failed to approve documents',
        error
      };
    }
  }

  /**
   * Reject multiple documents at once
   * @param {Array} documents - Array of document objects
   * @param {Object} vessel - The vessel object the documents belong to
   * @param {Object} admin - Admin user object
   * @param {string} reason - Batch rejection reason (required)
   * @returns {Promise<Object>} Result object
   */
  async rejectDocumentsBatch(documents, vessel, admin, reason) {
    try {
      if (!reason || reason.trim() === '') {
        throw new Error('Rejection reason is required');
      }

      console.log(`❌ Batch rejecting ${documents.length} documents`);
      
      const results = await Promise.allSettled(
        documents.map(doc => this.rejectDocument(doc, vessel, admin, reason))
      );

      const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failed = results.length - successful;

      // Create a single batch notification instead of individual ones
      if (successful > 0) {
        try {
          const rejectedDocs = documents.slice(0, successful).map(doc => ({
            ...doc,
            userId: vessel.userId || doc.userId
          }));
          
          await vesselNotificationService.createBatchDocumentNotification(
            rejectedDocs,
            'rejected',
            reason,
            admin.displayName || admin.email || 'Admin',
            vessel
          );
          console.log('✅ Batch document rejection notification sent');
        } catch (notificationError) {
          console.error('❌ Error creating batch rejection notification:', notificationError);
        }
      }

      return {
        success: failed === 0,
        message: `Rejected ${successful} of ${documents.length} documents${failed > 0 ? `, ${failed} failed` : ''}`,
        successful,
        failed,
        results
      };
    } catch (error) {
      console.error('❌ Error in batch document rejection:', error);
      return {
        success: false,
        message: error.message || 'Failed to reject documents',
        error
      };
    }
  }

  /**
   * Send notification when user submits a document
   * @param {Object} document - The document object
   * @param {Object} vessel - The vessel object (optional)
   * @returns {Promise<Object>} Result object
   */
  async notifyDocumentSubmitted(document, vessel = null) {
    try {
      console.log(`📤 Notifying document submission: ${document.name || document.documentType}`);
      
      await vesselNotificationService.createDocumentStatusNotification(
        document,
        'submitted',
        '',
        'System',
        vessel
      );

      console.log('✅ Document submission notification sent');
      
      return {
        success: true,
        message: 'Document submission notification sent'
      };
    } catch (error) {
      console.error('❌ Error sending document submission notification:', error);
      return {
        success: false,
        message: error.message || 'Failed to send notification',
        error
      };
    }
  }
}

// Export singleton instance
export const documentReviewService = new DocumentReviewService();
export default documentReviewService;

