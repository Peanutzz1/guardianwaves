/**
 * Notification utilities for GuardianWaves
 * Provides consistent notification creation and management
 */

/**
 * Create a vessel status notification
 * @param {Object} vessel - The vessel object
 * @param {string} status - The new status ('approved', 'declined', 'pending')
 * @param {string} reviewComments - Optional review comments
 * @param {string} reviewedBy - Who reviewed the vessel
 * @returns {Object} Notification object
 */
export const createVesselStatusNotification = (vessel, status, reviewComments = '', reviewedBy = 'Admin') => {
  const currentTimestamp = new Date().toISOString();
  
  const baseNotification = {
    userId: vessel.userId,
    vesselId: vessel.id,
    vesselName: vessel.vesselName || 'Unknown',
    timestamp: currentTimestamp,
    isRead: false,
    actionType: status,
    reviewedBy: reviewedBy,
    submittedAt: vessel.submittedAt,
    reviewComments: reviewComments,
    // Navigation data for clickable notifications
    navigation: {
      type: 'vessel',
      vesselId: vessel.id,
      mode: status === 'approved' || status === 'declined' ? 'review' : 'view',
      tab: status === 'approved' || status === 'declined' ? 'status' : null
    }
  };

  switch (status) {
    case 'approved':
      return {
        ...baseNotification,
        id: vessel.id + '_approved_' + Date.now(),
        type: 'success',
        title: 'Vessel Approved',
        message: `Your vessel ${vessel.vesselName || 'Unknown'} has been approved and is now compliant.`,
        priority: 'normal'
      };
      
    case 'declined':
      return {
        ...baseNotification,
        id: vessel.id + '_declined_' + Date.now(),
        type: 'error',
        title: 'Action Required',
        message: `Your vessel ${vessel.vesselName || 'Unknown'} was declined. ${reviewComments ? 'Review comments: ' + reviewComments : 'Please review and resubmit.'}`,
        priority: 'high'
      };
      
    case 'pending':
      return {
        ...baseNotification,
        id: vessel.id + '_pending_' + Date.now(),
        type: 'info',
        title: 'Vessel Submitted',
        message: `Your vessel ${vessel.vesselName || 'Unknown'} has been submitted for review.`,
        priority: 'normal'
      };
      
    default:
      return {
        ...baseNotification,
        id: vessel.id + '_status_' + Date.now(),
        type: 'info',
        title: 'Vessel Status Updated',
        message: `Your vessel ${vessel.vesselName || 'Unknown'} status has been updated.`,
        priority: 'normal'
      };
  }
};

/**
 * Create certificate expiry notification
 * @param {Object} vessel - The vessel object
 * @param {Object} certificate - The certificate object
 * @param {number} daysUntilExpiry - Days until expiry (negative if expired)
 * @returns {Object} Notification object
 */
export const createCertificateExpiryNotification = (vessel, certificate, daysUntilExpiry) => {
  const currentTimestamp = new Date().toISOString();
  const isExpired = daysUntilExpiry <= 0;
  const daysPastExpiry = Math.abs(daysUntilExpiry);
  
  const baseNotification = {
    userId: vessel.userId,
    vesselId: vessel.id,
    vesselName: vessel.vesselName || 'Unknown',
    timestamp: currentTimestamp,
    isRead: false,
    expiryDate: certificate.dateExpiry,
    certificateType: certificate.certificateType || certificate.licenseType || certificate.name,
    certificateName: certificate.name || certificate.certificateType,
    // Navigation data for clickable notifications
    navigation: {
      type: 'certificate',
      vesselId: vessel.id,
      mode: 'view',
      tab: 'certificates'
    }
  };

  if (isExpired) {
    return {
      ...baseNotification,
      id: vessel.id + '_' + certificate.certificateType + '_expired_' + Date.now(),
      type: 'error',
      title: 'Certificate Expired',
      message: `${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} expired ${daysPastExpiry} ${daysPastExpiry === 1 ? 'day' : 'days'} ago. Immediate action required.`,
      daysPastExpiry: daysPastExpiry,
      priority: 'critical'
    };
  } else {
    // Certificate expiring soon - always use orange color
    let priority = 'high'; // Changed from 'normal' to 'high' to ensure orange color
    let title = 'Certificate Expiring Soon';
    
    if (daysUntilExpiry <= 7) {
      priority = 'high';
      title = 'Certificate Expiring This Week';
    } else if (daysUntilExpiry <= 3) {
      priority = 'critical';
      title = 'Certificate Expiring Soon';
    }
    
    return {
      ...baseNotification,
      id: vessel.id + '_' + certificate.certificateType + '_expiring_' + Date.now(),
      type: 'warning',
      title: title,
      message: `${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} will expire in ${daysUntilExpiry} ${daysUntilExpiry === 1 ? 'day' : 'days'}.`,
      daysUntilExpiry: daysUntilExpiry,
      priority: priority
    };
  }
};

