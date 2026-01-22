/**
 * Real-time Notification Service for GuardianWaves
 * Provides Firestore listeners for real-time notification updates
 * and automatic periodic refresh mechanisms
 */

import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  limit,
  doc,
  getDoc,
  getDocs,
  addDoc,
  deleteDoc,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  createVesselStatusNotification, 
  createCertificateExpiryNotification,
  createMissingDocumentNotification,
  sortNotifications 
} from '../utils/notificationUtils';

class RealtimeNotificationService {
  constructor() {
    this.listeners = new Map();
    this.userId = null;
    this.refreshInterval = null;
    this.periodicRefreshInterval = null;
    this.isOnline = navigator.onLine;
    this.connectionCheckInterval = null;
    this.retryAttempts = 0;
    this.maxRetryAttempts = 3;
    this.retryDelay = 5000; // 5 seconds
    this.isRefreshing = false; // Prevent multiple simultaneous refreshes
    this.lastRefreshTime = 0; // Track last refresh time for debouncing
    this.lastSuccessfulConnection = Date.now();
    this.failedListeners = new Set(); // Track listeners with permanent failures
    
    // Setup connection monitoring
    this.setupConnectionMonitoring();
    
    // Setup periodic refresh (every 30 seconds when online)
    this.setupPeriodicRefresh();
  }

  /**
   * Initialize the service for a specific user
   * @param {string} userId - The user ID to listen for notifications
   * @param {function} onNotificationsUpdate - Callback for notification updates
   * @param {function} onError - Callback for errors
   */
  async initialize(userId, onNotificationsUpdate, onError) {
    if (!userId) {
      console.warn('RealtimeNotificationService: No userId provided');
      return;
    }

    this.userId = userId;
    this.onNotificationsUpdate = onNotificationsUpdate;
    this.onError = onError;

    console.log(`🔔 Initializing real-time notifications for user: ${userId}`);
    
    // Clean up expired notifications first
    await this.cleanupExpiredNotifications(userId);
    
    // Clean up notifications for deleted vessels
    await this.cleanupDeletedVesselNotifications(userId);
    
    // Start listening for notifications
    this.startNotificationListener();
    
    // Start listening for vessel status changes
    this.startVesselStatusListener();
    
    // Start listening for certificate changes
    this.startCertificateListener();
  }

  /**
   * Setup connection monitoring to handle online/offline states
   */
  setupConnectionMonitoring() {
    // Listen for online/offline events
    window.addEventListener('online', () => {
      console.log('🌐 Connection restored - restarting listeners');
      this.isOnline = true;
      this.lastSuccessfulConnection = Date.now();
      this.retryAttempts = 0;
      this.restartListeners();
    });

    window.addEventListener('offline', () => {
      console.log('📴 Connection lost - pausing listeners');
      this.isOnline = false;
      this.cleanupListeners();
    });

    // Periodic connection health check
    this.connectionCheckInterval = setInterval(() => {
      this.checkConnectionHealth();
    }, 30000); // Check every 30 seconds
  }

