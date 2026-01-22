import { db } from '../config/firebase';
import { 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  updateDoc, 
  query, 
  where, 
  orderBy,
  limit,
  getDoc,
  writeBatch,
  setDoc
} from 'firebase/firestore';
import loggingService from './loggingService';

/**
 * Vessel Access Request Service
 * Handles crew member requests to access existing vessels
 */
class VesselAccessRequestService {
  /**
   * Create a new vessel access request
   * @param {Object} requestData - The request data
   * @returns {Promise<{success: boolean, requestId: string|null, error: string|null}>}
   */
  async createAccessRequest(requestData) {
    try {
      console.log('🔍 Creating vessel access request:', requestData);
      
      // Validate required fields
      if (!requestData.vesselName || !requestData.requesterId || !requestData.requesterEmail) {
        return {
          success: false,
          requestId: null,
          error: 'Missing required fields: vesselName, requesterId, requesterEmail'
        };
      }

      // Check if user already has a pending request for this vessel
      const existingRequest = await this.getUserPendingRequest(requestData.requesterId, requestData.vesselName);
      if (existingRequest) {
        return {
          success: false,
          requestId: null,
          error: 'You already have a pending request for this vessel'
        };
      }

      // Create the request document
      const requestDoc = {
        vesselId: requestData.vesselId || null,
        vesselName: requestData.vesselName.trim(),
        requesterId: requestData.requesterId,
        requesterEmail: requestData.requesterEmail,
        requesterName: requestData.requesterName || '',
        position: requestData.position || '',
        requestType: requestData.requestType || 'crew_access',
        status: 'pending',
        requestedAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null,
        reviewComments: null,
        additionalInfo: requestData.additionalInfo || '',
        accessLevel: requestData.accessLevel || 'crew',
        validUntil: requestData.validUntil || null,
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      };

      const docRef = await addDoc(collection(db, 'vesselAccessRequests'), requestDoc);
      
      // Create notifications for all admin users
      const usersQuery = query(collection(db, 'users'), where('role', '==', 'admin'));
      const usersSnapshot = await getDocs(usersQuery);
      
      if (usersSnapshot.size > 0) {
        const batch = writeBatch(db);
        
        usersSnapshot.forEach((userDoc) => {
          const adminUser = userDoc.data();
          const adminUserId = adminUser.uid || userDoc.id;
          
          if (adminUserId) {
            const notificationRef = doc(collection(db, 'notifications'));
            batch.set(notificationRef, {
              userId: adminUserId,
              type: 'vessel_access_request',
              title: 'New Vessel Access Request',
              message: `${requestData.requesterName || requestData.requesterEmail || 'A user'} has requested access to vessel "${requestData.vesselName}"`,
              vesselId: requestData.vesselId,
              vesselName: requestData.vesselName,
              requestId: docRef.id,
              requesterName: requestData.requesterName,
              requesterId: requestData.requesterId,
              position: requestData.position,
              timestamp: new Date().toISOString(),
              isRead: false,
              priority: 'normal',
              redirectUrl: `/admin/vessel-access?requestId=${docRef.id}`,
              isSystemNotification: true, // Add this flag to prevent cleanup
              notificationType: 'access_request' // Add this to identify notification type
            });
          }
        });
        
        await batch.commit();
        console.log('✅ Admin notifications created for vessel access request');
      }
      
      console.log('✅ Vessel access request created successfully:', docRef.id);
      
      return {
        success: true,
        requestId: docRef.id,
        error: null
      };

    } catch (error) {
      console.error('❌ Error creating vessel access request:', error);
      return {
        success: false,
        requestId: null,
        error: 'Failed to create access request. Please try again.'
      };
    }
  }

  /**
   * Get all pending access requests
   * @returns {Promise<Array>} Array of pending requests
   */
  async getPendingRequests() {
    try {
      const q = query(
        collection(db, 'vesselAccessRequests'),
        where('status', '==', 'pending'),
        orderBy('requestedAt', 'desc')
      );
      
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      console.error('❌ Error fetching pending requests:', error);
      return [];
    }
  }