/**
 * Create missing documentation notification
 * @param {Object} vessel - The vessel object
 * @param {string} documentType - Type of missing document
 * @param {string} details - Additional details
 * @returns {Object} Notification object
 */
export const createMissingDocumentNotification = (vessel, documentType, details = '') => {
  const currentTimestamp = new Date().toISOString();
  
  return {
    id: vessel.id + '_missing_' + documentType + '_' + Date.now(),
    userId: vessel.userId,
    vesselId: vessel.id,
    vesselName: vessel.vesselName || 'Unknown',
    type: 'error',
    title: 'Missing Documentation',
    message: `Missing ${documentType} for ${vessel.vesselName || 'Unknown'}. ${details}`,
    timestamp: currentTimestamp,
    isRead: false,
    documentType: documentType,
    priority: 'high',
    // Navigation data for clickable notifications
    navigation: {
      type: 'document',
      vesselId: vessel.id,
      mode: 'edit',
      tab: 'documents'
    }
  };
};

/**
 * Format notification time for display
 * @param {string|Date} timestamp - The timestamp to format
 * @returns {string} Formatted time string
 */
export const formatNotificationTime = (timestamp) => {
  const now = new Date();
  const date = new Date(timestamp);
  const diffTime = Math.abs(now - date);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const diffHours = Math.ceil(diffTime / (1000 * 60 * 60));
  const diffMinutes = Math.ceil(diffTime / (1000 * 60));

  if (diffMinutes < 1) {
    return 'Just now';
  } else if (diffMinutes < 60) {
    return `${diffMinutes} ${diffMinutes === 1 ? 'minute' : 'minutes'} ago`;
  } else if (diffHours < 24) {
    return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
  } else if (diffDays < 7) {
    return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
  } else if (diffDays < 30) {
    const weeks = Math.ceil(diffDays / 7);
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  } else {
    const months = Math.ceil(diffDays / 30);
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  }
};

/**
 * Get notification priority color
 * @param {string} priority - Priority level ('normal', 'high', 'critical')
 * @returns {string} CSS color value
 */
export const getNotificationPriorityColor = (priority) => {
  switch (priority) {
    case 'critical':
      return '#dc3545'; // Red
    case 'high':
      return '#fd7e14'; // Orange
    case 'normal':
    default:
      return '#28a745'; // Green
  }
};

/**
 * Sort notifications by priority and timestamp
 * @param {Array} notifications - Array of notification objects
 * @returns {Array} Sorted notifications
 */
export const sortNotifications = (notifications) => {
  const priorityOrder = { 'critical': 0, 'high': 1, 'normal': 2 };
  
  return notifications.sort((a, b) => {
    // First sort by priority
    const priorityA = priorityOrder[a.priority] || 2;
    const priorityB = priorityOrder[b.priority] || 2;
    
    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }
    
    // Then sort by timestamp (newest first)
    return new Date(b.timestamp) - new Date(a.timestamp);
  });
};

/**
 * Filter notifications by type
 * @param {Array} notifications - Array of notification objects
 * @param {string} type - Type to filter by ('success', 'error', 'warning', 'info')
 * @returns {Array} Filtered notifications
 */
export const filterNotificationsByType = (notifications, type) => {
  return notifications.filter(notification => notification.type === type);
};

/**
 * Get unread notification count
 * @param {Array} notifications - Array of notification objects
 * @returns {number} Count of unread notifications
 */
export const getUnreadCount = (notifications) => {
  return notifications.filter(notification => !notification.isRead).length;
};

/**
 * Create a document submission status notification
 * @param {Object} document - The document object
 * @param {string} status - The new status ('approved', 'rejected', 'submitted')
 * @param {string} reviewComments - Optional review comments/rejection reasons
 * @param {string} reviewedBy - Who reviewed the document (for approved/rejected)
 * @param {Object} vessel - Optional vessel object for context
 * @returns {Object} Notification object
 */