  /**
   * Setup periodic refresh mechanism
   */
  setupPeriodicRefresh() {
    // Periodic refresh every 30 seconds when online
    this.periodicRefreshInterval = setInterval(() => {
      if (this.isOnline && this.userId) {
        console.log('🔄 Performing periodic refresh...');
        this.performPeriodicRefresh();
      }
    }, 30000); // 30 seconds

    // Background refresh when tab becomes visible (every 10 seconds)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.isOnline && this.userId) {
        console.log('👁️ Tab became visible - refreshing data...');
        setTimeout(() => {
          this.performPeriodicRefresh();
        }, 1000); // Small delay to ensure smooth UX
      }
    });
  }

  /**
   * Start listening for notifications in real-time
   */
  startNotificationListener() {
    if (!this.userId || !this.isOnline) return;

    try {
      // Try query with orderBy first (requires composite index)
      let notificationsQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', this.userId),
        orderBy('timestamp', 'desc'),
        limit(50) // Limit to latest 50 notifications
      );

      const unsubscribe = onSnapshot(
        notificationsQuery,
        (snapshot) => {
          console.log('📬 Real-time notifications update received');
          const notifications = snapshot.docs.map(doc => {
            const data = doc.data();
            let notificationId = doc.id; // Default to Firestore doc ID

            // Normalize ID for certificate expiry notifications for consistent deduplication
            // Check if it's a certificate expiry notification based on its content
            if (data.vesselId && data.certificateType && (data.type === 'warning' || data.type === 'error')) {
              notificationId = `${data.vesselId}-${data.certificateType}-${data.type}`;
            }

            return { id: notificationId, ...data };
          });
          
          this.handleNotificationsUpdate(notifications);
        },
        (error) => {
          // If query fails due to missing index, try without orderBy
          if (error?.code === 'failed-precondition' || error?.message?.includes('index')) {
            console.warn('⚠️ Composite index missing for notifications query, trying without orderBy...');
            try {
              const fallbackQuery = query(
                collection(db, 'notifications'),
                where('userId', '==', this.userId),
                limit(50)
              );
              
              const fallbackUnsubscribe = onSnapshot(
                fallbackQuery,
                (snapshot) => {
                  console.log('📬 Real-time notifications update received (fallback query)');
                  const notifications = snapshot.docs.map(doc => {
                    const data = doc.data();
                    let notificationId = doc.id;
                    if (data.vesselId && data.certificateType && (data.type === 'warning' || data.type === 'error')) {
                      notificationId = `${data.vesselId}-${data.certificateType}-${data.type}`;
                    }
                    return { id: notificationId, ...data };
                  });
                  
                  // Sort manually by timestamp
                  notifications.sort((a, b) => {
                    const aTime = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                    const bTime = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                    return bTime - aTime;
                  });
                  
                  this.handleNotificationsUpdate(notifications);
                },
                (fallbackError) => {
                  console.error('❌ Error in fallback notification listener:', fallbackError);
                  this.handleListenerError(fallbackError, 'notifications');
                }
              );
              
              this.listeners.set('notifications', fallbackUnsubscribe);
              return;
            } catch (fallbackError) {
              console.error('❌ Failed to start fallback notification listener:', fallbackError);
            }
          }
          
          console.error('❌ Error in notification listener:', error);
          this.handleListenerError(error, 'notifications');
        }
      );

      this.listeners.set('notifications', unsubscribe);
      console.log('✅ Notification listener started');
    } catch (error) {
      console.error('❌ Failed to start notification listener:', error);
      this.handleListenerError(error, 'notifications');
    }
  }

  /**
   * Start listening for vessel status changes
   */
  startVesselStatusListener() {
    if (!this.userId || !this.isOnline) return;

    try {
      const vesselsQuery = query(
        collection(db, 'vessels'),
        where('userId', '==', this.userId)
      );

      const unsubscribe = onSnapshot(
        vesselsQuery,
        (snapshot) => {
          console.log('🚢 Real-time vessel status update received');
          
          // Process vessel changes and generate notifications
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'modified') {
              this.processVesselStatusChange(change.doc);
            }
          });
          
          // Also trigger a full refresh of dashboard data
          this.performPeriodicRefresh();
        },
        (error) => {
          console.error('❌ Error in vessel status listener:', error);
          this.handleListenerError(error, 'vessels');
        }
      );

      this.listeners.set('vessels', unsubscribe);
      console.log('✅ Vessel status listener started');
    } catch (error) {
      console.error('❌ Failed to start vessel status listener:', error);
      this.handleListenerError(error, 'vessels');
    }
  }

  /**
   * Start listening for certificate changes
   */
  startCertificateListener() {
    if (!this.userId || !this.isOnline) return;
    
    // Skip if this listener has permanently failed (e.g., permission error)
    if (this.failedListeners.has('certificates')) {
      console.log('⚠️ Skipping certificate listener - previously failed with unrecoverable error');
      return;
    }

    try {
      const certificatesQuery = query(
        collection(db, 'certificates'),
        where('userId', '==', this.userId)
      );

      const unsubscribe = onSnapshot(
        certificatesQuery,
        (snapshot) => {
          console.log('📜 Real-time certificate update received');
          
          // Process certificate changes
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'modified' || change.type === 'added') {
              this.processCertificateChange(change.doc);
            }
          });
        },
        (error) => {
          console.error('❌ Error in certificate listener:', error);
          this.handleListenerError(error, 'certificates');
        }
      );

      this.listeners.set('certificates', unsubscribe);
      console.log('✅ Certificate listener started');
    } catch (error) {
      console.error('❌ Failed to start certificate listener:', error);
      this.handleListenerError(error, 'certificates');
    }
  }

  /**
   * Process vessel status changes and generate notifications
   */
  async processVesselStatusChange(vesselDoc) {
    try {
      const vesselData = vesselDoc.data();
      const vesselId = vesselDoc.id;
      
      // Check if this is a status change that needs a notification
      if (vesselData.submissionStatus && vesselData.lastUpdated) {
        const vessel = { id: vesselId, ...vesselData };
        
        // Generate appropriate notification based on status
        const notification = createVesselStatusNotification(
          vessel,
          vesselData.submissionStatus,
          vesselData.reviewComments || '',
          vesselData.reviewedBy || 'Admin'
        );
        
        console.log('🔔 Generated vessel status notification:', notification);
        
        // Update notifications if callback is available
        if (this.onNotificationsUpdate) {
          this.performPeriodicRefresh(); // Trigger full refresh
        }
      }
    } catch (error) {
      console.error('❌ Error processing vessel status change:', error);
    }
  }

  /**
   * Process certificate changes
   */
  async processCertificateChange(certificateDoc) {
    try {
      const certData = certificateDoc.data();
      
      // Check for expiry changes that need notifications
      if (certData.dateExpiry) {
        console.log('📜 Certificate expiry change detected:', certData);
        
        // Trigger a full refresh to recalculate expiry notifications
        this.performPeriodicRefresh();
      }
    } catch (error) {
      console.error('❌ Error processing certificate change:', error);
    }
  }

  /**
   * Perform periodic refresh of all data
   */
  async performPeriodicRefresh() {
    if (!this.userId || !this.isOnline) return;
    
    // Prevent multiple simultaneous refreshes
    if (this.isRefreshing) {
      console.log('🔄 Refresh already in progress, skipping...');
      return;
    }
    
    // Debounce rapid successive refreshes (minimum 2 seconds between refreshes)
    const now = Date.now();
    if (now - this.lastRefreshTime < 2000) {
      console.log('🔄 Refresh too soon, debouncing...');
      return;
    }
    
    this.isRefreshing = true;
    this.lastRefreshTime = now;

    try {
      console.log('🔄 Performing periodic data refresh...');
      
      // Fetch latest vessels data
      const vesselsQuery = query(
        collection(db, 'vessels'),
        where('userId', '==', this.userId)
      );
      const vesselsSnapshot = await getDocs(vesselsQuery);
      
      // Fetch latest notifications
      const notificationsQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', this.userId),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      
      let notifications = [];
      try {
        const notificationsSnapshot = await getDocs(notificationsQuery);
        notifications = notificationsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
      } catch (notificationError) {
        console.warn('Could not fetch notifications with orderBy, trying without:', notificationError);
        // Fallback without orderBy
        const simpleQuery = query(
          collection(db, 'notifications'),
          where('userId', '==', this.userId)
        );
        const simpleSnapshot = await getDocs(simpleQuery);
        notifications = simpleSnapshot.docs.map(doc => {
          const data = doc.data();
          let notificationId = doc.id; // Default to Firestore doc ID

          // Normalize ID for certificate expiry notifications for consistent deduplication
          // Check if it's a certificate expiry notification based on its content
          if (data.vesselId && data.certificateType && (data.type === 'warning' || data.type === 'error')) {
            notificationId = `${data.vesselId}-${data.certificateType}-${data.type}`;
          }

          return { id: notificationId, ...data };
        });
        // Sort manually
        notifications.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      }

      // Process vessels for certificate expiry notifications
      const vesselNotifications = [];
      const processedNotificationIds = new Set(); // Track processed notifications to avoid duplicates
      
      console.log('🔍 Processing vessels for certificate expiry notifications...');
      console.log('📊 Total vessels found:', vesselsSnapshot.docs.length);
      
      // Process vessels sequentially to handle async operations properly
      for (const doc of vesselsSnapshot.docs) {
        const vessel = doc.data();
        const vesselWithId = { ...vessel, id: doc.id };

        console.log(`🚢 Processing vessel: ${vessel.vesselName || 'Unknown'} (${doc.id})`);
        console.log('📋 Vessel has expiryCertificates:', !!vessel.expiryCertificates);
        
        // Check for expiring certificates
        if (vessel.expiryCertificates) {
          console.log('📜 Found certificates:', vessel.expiryCertificates.length);
          // Process certificates sequentially to handle async operations properly
          for (const cert of vessel.expiryCertificates) {
            if (cert.dateExpiry) {
              const expiryDate = new Date(cert.dateExpiry);
              const now = new Date();
              const daysUntilExpiry = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));
              
              console.log(`📅 Certificate: ${cert.certificateType || cert.name || 'Unknown'}`);
              console.log(`📅 Expiry date: ${cert.dateExpiry}, Days until expiry: ${daysUntilExpiry}`);
              
              if (daysUntilExpiry <= 30 && daysUntilExpiry > 0) {
                console.log('⚠️ Certificate expiring soon - creating notification');
                const expiryNotification = createCertificateExpiryNotification(
                  vesselWithId, 
                  cert, 
                  daysUntilExpiry
                );
                
                // Check if we've already processed this notification in this cycle
                if (!processedNotificationIds.has(expiryNotification.id)) {
                  vesselNotifications.push(expiryNotification);
                  processedNotificationIds.add(expiryNotification.id);
                  
                  // Store notification in Firestore
                  try {
                    await this.storeCertificateNotification(expiryNotification);
                  } catch (error) {
                    console.error('❌ Error storing certificate expiry notification:', error);
                  }
                } else {
                  console.log('📝 Notification already processed in this cycle, skipping');
                }
              } else if (daysUntilExpiry <= 0) {
                console.log('🚨 Certificate expired - skipping notification (already expired)');
                // Skip creating notifications for already expired certificates
              } else {
                console.log('✅ Certificate is valid (not expiring soon)');
              }
            }
          }
        }
      }

      // Merge and sort all notifications
      const allNotifications = [...notifications, ...vesselNotifications];
      
      console.log(`📊 Before deduplication: ${allNotifications.length} total notifications`);
      console.log(`📊 Firestore notifications: ${notifications.length}, Vessel notifications: ${vesselNotifications.length}`);
      
      // Deduplicate notifications by ID first, then by content as fallback
      const uniqueNotifications = allNotifications.filter((notification, index, self) => {
        // First try ID-based deduplication
        const idMatch = self.findIndex(n => n.id === notification.id);
        if (idMatch !== index) return false;
        
        // For certificate expiry notifications, also check content-based deduplication
        if (notification.vesselId && notification.certificateType && (notification.type === 'warning' || notification.type === 'error')) {
          const contentMatch = self.findIndex(n => 
            n.vesselId === notification.vesselId &&
            n.certificateType === notification.certificateType &&
            n.type === notification.type &&
            n.title === notification.title
          );
          return contentMatch === index;
        }
        
        return true;
      });
      
      console.log(`📊 After deduplication: ${uniqueNotifications.length} unique notifications`);
      
      const sortedNotifications = sortNotifications(uniqueNotifications);

      // Update the UI
      if (this.onNotificationsUpdate) {
        this.onNotificationsUpdate(sortedNotifications);
      }

      console.log(`✅ Periodic refresh completed - ${sortedNotifications.length} notifications`);
      this.lastSuccessfulConnection = Date.now();
      this.retryAttempts = 0;
      
    } catch (error) {
      console.error('❌ Error during periodic refresh:', error);
      this.handleListenerError(error, 'periodic_refresh');
    } finally {
      this.isRefreshing = false; // Always reset the flag
    }
  }

  /**
   * Handle notifications update
   */
  handleNotificationsUpdate(notifications) {
    if (this.onNotificationsUpdate) {
      this.onNotificationsUpdate(notifications);
    }
    this.lastSuccessfulConnection = Date.now();
    this.retryAttempts = 0;
  }

  /**
   * Store certificate notification in Firestore
   * @param {Object} notification - The notification object to store
   */
  async storeCertificateNotification(notification) {
    try {
      // Check if notification already exists to avoid duplicates
      const existingQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', notification.userId),
        where('vesselId', '==', notification.vesselId),
        where('certificateType', '==', notification.certificateType),
        where('type', '==', notification.type)
      );

      const existingSnapshot = await getDocs(existingQuery);
      
      // If notification doesn't exist, create it
      if (existingSnapshot.empty) {
        await addDoc(collection(db, 'notifications'), {
          ...notification,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now()
        });
        console.log('✅ Certificate notification stored in Firestore:', notification.title);
      } else {
        console.log('📝 Certificate notification already exists, skipping duplicate');
      }
    } catch (error) {
      console.error('❌ Error storing certificate notification:', error);
      throw error;
    }
  }

  /**
   * Clean up notifications for deleted vessels
   * This function can be called to remove orphaned notifications
   * @param {string} userId - User ID to clean up notifications for
   */
  async cleanupDeletedVesselNotifications(userId) {
    try {
      console.log('🧹 Cleaning up notifications for deleted vessels...');
      
      // Get all notifications for this user
      const notificationsQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', userId)
      );

      const notificationsSnapshot = await getDocs(notificationsQuery);
      
      if (notificationsSnapshot.empty) {
        console.log('✅ No notifications found for user');
        return;
      }

      console.log(`📋 Found ${notificationsSnapshot.docs.length} total notifications for user`);
      
      // Get all existing vessels for this user
      const vesselsQuery = query(
        collection(db, 'vessels'),
        where('userId', '==', userId)
      );
      
      const vesselsSnapshot = await getDocs(vesselsQuery);
      const existingVesselIds = new Set(vesselsSnapshot.docs.map(doc => doc.id));
      
      console.log(`🚢 Found ${existingVesselIds.size} existing vessels for user`);
      
      // Find notifications that reference deleted vessels
      const orphanedNotifications = notificationsSnapshot.docs.filter(doc => {
        const data = doc.data();
        // Skip system notifications (like access request notifications)
        if (data.isSystemNotification) {
          return false;
        }
        return data.vesselId && !existingVesselIds.has(data.vesselId);
      });
      
      if (orphanedNotifications.length > 0) {
        console.log(`🗑️ Found ${orphanedNotifications.length} orphaned notifications for deleted vessels`);
        
        // Delete orphaned notifications
        let deletedCount = 0;
        for (const doc of orphanedNotifications) {
          try {
            await deleteDoc(doc.ref);
            deletedCount++;
            console.log(`✅ Deleted orphaned notification: ${doc.data().title || 'Unknown'} (vessel: ${doc.data().vesselId})`);
          } catch (deleteError) {
            console.warn(`⚠️ Could not delete notification ${doc.id}:`, deleteError.message);
          }
        }
        
        console.log(`✅ Successfully cleaned up ${deletedCount}/${orphanedNotifications.length} orphaned notifications`);
      } else {
        console.log('✅ No orphaned notifications found');
      }
    } catch (error) {
      console.error('❌ Error cleaning up deleted vessel notifications:', error);
      // Don't throw the error - just log it and continue
      console.log('⚠️ Cleanup failed, but continuing');
    }
  }
  async cleanupExpiredNotifications(userId) {
    try {
      console.log('🧹 Cleaning up expired certificate notifications...');
      
      // Try a simpler query first - just get all notifications for this user
      const allNotificationsQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', userId)
      );

      const allSnapshot = await getDocs(allNotificationsQuery);
      
      if (!allSnapshot.empty) {
        console.log(`📋 Found ${allSnapshot.docs.length} total notifications for user`);
        
        // Filter expired certificate notifications in memory
        const expiredNotifications = allSnapshot.docs.filter(doc => {
          const data = doc.data();
          return data.type === 'error' && data.title === 'Certificate Expired';
        });
        
        if (expiredNotifications.length > 0) {
          console.log(`🗑️ Found ${expiredNotifications.length} expired certificate notifications to clean up`);
          
          // Try to delete expired notifications one by one with error handling
          let deletedCount = 0;
          for (const doc of expiredNotifications) {
            try {
              await deleteDoc(doc.ref);
              deletedCount++;
              console.log(`✅ Deleted expired notification: ${doc.data().certificateType || 'Unknown'}`);
            } catch (deleteError) {
              console.warn(`⚠️ Could not delete notification ${doc.id}:`, deleteError.message);
            }
          }
          
          console.log(`✅ Successfully cleaned up ${deletedCount}/${expiredNotifications.length} expired certificate notifications`);
        } else {
          console.log('✅ No expired certificate notifications found to clean up');
        }
      } else {
        console.log('✅ No notifications found for user');
      }
    } catch (error) {
      console.error('❌ Error cleaning up expired notifications:', error);
      // Don't throw the error - just log it and continue
      console.log('⚠️ Cleanup failed, but continuing with service initialization');
    }
  }

  /**
   * Manual cleanup function that can be called from browser console
   * Usage: realtimeNotificationService.manualCleanup()
   */
  async manualCleanup() {
    if (!this.userId) {
      console.error('❌ No user ID available for cleanup');
      return;
    }
    
    console.log('🧹 Manual cleanup triggered...');
    await this.cleanupExpiredNotifications(this.userId);
    await this.cleanupDeletedVesselNotifications(this.userId);
    
    // Also refresh the notifications
    if (this.onNotificationsUpdate) {
      console.log('🔄 Refreshing notifications after cleanup...');
      this.performPeriodicRefresh();
    }
  }

  /**
   * Manual refresh function that can be called from browser console
   * Usage: realtimeNotificationService.manualRefresh()
   */
  async manualRefresh() {
    console.log('🔄 Manual refresh triggered...');
    this.performPeriodicRefresh();
  }

  /**
   * Manual cleanup function to remove duplicate notifications from Firestore
   * Usage: realtimeNotificationService.cleanupDuplicates()
   */
  async cleanupDuplicates() {
    if (!this.userId) {
      console.error('❌ No user ID available for cleanup');
      return;
    }
    
    try {
      console.log('🧹 Cleaning up duplicate notifications...');
      const query = query(
        collection(db, 'notifications'),
        where('userId', '==', this.userId)
      );
      const snapshot = await getDocs(query);
      
      const notifications = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      // Group notifications by content
      const contentGroups = new Map();
      notifications.forEach(notification => {
        if (notification.vesselId && notification.certificateType && (notification.type === 'warning' || notification.type === 'error')) {
          const contentKey = `${notification.vesselId}-${notification.certificateType}-${notification.type}-${notification.title}`;
          if (!contentGroups.has(contentKey)) {
            contentGroups.set(contentKey, []);
          }
          contentGroups.get(contentKey).push(notification);
        }
      });
      
      // Remove duplicates, keeping the most recent one
      let deletedCount = 0;
      for (const [contentKey, duplicates] of contentGroups) {
        if (duplicates.length > 1) {
          // Sort by timestamp, keep the most recent
          duplicates.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
          const toDelete = duplicates.slice(1); // Remove all except the first (most recent)
          
          for (const notification of toDelete) {
            try {
              await deleteDoc(doc(db, 'notifications', notification.id));
              deletedCount++;
              console.log(`✅ Deleted duplicate notification: ${notification.certificateType || 'Unknown'}`);
            } catch (error) {
              console.warn(`⚠️ Could not delete notification ${notification.id}:`, error.message);
            }
          }
        }
      }
      
      console.log(`✅ Successfully cleaned up ${deletedCount} duplicate notifications`);
      
      // Refresh notifications after cleanup
      if (this.onNotificationsUpdate) {
        console.log('🔄 Refreshing notifications after cleanup...');
        this.performPeriodicRefresh();
      }
    } catch (error) {
      console.error('❌ Error cleaning up duplicates:', error);
    }
  }

  /**
   * Handle listener errors with retry logic
   */
  handleListenerError(error, listenerType) {
    console.error(`❌ Error in ${listenerType} listener:`, error);
    
    if (this.onError) {
      this.onError(error, listenerType);
    }

    // Don't retry permission errors - they won't resolve on their own
    const errorString = JSON.stringify(error).toLowerCase();
    if (error?.code === 'permission-denied' || 
        error?.code === 7 || // Firestore PERMISSION_DENIED code
        error?.message?.includes('Missing or insufficient permissions') ||
        error?.message?.includes('permission') ||
        errorString.includes('permission')) {
      console.warn(`⚠️ Permission error for ${listenerType} listener - not retrying`);
      this.failedListeners.add(listenerType); // Mark as permanently failed
      return;
    }

    // Implement retry logic
    if (this.retryAttempts < this.maxRetryAttempts) {
      this.retryAttempts++;
      console.log(`🔄 Retrying ${listenerType} listener in ${this.retryDelay/1000} seconds (attempt ${this.retryAttempts}/${this.maxRetryAttempts})`);
      
      setTimeout(() => {
        if (listenerType === 'notifications') {
          this.startNotificationListener();
        } else if (listenerType === 'vessels') {
          this.startVesselStatusListener();
        } else if (listenerType === 'certificates') {
          this.startCertificateListener();
        } else if (listenerType === 'periodic_refresh') {
          this.performPeriodicRefresh();
        }
      }, this.retryDelay);
    } else {
      console.error(`❌ Max retry attempts reached for ${listenerType} listener`);
    }
  }

  /**
   * Check connection health
   */
  checkConnectionHealth() {
    const timeSinceLastSuccess = Date.now() - this.lastSuccessfulConnection;
    const healthThreshold = 60000; // 1 minute

    if (timeSinceLastSuccess > healthThreshold && this.isOnline) {
      console.warn('⚠️ Connection health check failed - restarting listeners');
      this.restartListeners();
    }
  }

  /**
   * Restart all listeners
   */
  restartListeners() {
    if (!this.userId || !this.isOnline) return;

    console.log('🔄 Restarting all listeners...');
    this.cleanupListeners();
    
    // Small delay to ensure cleanup is complete
    setTimeout(() => {
      this.startNotificationListener();
      this.startVesselStatusListener();
      this.startCertificateListener();
    }, 1000);
  }

  /**
   * Cleanup all listeners
   */
  cleanupListeners() {
    console.log('🧹 Cleaning up listeners...');
    this.listeners.forEach((unsubscribe, key) => {
      try {
        unsubscribe();
        console.log(`✅ Cleaned up ${key} listener`);
      } catch (error) {
        console.error(`❌ Error cleaning up ${key} listener:`, error);
      }
    });
    this.listeners.clear();
  }

  /**
   * Cleanup the service
   */
  destroy() {
    console.log('🗑️ Destroying RealtimeNotificationService...');
    
    // Cleanup listeners
    this.cleanupListeners();
    
    // Clear intervals
    if (this.periodicRefreshInterval) {
      clearInterval(this.periodicRefreshInterval);
    }
    
    if (this.connectionCheckInterval) {
      clearInterval(this.connectionCheckInterval);
    }
    
    // Reset state
    this.userId = null;
    this.onNotificationsUpdate = null;
    this.onError = null;
    this.retryAttempts = 0;
  }

  /**
   * Get connection status
   */
  getConnectionStatus() {
    return {
      isOnline: this.isOnline,
      lastSuccessfulConnection: this.lastSuccessfulConnection,
      retryAttempts: this.retryAttempts,
      activeListeners: Array.from(this.listeners.keys())
    };
  }
}

// Export singleton instance
export const realtimeNotificationService = new RealtimeNotificationService();

// Make it available globally for debugging
if (typeof window !== 'undefined') {
  window.realtimeNotificationService = realtimeNotificationService;
}
export default realtimeNotificationService;