  /**
   * Get all access requests (for admin dashboard)
   * @returns {Promise<Array>} Array of all requests
   */
  async getAllRequests() {
    // First try with orderBy (requires index)
    try {
      const q = query(
        collection(db, 'vesselAccessRequests'),
        orderBy('requestedAt', 'desc')
      );
      
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (orderByError) {
      // If orderBy fails (index missing or permission issue), fall back to fetching all and sorting in memory
      console.warn('⚠️ OrderBy query failed, falling back to client-side sorting:', orderByError.message);
      
      try {
        // Try simple query without orderBy
        const q = query(collection(db, 'vesselAccessRequests'));
        const snapshot = await getDocs(q);
        const requests = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Sort by requestedAt in descending order (newest first)
        return requests.sort((a, b) => {
          const dateA = new Date(a.requestedAt || a.createdAt || 0);
          const dateB = new Date(b.requestedAt || b.createdAt || 0);
          return dateB - dateA;
        });
      } catch (fallbackError) {
        console.error('❌ Fallback query also failed:', fallbackError);
        console.error('❌ Error details:', {
          code: fallbackError.code,
          message: fallbackError.message,
          stack: fallbackError.stack
        });
        // Return empty array to prevent UI crashes
        return [];
      }
    }
  }

  /**
   * Get requests by user ID
   * @param {string} userId - The user ID
   * @returns {Promise<Array>} Array of user's requests
   */
  async getUserRequests(userId) {
    try {
      // First try with the optimized query (requires index)
      try {
        const q = query(
          collection(db, 'vesselAccessRequests'),
          where('requesterId', '==', userId),
          orderBy('requestedAt', 'desc')
        );
        
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
      } catch (indexError) {
        console.warn('⚠️ Index not found, falling back to client-side sorting:', indexError.message);
        
        // Fallback: fetch all user requests and sort in memory
        const q = query(
          collection(db, 'vesselAccessRequests'),
          where('requesterId', '==', userId)
        );
        
        const snapshot = await getDocs(q);
        const requests = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Sort by requestedAt in descending order (newest first)
        return requests.sort((a, b) => {
          const dateA = new Date(a.requestedAt);
          const dateB = new Date(b.requestedAt);
          return dateB - dateA;
        });
      }
    } catch (error) {
      console.error('❌ Error fetching user requests:', error);
      return [];
    }
  }

  /**
   * Get user's pending request for a specific vessel
   * @param {string} userId - The user ID
   * @param {string} vesselName - The vessel name
   * @returns {Promise<Object|null>} The pending request or null
   */
  async getUserPendingRequest(userId, vesselName) {
    try {
      const q = query(
        collection(db, 'vesselAccessRequests'),
        where('requesterId', '==', userId),
        where('vesselName', '==', vesselName.trim()),
        where('status', '==', 'pending')
      );
      
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        return null;
      }
      
      return {
        id: snapshot.docs[0].id,
        ...snapshot.docs[0].data()
      };
    } catch (error) {
      console.error('❌ Error fetching user pending request:', error);
      return null;
    }
  }