export const createDocumentStatusNotification = (document, status, reviewComments = '', reviewedBy = 'Admin', vessel = null) => {
  const currentTimestamp = new Date().toISOString();
  
  const baseNotification = {
    userId: document.userId || vessel?.userId,
    documentId: document.id,
    documentName: document.name || document.fileName || document.documentType || 'Document',
    documentType: document.documentType || document.certificateType || 'General Document',
    timestamp: currentTimestamp,
    isRead: false,
    actionType: status,
    reviewedBy: reviewedBy,
    submittedAt: document.submittedAt || document.uploadedAt || currentTimestamp,
    reviewComments: reviewComments,
    // Include vessel context if available
    vesselId: document.vesselId || vessel?.id,
    vesselName: document.vesselName || vessel?.vesselName,
    // Navigation data for clickable notifications
    navigation: {
      type: 'document',
      documentId: document.id,
      vesselId: document.vesselId || vessel?.id,
      mode: status === 'rejected' ? 'edit' : 'view',
      tab: 'documents'
    }
  };

  switch (status) {
    case 'approved':
      return {
        ...baseNotification,
        id: document.id + '_approved_' + Date.now(),
        type: 'success',
        title: '📄 Document Approved',
        message: `Your document "${document.name || document.documentType || 'Document'}" has been approved${vessel ? ` for ${vessel.vesselName}` : ''}.`,
        priority: 'normal'
      };
      
    case 'rejected':
      return {
        ...baseNotification,
        id: document.id + '_rejected_' + Date.now(),
        type: 'error',
        title: '⚠️ Document Rejected - Action Required',
        message: `Your document "${document.name || document.documentType || 'Document'}" was rejected${vessel ? ` for ${vessel.vesselName}` : ''}. ${reviewComments ? 'Reason: ' + reviewComments : 'Please review and resubmit.'}`,
        priority: 'high'
      };
      
    case 'submitted':
      return {
        ...baseNotification,
        id: document.id + '_submitted_' + Date.now(),
        type: 'info',
        title: '📤 Document Submitted',
        message: `Your document "${document.name || document.documentType || 'Document'}" has been submitted for review${vessel ? ` for ${vessel.vesselName}` : ''}.`,
        priority: 'normal'
      };
      
    default:
      return {
        ...baseNotification,
        id: document.id + '_status_' + Date.now(),
        type: 'info',
        title: '📄 Document Status Updated',
        message: `Your document "${document.name || document.documentType || 'Document'}" status has been updated.`,
        priority: 'normal'
      };
  }
};

/**
 * Create a batch document notification (multiple documents approved/rejected at once)
 * @param {Array} documents - Array of document objects
 * @param {string} status - The new status ('approved', 'rejected')
 * @param {string} reviewComments - Optional review comments
 * @param {string} reviewedBy - Who reviewed the documents
 * @param {Object} vessel - Optional vessel object for context
 * @returns {Object} Notification object
 */
export const createBatchDocumentNotification = (documents, status, reviewComments = '', reviewedBy = 'Admin', vessel = null) => {
  const currentTimestamp = new Date().toISOString();
  const documentCount = documents.length;
  const documentTypes = documents.map(d => d.documentType || d.certificateType || 'Document').join(', ');
  
  const baseNotification = {
    userId: documents[0]?.userId || vessel?.userId,
    documentIds: documents.map(d => d.id),
    documentCount: documentCount,
    timestamp: currentTimestamp,
    isRead: false,
    actionType: status,
    reviewedBy: reviewedBy,
    reviewComments: reviewComments,
    vesselId: documents[0]?.vesselId || vessel?.id,
    vesselName: documents[0]?.vesselName || vessel?.vesselName,
    navigation: {
      type: 'documents',
      vesselId: documents[0]?.vesselId || vessel?.id,
      mode: status === 'rejected' ? 'edit' : 'view',
      tab: 'documents'
    }
  };

  switch (status) {
    case 'approved':
      return {
        ...baseNotification,
        id: 'batch_approved_' + Date.now(),
        type: 'success',
        title: '📄 Documents Approved',
        message: `${documentCount} document${documentCount > 1 ? 's' : ''} ${documentCount > 1 ? 'have' : 'has'} been approved${vessel ? ` for ${vessel.vesselName}` : ''}.`,
        priority: 'normal'
      };
      
    case 'rejected':
      return {
        ...baseNotification,
        id: 'batch_rejected_' + Date.now(),
        type: 'error',
        title: '⚠️ Documents Rejected - Action Required',
        message: `${documentCount} document${documentCount > 1 ? 's were' : ' was'} rejected${vessel ? ` for ${vessel.vesselName}` : ''}. ${reviewComments ? 'Reason: ' + reviewComments : 'Please review and resubmit.'}`,
        priority: 'high'
      };
      
    default:
      return {
        ...baseNotification,
        id: 'batch_status_' + Date.now(),
        type: 'info',
        title: '📄 Documents Status Updated',
        message: `${documentCount} document${documentCount > 1 ? 's' : ''} status updated${vessel ? ` for ${vessel.vesselName}` : ''}.`,
        priority: 'normal'
      };
  }
};

