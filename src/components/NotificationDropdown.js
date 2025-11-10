import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { vesselNotificationService } from '../services/vesselNotificationService';
import { formatNotificationTime, getNotificationPriorityColor, getUnreadCount } from '../utils/notificationUtils';
import { db } from '../firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import '../styles/notification-dropdown.css';

const NotificationDropdown = ({ userId, className = '' }) => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Load notifications when component mounts or userId changes
  useEffect(() => {
    if (userId) {
      loadNotifications();
    }
  }, [userId]);

  // 🔥 Real-time listener for new notifications
  useEffect(() => {
    if (!userId) return;

    console.log('🔔 Setting up notification listener for user:', userId);

    // Create query for user's notifications
    const notificationsQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', userId),
      orderBy('timestamp', 'desc')
    );

    // Set up real-time listener
    const unsubscribe = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        const updatedNotifications = [];
        snapshot.forEach((doc) => {
          const notificationData = { id: doc.id, ...doc.data() };
          
          // Check if this notification was marked as read locally
          const localReadStatus = localStorage.getItem(`notification_read_${doc.id}`);
          console.log(`🔍 Checking notification ${doc.id}: localStorage=${localReadStatus}, Firestore=${notificationData.isRead}`);
          
          if (localReadStatus === 'true') {
            notificationData.isRead = true;
            notificationData.readAt = localStorage.getItem(`notification_readAt_${doc.id}`) || new Date().toISOString();
            console.log(`✅ Overriding Firestore with localStorage: ${doc.id} marked as read`);
          } else {
            // If not in localStorage, use Firestore value
            console.log(`📋 Using Firestore value for ${doc.id}: isRead=${notificationData.isRead}`);
          }
          
          updatedNotifications.push(notificationData);
        });

        // Update notifications state
        setNotifications(updatedNotifications);

        // Update unread count
        const unread = getUnreadCount(updatedNotifications);
        setUnreadCount(prev => {
          console.log(`🔢 Real-time listener unread count: ${prev} → ${unread}`);
          return unread;
        });

        console.log(`🔔 Notifications updated: ${updatedNotifications.length} total, ${unread} unread`);
        console.log(`🔔 Final notification states:`, updatedNotifications.map(n => ({ id: n.id, isRead: n.isRead })));
      },
      (error) => {
        console.error('❌ Error in notification listener:', error);
      }
    );

    // Cleanup listener on unmount
    return () => {
      console.log('🔕 Cleaning up notification listener');
      unsubscribe();
    };
  }, [userId]);

  // Load notifications
  const loadNotifications = async () => {
    try {
      setLoading(true);
      const userNotifications = await vesselNotificationService.getUserNotifications(userId, 20);
      setNotifications(userNotifications);
      
      const unread = getUnreadCount(userNotifications);
      setUnreadCount(unread);
      
      console.log(`📬 Loaded ${userNotifications.length} notifications, ${unread} unread`);
    } catch (error) {
      console.error('❌ Error loading notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  // Navigation function for notifications
  const navigateToNotification = (notification) => {
    const { type, vesselId } = notification;
    
    // Handle vessel access notifications
    if ((type === 'vessel_access_request' || 
         type === 'vessel_access_approved' || 
         type === 'vessel_access_rejected') && 
        notification.redirectUrl) {
      navigate(notification.redirectUrl);
      
      // Add a small delay to ensure page loads before highlighting
      setTimeout(() => {
        const requestElement = document.querySelector(`[data-request-id="${notification.requestId}"]`);
        if (requestElement) {
          requestElement.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
          
          // Add highlight animation
          requestElement.classList.add('notification-highlight');
          setTimeout(() => {
            requestElement.classList.remove('notification-highlight');
          }, 3000); // Remove highlight after 3 seconds
        }
      }, 500);
      return;
    }
    
    // Enhanced navigation logic for admin notifications
    if (notification.title === 'New Vessel Submission' || notification.title === 'Vessel Resubmission') {
      // Navigate to Admin Review page with vessel highlighting
      const vesselId = notification.vesselId;
      const vesselName = notification.vesselName;
      
      if (vesselId && vesselId !== 'unknown') {
        console.log(`🚢 Navigating to Admin Review for vessel: ${vesselName} (ID: ${vesselId})`);
        
        // Navigate to admin review with vessel parameter
        navigate(`/admin/review?vessel=${vesselId}&highlight=true&notification=${notification.id}`);
        
        // Add a small delay to ensure page loads before highlighting
        setTimeout(() => {
          // Scroll to and highlight the specific vessel
          const vesselElement = document.querySelector(`[data-vessel-id="${vesselId}"]`);
          if (vesselElement) {
            vesselElement.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
            
            // Add highlight animation
            vesselElement.classList.add('notification-highlight');
            setTimeout(() => {
              vesselElement.classList.remove('notification-highlight');
            }, 3000); // Remove highlight after 3 seconds
          }
        }, 500);
      } else {
        // Fallback: navigate to admin review without specific vessel
        navigate('/admin/review');
      }
    } else if (type === 'certificate') {
      // Navigate to admin review for certificate notifications
      if (vesselId) {
        const vesselName = notification.vesselName || notification.navigation?.vesselName;
        const certificateType = notification.certificateType || notification.navigation?.certificateType;

        console.log(`🔍 Navigating to Admin Review for certificate: ${certificateType} in vessel: ${vesselName}`);
        
        // Navigate to admin review with vessel and certificate parameters
        navigate(`/admin/review?vessel=${vesselId}&certificate=${encodeURIComponent(certificateType || '')}&highlight=true&notification=${notification.id}`);
        
        // Add a small delay to ensure page loads before highlighting
        setTimeout(() => {
          // First, scroll to and highlight the specific vessel
          const vesselElement = document.querySelector(`[data-vessel-id="${vesselId}"]`);
          if (vesselElement) {
            vesselElement.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
            
            // Add highlight animation
            vesselElement.classList.add('notification-highlight');
            setTimeout(() => {
              vesselElement.classList.remove('notification-highlight');
            }, 3000); // Remove highlight after 3 seconds
          }
          
          // Then, try to scroll to the specific certificate
          if (certificateType) {
            setTimeout(() => {
              // Look for certificate elements with the specific type
              const certificateElements = document.querySelectorAll('.certificate-detail-item');
              let targetCertificate = null;
              
              certificateElements.forEach(element => {
                const certTypeElement = element.querySelector('.cert-type');
                if (certTypeElement && certTypeElement.textContent.toLowerCase().includes(certificateType.toLowerCase())) {
                  targetCertificate = element;
                }
              });
              
              if (targetCertificate) {
                console.log(`🎯 Found certificate element for: ${certificateType}`);
                targetCertificate.scrollIntoView({ 
                  behavior: 'smooth', 
                  block: 'center' 
                });
                
                // Add highlight animation to certificate
                targetCertificate.classList.add('certificate-highlight');
                setTimeout(() => {
                  targetCertificate.classList.remove('certificate-highlight');
                }, 3000); // Remove highlight after 3 seconds
              } else {
                console.log(`⚠️ Could not find certificate element for: ${certificateType}`);
              }
            }, 1000); // Wait 1 second after vessel scroll
          }
        }, 500);
      } else {
        // Fallback: navigate to admin review without specific vessel
        navigate('/admin/review');
      }
    } else {
      // Default navigation for other notification types
      navigate('/admin/review');
    }
  };

  // Handle notification click
  const handleNotificationClick = async (notification) => {
    try {
      console.log('🔔 Notification clicked:', notification);
      console.log('🔔 Notification title:', notification.title);
      console.log('🔔 Notification ID:', notification.id);
      console.log('🔔 Notification isRead:', notification.isRead);
      console.log('🔔 Current unread count before click:', unreadCount);
      console.log('🔔 Notification data:', JSON.stringify(notification, null, 2));
      
      // Check if this notification exists in the current notifications list
      const notificationExists = notifications.some(n => n.id === notification.id);
      console.log('🔍 Notification exists in current list:', notificationExists);
      
      if (!notificationExists) {
        console.log('⚠️ Notification not found in current list - likely an old notification');
        console.log('⚠️ Skipping mark as read for old notification');
        // Still navigate, but don't mark as read
        navigateToNotification(notification);
        return;
      }
      
      // Always mark as read locally first (immediate UI update)
      if (!notification.isRead) {
        const readAt = new Date().toISOString();
        
        // Store read status in localStorage for persistence
        // Use the Firestore document ID (notification.id) for localStorage
        localStorage.setItem(`notification_read_${notification.id}`, 'true');
        localStorage.setItem(`notification_readAt_${notification.id}`, readAt);
        console.log(`💾 Stored in localStorage: notification_read_${notification.id} = true`);
        console.log(`🔍 Notification ID being used: ${notification.id}`);
        
        // Update local state immediately for instant UI feedback
        setNotifications(prev => 
          prev.map(n => 
            n.id === notification.id 
              ? { ...n, isRead: true, readAt: readAt }
              : n
          )
        );
        
        // Update unread count immediately
        setUnreadCount(prev => {
          const newCount = Math.max(0, prev - 1);
          console.log(`🔢 Unread count updated: ${prev} → ${newCount}`);
          return newCount;
        });
        console.log('✅ Notification marked as read locally (immediate UI update + localStorage)');
        
        // Try to mark as read in Firestore (but don't let this block navigation)
        try {
          await vesselNotificationService.markAsRead(notification.id);
          console.log('✅ Notification marked as read in Firestore successfully');
        } catch (markAsReadError) {
          console.warn('⚠️ Could not mark notification as read in Firestore, but UI already updated:', markAsReadError.message);
          // UI is already updated, so continue with navigation
        }
      }

      // Navigate to the appropriate page
      navigateToNotification(notification);

      // Close dropdown
      setIsOpen(false);
    } catch (error) {
      console.error('❌ Error handling notification click:', error);
    }
  };

  // Mark all as read
  const handleMarkAllAsRead = async () => {
    try {
      const readAt = new Date().toISOString();
      
      // Store read status in localStorage for all notifications
      notifications.forEach(notification => {
        if (!notification.isRead) {
          localStorage.setItem(`notification_read_${notification.id}`, 'true');
          localStorage.setItem(`notification_readAt_${notification.id}`, readAt);
        }
      });
      
      // Update local state
      setNotifications(prev => 
        prev.map(n => ({ ...n, isRead: true, readAt: readAt }))
      );
      setUnreadCount(0);
      
      // Try to mark all as read in Firestore
      try {
        await vesselNotificationService.markAllAsRead(userId);
        console.log('✅ All notifications marked as read in Firestore');
      } catch (firestoreError) {
        console.warn('⚠️ Could not mark all notifications as read in Firestore, but UI updated:', firestoreError.message);
      }
      
      console.log('✅ All notifications marked as read locally');
    } catch (error) {
      console.error('❌ Error marking all as read:', error);
    }
  };

  // Toggle dropdown
  const toggleDropdown = () => {
    setIsOpen(!isOpen);
    if (!isOpen) {
      loadNotifications(); // Refresh when opening
    }
  };

  // Get notification icon based on type
  const getNotificationIcon = (notification) => {
    switch (notification.type) {
      case 'success':
        return 'fas fa-check-circle';
      case 'error':
        return 'fas fa-exclamation-circle';
      case 'warning':
        return 'fas fa-exclamation-triangle';
      case 'info':
      default:
        return 'fas fa-info-circle';
    }
  };

  // Get notification priority class
  const getPriorityClass = (priority) => {
    switch (priority) {
      case 'critical':
        return 'priority-critical';
      case 'high':
        return 'priority-high';
      case 'normal':
      default:
        return 'priority-normal';
    }
  };

  return (
    <div className={`notification-dropdown ${className}`} ref={dropdownRef}>
      {/* Notification Bell Button */}
      <button 
        className={`notification-bell ${isOpen ? 'active' : ''}`}
        onClick={toggleDropdown}
        title={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <i className="fas fa-bell"></i>
        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Content */}
      {isOpen && (
        <div className="notification-dropdown-content">
          {/* Header */}
          <div className="notification-header">
            <h3>Notifications</h3>
            {unreadCount > 0 && (
              <button 
                className="mark-all-read-btn"
                onClick={handleMarkAllAsRead}
                title="Mark all as read"
              >
                <i className="fas fa-check-double"></i>
                Mark all read
              </button>
            )}
          </div>

          {/* Loading State */}
          {loading && (
            <div className="notification-loading">
              <i className="fas fa-spinner fa-spin"></i>
              <span>Loading notifications...</span>
            </div>
          )}

          {/* Notifications List */}
          {!loading && (
            <div className="notification-list">
              {notifications.length > 0 ? (
                notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`notification-item ${getPriorityClass(notification.priority)} ${!notification.isRead ? 'unread' : ''} clickable`}
                    onClick={() => handleNotificationClick(notification)}
                    title="Click to view details"
                  >
                    <div className="notification-icon">
                      <i className={getNotificationIcon(notification)}></i>
                    </div>
                    <div className="notification-content">
                      <div className="notification-title">
                        {notification.title}
                      </div>
                      <div className="notification-message">
                        {notification.message}
                      </div>
                      <div className="notification-meta">
                        <span className="notification-time">
                          {formatNotificationTime(notification.timestamp)}
                        </span>
                        {notification.vesselName && (
                          <span className="notification-vessel">
                            • {notification.vesselName}
                          </span>
                        )}
                      </div>
                    </div>
                    {!notification.isRead && (
                      <div className="notification-unread-indicator"></div>
                    )}
                  </div>
                ))
              ) : (
                <div className="notification-empty">
                  <i className="fas fa-bell-slash"></i>
                  <p>No notifications yet</p>
                  <span>You'll be notified about vessel and document status updates</span>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="notification-footer">
              <button 
                className="view-all-notifications-btn"
                onClick={() => {
                  navigate('/notifications');
                  setIsOpen(false);
                }}
              >
                <i className="fas fa-list"></i>
                View All Notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationDropdown;