  /**
   * Approve an access request
   * @param {string} requestId - The request ID
   * @param {Object} adminUser - The admin user object
   * @param {string} comments - Optional approval comments
   * @returns {Promise<{success: boolean, error: string|null}>}
   */
  async approveRequest(requestId, adminUser, comments = '') {
    try {
      console.log('🔍 Approving access request:', requestId);
      
      const requestRef = doc(db, 'vesselAccessRequests', requestId);
      const requestDoc = await getDoc(requestRef);
      
      if (!requestDoc.exists()) {
        return {
          success: false,
          error: 'Request not found'
        };
      }
      
      const requestData = requestDoc.data();
      
      // Update request status
      await updateDoc(requestRef, {
        status: 'approved',
        reviewedBy: adminUser.uid,
        reviewedAt: new Date().toISOString(),
        reviewComments: comments,
        lastUpdated: new Date().toISOString()
      });
      
      // Create notification for the client
      try {
        const notificationRef = doc(collection(db, 'notifications'));
        await setDoc(notificationRef, {
          userId: requestData.requesterId,
          type: 'vessel_access_approved',
          title: 'Vessel Access Request Approved',
          message: `Your request to access vessel "${requestData.vesselName}" has been approved. You can now access the vessel information.`,
          vesselId: requestData.vesselId,
          vesselName: requestData.vesselName,
          requestId: requestId,
          timestamp: new Date().toISOString(),
          isRead: false,
          priority: 'high',
          redirectUrl: `/vessels/${requestData.vesselId}`,
          reviewComments: comments,
          isSystemNotification: true, // Add this flag to prevent cleanup
          notificationType: 'access_request' // Add this to identify notification type
        });
        console.log('✅ Client notification created for approved request');
      } catch (error) {
        console.error('❌ Error creating client notification:', error);
        // Continue with the approval process even if notification fails
      }
      
      // Grant access to user
      await this.grantVesselAccess(requestData, adminUser);
      
      console.log('✅ Access request approved successfully');
      
      return {
        success: true,
        error: null
      };
      
    } catch (error) {
      console.error('❌ Error approving access request:', error);
      return {
        success: false,
        error: 'Failed to approve request. Please try again.'
      };
    }
  }

  /**
   * Reject an access request
   * @param {string} requestId - The request ID
   * @param {Object} adminUser - The admin user object
   * @param {string} comments - Rejection reason
   * @returns {Promise<{success: boolean, error: string|null}>}
   */
  async rejectRequest(requestId, adminUser, comments = '') {
    try {
      console.log('🔍 Rejecting access request:', requestId);
      
      const requestRef = doc(db, 'vesselAccessRequests', requestId);
      const requestDoc = await getDoc(requestRef);
      
      if (!requestDoc.exists()) {
        return {
          success: false,
          error: 'Request not found'
        };
      }
      
      const requestData = requestDoc.data();
      
      await updateDoc(requestRef, {
        status: 'rejected',
        reviewedBy: adminUser.uid,
        reviewedAt: new Date().toISOString(),
        reviewComments: comments,
        lastUpdated: new Date().toISOString()
      });

      // Create notification for the client
      try {
        const notificationRef = doc(collection(db, 'notifications'));
        await setDoc(notificationRef, {
          userId: requestData.requesterId,
          type: 'vessel_access_rejected',
          title: 'Vessel Access Request Rejected',
          message: `Your request to access vessel "${requestData.vesselName}" has been rejected. Please check the review comments for more information.`,
          vesselId: requestData.vesselId,
          vesselName: requestData.vesselName,
          requestId: requestId,
          timestamp: new Date().toISOString(),
          isRead: false,
          priority: 'high',
          redirectUrl: `/vessel-access/requests`,
          reviewComments: comments,
          isSystemNotification: true, // Add this flag to prevent cleanup
          notificationType: 'access_request' // Add this to identify notification type
        });
        console.log('✅ Client notification created for rejected request');
      } catch (error) {
        console.error('❌ Error creating client notification:', error);
        // Continue with the rejection process even if notification fails
      }
      
      console.log('✅ Access request rejected successfully');
      
      return {
        success: true,
        error: null
      };
      
    } catch (error) {
      console.error('❌ Error rejecting access request:', error);
      return {
        success: false,
        error: 'Failed to reject request. Please try again.'
      };
    }
  }