/**
 * Create admin notification for certificate updates/renewals
 * @param {Object} vessel - The vessel object
 * @param {Object} certificate - The certificate object
 * @param {string} updateType - Type of update ('renewal', 'update', 'replacement', 'new')
 * @param {Object} clientUser - The client user who made the update
 * @returns {Object} Notification object for admins
 */
export const createCertificateUpdateNotification = (vessel, certificate, updateType, clientUser) => {
  const currentTimestamp = new Date().toISOString();
  
  // Get expiry date for use in notification object
  const expiryDate = certificate.dateExpiry || certificate.expiryDate;
  
  // Determine certificate status for priority
  let priority = 'normal';
  let title = 'Certificate Updated';
  let message = '';
  
  // Handle special update types
  if (updateType === 'update_attempt') {
    // Determine specific message based on certificate status
    if (expiryDate) {
      const expiry = new Date(expiryDate);
      const today = new Date();
      const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      
      // Calculate years, months, days for validity period
      const years = Math.floor(daysUntilExpiry / 365);
      const months = Math.floor((daysUntilExpiry % 365) / 30);
      const days = daysUntilExpiry % 30;
      
      let validityPeriod = '';
      if (years > 0) validityPeriod += `${years} year${years > 1 ? 's' : ''}`;
      if (months > 0) validityPeriod += `${validityPeriod ? ', ' : ''}${months} month${months > 1 ? 's' : ''}`;
      if (days > 0) validityPeriod += `${validityPeriod ? ', ' : ''}${days} day${days > 1 ? 's' : ''}`;
      
      // Ensure we have a validity period
      if (!validityPeriod) {
        validityPeriod = 'Less than 1 day';
      }
      
      if (daysUntilExpiry <= 0) {
        title = '🚨 Expired Certificate RENEWED';
        message = `${clientUser?.displayName || clientUser?.email || 'Client'} has RENEWED the EXPIRED ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'}. New validity: ${validityPeriod}. Admin review required.`;
        priority = 'critical';
      } else if (daysUntilExpiry <= 30) {
        title = '⚠️ Expiring Certificate UPDATED';
        message = `${clientUser?.displayName || clientUser?.email || 'Client'} has UPDATED the ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'}. New validity: ${validityPeriod}. Admin review required.`;
        priority = 'high';
      } else {
        title = '📄 Certificate UPDATED';
        message = `${clientUser?.displayName || clientUser?.email || 'Client'} has UPDATED ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'}. New validity: ${validityPeriod}.`;
        priority = 'normal';
      }
    } else {
      title = '📄 Certificate UPDATED';
      message = `${clientUser?.displayName || clientUser?.email || 'Client'} has UPDATED ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'}.`;
      priority = 'normal';
    }
  } else {
    // Check if certificate is expired or expiring soon
    if (expiryDate) {
      const expiry = new Date(expiryDate);
      const today = new Date();
      const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      
      if (daysUntilExpiry <= 0) {
        priority = 'critical';
        title = '🚨 Expired Certificate RENEWED';
        message = `CRITICAL: ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} was EXPIRED (${Math.abs(daysUntilExpiry)} days ago) and has been RENEWED by ${clientUser?.displayName || clientUser?.email || 'client'}. Immediate admin review required.`;
      } else if (daysUntilExpiry <= 30) {
        priority = 'high';
        title = '⚠️ Expiring Certificate UPDATED';
        message = `HIGH PRIORITY: ${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} (expires in ${daysUntilExpiry} days) has been UPDATED by ${clientUser?.displayName || clientUser?.email || 'client'}.`;
      } else {
        title = '📄 Certificate UPDATED';
        message = `${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} has been ${updateType} by ${clientUser?.displayName || clientUser?.email || 'client'}. Valid until ${expiryDate}.`;
      }
    } else {
      message = `${certificate.certificateType || certificate.name} for ${vessel.vesselName || 'Unknown'} has been ${updateType} by ${clientUser?.displayName || clientUser?.email || 'client'}.`;
    }
  }
  
  return {
    id: vessel.id + '_' + (certificate.certificateType || certificate.name) + '_' + updateType + '_' + Date.now(),
    userId: 'admin', // Will be sent to all admins
    vesselId: vessel.id,
    vesselName: vessel.vesselName || 'Unknown',
    certificateType: certificate.certificateType || certificate.name,
    certificateName: certificate.name || certificate.certificateType,
    updateType: updateType,
    updatedBy: clientUser?.uid,
    updatedByName: clientUser?.displayName || clientUser?.email || 'Unknown User',
    expiryDate: expiryDate,
    type: 'info',
    title: title,
    message: message,
    timestamp: currentTimestamp,
    isRead: false,
    priority: priority,
    // Navigation data for clickable notifications
    navigation: {
      type: 'certificate',
      vesselId: vessel.id,
      vesselName: vessel.vesselName,
      certificateType: certificate.certificateType || certificate.name,
      mode: 'review',
      tab: 'certificates',
      scrollToCertificate: certificate.certificateType || certificate.name
    }
  };
};

/**
 * Create admin notification for certificate file uploads
 * @param {Object} vessel - The vessel object
 * @param {Object} certificate - The certificate object
 * @param {string} fileName - Name of the uploaded file
 * @param {Object} clientUser - The client user who uploaded the file
 * @returns {Object} Notification object for admins
 */
export const createCertificateFileUploadNotification = (vessel, certificate, fileName, clientUser) => {
  const currentTimestamp = new Date().toISOString();
  
  return {
    id: vessel.id + '_' + (certificate.certificateType || certificate.name) + '_file_upload_' + Date.now(),
    userId: 'admin', // Will be sent to all admins
    vesselId: vessel.id,
    vesselName: vessel.vesselName || 'Unknown',
    certificateType: certificate.certificateType || certificate.name,
    certificateName: certificate.name || certificate.certificateType,
    fileName: fileName,
    uploadedBy: clientUser?.uid,
    uploadedByName: clientUser?.displayName || clientUser?.email || 'Unknown User',
    type: 'info',
    title: '📎 Certificate File Uploaded',
    message: `New file "${fileName}" uploaded for ${certificate.certificateType || certificate.name} of ${vessel.vesselName || 'Unknown'} by ${clientUser?.displayName || clientUser?.email || 'client'}.`,
    timestamp: currentTimestamp,
    isRead: false,
    priority: 'normal',
    // Navigation data for clickable notifications
    navigation: {
      type: 'certificate',
      vesselId: vessel.id,
      mode: 'review',
      tab: 'certificates'
    }
  };
};

/**
 * Send admin notifications for certificate updates
 * This function handles sending notifications to all admin users
 * @param {Object} notificationData - The notification object created by createCertificateUpdateNotification or createCertificateFileUploadNotification
 * @param {Object} db - Firestore database instance
 * @param {Function} setDoc - Firestore setDoc function
 * @param {Function} doc - Firestore doc function
 * @param {Function} collection - Firestore collection function
 * @param {Function} query - Firestore query function
 * @param {Function} where - Firestore where function
 * @param {Function} getDocs - Firestore getDocs function
 * @returns {Promise<void>}
 */
export const sendAdminCertificateNotification = async (notificationData, db, setDoc, doc, collection, query, where, getDocs) => {
  try {
    console.log(`🔔 Sending admin certificate notification: ${notificationData.title}`);
    
    // Get all admin users
    const usersQuery = query(collection(db, 'users'), where('role', '==', 'admin'));
    const usersSnapshot = await getDocs(usersQuery);
    
    if (usersSnapshot.size === 0) {
      console.warn('⚠️ No admin users found for certificate notifications');
      return;
    }
    
    // Create notification for each admin
    const adminNotifications = [];
    usersSnapshot.forEach((userDoc) => {
      const adminUser = userDoc.data();
      const adminUserId = adminUser.uid || userDoc.id;
      
      if (!adminUserId) {
        console.warn(`⚠️ Skipping admin user ${adminUser.email} - no valid UID`);
        return;
      }
      
      const adminNotification = {
        ...notificationData,
        userId: adminUserId, // Override the 'admin' placeholder with actual admin user ID
        // Use the custom ID as the Firestore document ID
      };
      
      adminNotifications.push(setDoc(doc(db, 'notifications', notificationData.id), adminNotification));
    });
    
    // Wait for all notifications to be created
    if (adminNotifications.length > 0) {
      await Promise.all(adminNotifications);
      console.log(`✅ Created ${adminNotifications.length} admin certificate notification(s) for "${notificationData.vesselName}"`);
    } else {
      console.warn('⚠️ No admin certificate notifications were created');
    }
  } catch (error) {
    console.error('❌ Error sending admin certificate notifications:', error);
    // Don't fail the certificate update if notification creation fails
  }
};