  /**
   * Grant vessel access to user
   * @param {Object} requestData - The request data
   * @param {Object} adminUser - The admin user object
   * @returns {Promise<void>}
   */
  async grantVesselAccess(requestData, adminUser) {
    try {
      console.log('🔍 Granting vessel access to user:', requestData.requesterId);
      console.log('🔍 Request data:', requestData);
      
      let userRef = null;
      let userDoc = null;
      let userData = null;
      let userCollection = 'client';
      
      // First try to find user in 'client' collection by ID
      try {
        userRef = doc(db, 'client', requestData.requesterId);
        userDoc = await getDoc(userRef);
        
        if (userDoc && userDoc.exists()) {
          userData = userDoc.data();
          userCollection = 'client';
          console.log('✅ User found in client collection');
        }
      } catch (error) {
        console.log('⚠️ User not found in client collection, trying users collection...');
      }
      
      // If not found in client, try 'users' collection
      if (!userDoc || !userDoc.exists()) {
        try {
          userRef = doc(db, 'users', requestData.requesterId);
          userDoc = await getDoc(userRef);
          
          if (userDoc && userDoc.exists()) {
            userData = userDoc.data();
            userCollection = 'users';
            console.log('✅ User found in users collection');
          }
        } catch (error) {
          console.log('⚠️ User not found in users collection, trying email lookup...');
        }
      }
      
      // If still not found, try to find by email
      if (!userDoc || !userDoc.exists()) {
        if (requestData.requesterEmail) {
          console.log('🔍 Searching for user by email:', requestData.requesterEmail);
          
          // Try client collection by email
          try {
            const clientQuery = query(
              collection(db, 'client'),
              where('email', '==', requestData.requesterEmail.toLowerCase())
            );
            const clientSnapshot = await getDocs(clientQuery);
            
            if (!clientSnapshot.empty) {
              userDoc = clientSnapshot.docs[0];
              userData = userDoc.data();
              userRef = doc(db, 'client', userDoc.id);
              userCollection = 'client';
              console.log('✅ User found in client collection by email');
            }
          } catch (error) {
            console.log('⚠️ Email search in client collection failed:', error.message);
          }
          
          // Try users collection by email if not found
          if (!userDoc || !userDoc.exists()) {
            try {
              const usersQuery = query(
                collection(db, 'users'),
                where('email', '==', requestData.requesterEmail.toLowerCase())
              );
              const usersSnapshot = await getDocs(usersQuery);
              
              if (!usersSnapshot.empty) {
                userDoc = usersSnapshot.docs[0];
                userData = userDoc.data();
                userRef = doc(db, 'users', userDoc.id);
                userCollection = 'users';
                console.log('✅ User found in users collection by email');
              }
            } catch (error) {
              console.log('⚠️ Email search in users collection failed:', error.message);
            }
          }
        }
      }
      
      // If user still not found, throw error
      if (!userDoc || !userDoc.exists() || !userData) {
        console.error('❌ User not found in any collection:', {
          requesterId: requestData.requesterId,
          requesterEmail: requestData.requesterEmail
        });
        throw new Error(`User not found: ${requestData.requesterEmail || requestData.requesterId}`);
      }
      
      console.log(`✅ User found in ${userCollection} collection with ID: ${userDoc.id}`);
      
      // Create new vessel access entry with proper defaults
      const newAccess = {
        vesselId: requestData.vesselId || '',
        vesselName: requestData.vesselName || '',
        accessLevel: requestData.requestType === 'temporary_access' ? 'temporary_crew' : 'crew',
        grantedBy: adminUser?.uid || '',
        grantedAt: new Date().toISOString(),
        validUntil: requestData.requestType === 'temporary_access' 
          ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days for temporary
          : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), // 1 year default
        isActive: true,
        requestId: requestData.id || ''
      };
      
      // Update user's vessel access array
      const updatedAccess = [...(userData.vesselAccess || []), newAccess];
      
      await updateDoc(userRef, {
        vesselAccess: updatedAccess,
        lastUpdated: new Date().toISOString()
      });
      
      // Log the vessel access grant (crew action)
      await loggingService.logVesselEvent(
        'VESSEL_ACCESS_GRANTED',
        requestData.vesselId,
        requestData.vesselName,
        requestData.requesterId,
        requestData.requesterEmail,
        'crew',
        `Access granted to vessel "${requestData.vesselName}" for ${requestData.requesterEmail}`,
        {
          accessLevel: newAccess.accessLevel,
          validUntil: newAccess.validUntil,
          grantedBy: adminUser?.uid,
          grantedByEmail: adminUser?.email,
          requestId: requestData.id
        },
        'VESSEL_ACCESS'
      );
      
      // Log admin action for granting access
      try {
        const adminRole = adminUser?.role || 'admin';
        await loggingService.logAdminEvent(
          'VESSEL_ACCESS_GRANTED',
          adminUser?.uid || 'system',
          adminUser?.email || 'system',
          adminRole,
          `Admin granted vessel access: "${requestData.vesselName}" to ${requestData.requesterEmail}`,
          {
            vesselId: requestData.vesselId,
            vesselName: requestData.vesselName,
            requesterId: requestData.requesterId,
            requesterEmail: requestData.requesterEmail,
            accessLevel: newAccess.accessLevel,
            validUntil: newAccess.validUntil,
            requestId: requestData.id
          }
        );
      } catch (logError) {
        console.error('❌ Error logging admin access grant action:', logError);
        // Don't fail the operation if logging fails
      }
      
      console.log('✅ Vessel access granted successfully');
      
    } catch (error) {
      console.error('❌ Error granting vessel access:', error);
      throw error;
    }
  }

  /**
   * Revoke vessel access from user
   * @param {string} userId - The user ID
   * @param {string} vesselId - The vessel ID
   * @param {Object} adminUser - The admin user object
   * @returns {Promise<{success: boolean, error: string|null}>}
   */
  async revokeVesselAccess(userId, vesselId, adminUser) {
    try {
      console.log('🔍 Revoking vessel access:', { userId, vesselId });
      
      const userRef = doc(db, 'client', userId);
      const userDoc = await getDoc(userRef);
      
      if (!userDoc.exists()) {
        return {
          success: false,
          error: 'User not found'
        };
      }
      
      const userData = userDoc.data();
      const vesselAccess = userData.vesselAccess || [];
      
      // Update the specific vessel access to set isActive: false and add revocation info
      const updatedAccess = vesselAccess.map(access => {
        if (access.vesselId === vesselId) {
          return {
            ...access,
            isActive: false,
            revokedBy: adminUser?.uid || '',
            revokedAt: new Date().toISOString(),
            revocationReason: 'Access revoked - no longer working on vessel'
          };
        }
        return access;
      });
      
      await updateDoc(userRef, {
        vesselAccess: updatedAccess,
        lastUpdated: new Date().toISOString()
      });

      // Get the revoked access details
      const revokedAccess = updatedAccess.find(access => access.vesselId === vesselId);
      
      // Log the vessel access revocation (crew action)
      await loggingService.logVesselEvent(
        'VESSEL_ACCESS_REVOKED',
        vesselId,
        revokedAccess.vesselName,
        userId,
        userData.email,
        userData.role || 'crew',
        `Access revoked from vessel "${revokedAccess.vesselName}" for user ${userData.email}`,
        {
          accessLevel: revokedAccess.accessLevel,
          revokedBy: adminUser?.uid,
          revokedByEmail: adminUser?.email,
          revocationReason: 'Access revoked - no longer working on vessel'
        },
        'VESSEL_ACCESS'
      );
      
      // Log admin action for revoking access
      try {
        const adminRole = adminUser?.role || 'admin';
        await loggingService.logAdminEvent(
          'VESSEL_ACCESS_REVOKED',
          adminUser?.uid || 'system',
          adminUser?.email || 'system',
          adminRole,
          `Admin revoked vessel access: "${revokedAccess.vesselName}" from ${userData.email}`,
          {
            vesselId,
            vesselName: revokedAccess.vesselName,
            userId,
            userEmail: userData.email,
            accessLevel: revokedAccess.accessLevel,
            revocationReason: 'Access revoked - no longer working on vessel'
          }
        );
      } catch (logError) {
        console.error('❌ Error logging admin access revocation action:', logError);
        // Don't fail the operation if logging fails
      }
      
      console.log('✅ Vessel access revoked successfully (set to review mode)');
      
      return {
        success: true,
        error: null
      };
      
    } catch (error) {
      console.error('❌ Error revoking vessel access:', error);
      return {
        success: false,
        error: 'Failed to revoke access. Please try again.'
      };
    }
  }

  /**
   * Get user's vessel access
   * @param {string} userId - The user ID
   * @returns {Promise<Array>} Array of user's vessel access
   */
  async getUserVesselAccess(userId) {
    try {
      const userRef = doc(db, 'client', userId);
      const userDoc = await getDoc(userRef);
      
      if (!userDoc.exists()) {
        return [];
      }
      
      const userData = userDoc.data();
      return userData.vesselAccess || [];
      
    } catch (error) {
      console.error('❌ Error fetching user vessel access:', error);
      return [];
    }
  }

  /**
   * Delete a vessel access request (only if pending)
   * @param {string} requestId - The request ID
   * @param {string} userId - The user ID (for security)
   * @returns {Promise<{success: boolean, error: string|null}>}
   */
  async deleteRequest(requestId, userId) {
    try {
      console.log('🗑️ Deleting vessel access request:', requestId);
      
      // First, verify the request belongs to the user and is pending
      const requestRef = doc(db, 'vesselAccessRequests', requestId);
      const requestDoc = await getDoc(requestRef);
      
      if (!requestDoc.exists()) {
        return {
          success: false,
          error: 'Request not found'
        };
      }
      
      const requestData = requestDoc.data();
      
      if (requestData.requesterId !== userId) {
        return {
          success: false,
          error: 'You can only delete your own requests'
        };
      }
      
      if (requestData.status !== 'pending') {
        return {
          success: false,
          error: 'You can only delete pending requests'
        };
      }
      
      // Delete the request
      await updateDoc(requestRef, {
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      });
      
      console.log('✅ Vessel access request deleted successfully');
      
      return {
        success: true,
        error: null
      };
      
    } catch (error) {
      console.error('❌ Error deleting vessel access request:', error);
      return {
        success: false,
        error: 'Failed to delete request. Please try again.'
      };
    }
  }

  /**
   * Check if user has access to a specific vessel
   * @param {string} userId - The user ID
   * @param {string} vesselName - The vessel name
   * @returns {Promise<{hasAccess: boolean, access: Object|null}>}
   */
  async checkUserVesselAccess(userId, vesselName) {
    try {
      const vesselAccess = await this.getUserVesselAccess(userId);
      
      // Check for active access first
      const activeAccess = vesselAccess.find(access => 
        access.vesselName.toLowerCase().trim() === vesselName.toLowerCase().trim() &&
        access.isActive &&
        (!access.validUntil || new Date(access.validUntil) > new Date())
      );
      
      if (activeAccess) {
        return {
          hasAccess: true,
          access: activeAccess,
          isReviewMode: false
        };
      }
      
      // Check for revoked access (review mode)
      const revokedAccess = vesselAccess.find(access => 
        access.vesselName.toLowerCase().trim() === vesselName.toLowerCase().trim() &&
        !access.isActive
      );
      
      if (revokedAccess) {
        return {
          hasAccess: true,
          access: revokedAccess,
          isReviewMode: true
        };
      }
      
      return {
        hasAccess: false,
        access: null,
        isReviewMode: false
      };
      
    } catch (error) {
      console.error('❌ Error checking user vessel access:', error);
      return {
        hasAccess: false,
        access: null,
        isReviewMode: false
      };
    }
  }
}

// Create and export singleton instance
const vesselAccessRequestService = new VesselAccessRequestService();
export default vesselAccessRequestService;
