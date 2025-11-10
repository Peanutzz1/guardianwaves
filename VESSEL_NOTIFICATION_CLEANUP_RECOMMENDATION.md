# Enhanced Vessel Notification Cleanup System

## 🎯 **Current Implementation Analysis**

The system already has basic notification cleanup:
```javascript
// From VesselList.js
const deletedNotificationsCount = await vesselNotificationService.deleteVesselNotifications(id);
```

## 🔧 **Recommended Enhancements**

### **1. Enhanced Cleanup with Detailed Logging**

```javascript
// Enhanced vessel deletion with notification cleanup
const handleVesselDeletion = async (vesselId, vesselName) => {
  try {
    console.log(`🗑️ Starting vessel deletion process for: ${vesselName} (${vesselId})`);
    
    // Step 1: Get notification count before deletion
    const notificationsBefore = await vesselNotificationService.getVesselNotificationCount(vesselId);
    console.log(`📊 Found ${notificationsBefore} notifications for vessel ${vesselName}`);
    
    // Step 2: Delete vessel notifications
    const deletedCount = await vesselNotificationService.deleteVesselNotifications(vesselId);
    
    // Step 3: Log detailed results
    if (deletedCount > 0) {
      console.log(`✅ Successfully deleted ${deletedCount} notifications for vessel ${vesselName}`);
      
      // Optional: Send cleanup notification to admins
      await createVesselDeletionNotification(vesselName, deletedCount);
    } else {
      console.log(`ℹ️ No notifications found for vessel ${vesselName}`);
    }
    
    // Step 4: Archive the vessel
    await archiveService.archiveEntity(/* ... */);
    
    return { success: true, notificationsDeleted: deletedCount };
  } catch (error) {
    console.error(`❌ Error during vessel deletion cleanup:`, error);
    throw error;
  }
};
```

### **2. Notification Types to Clean Up**

```javascript
// Notification types that should be deleted when vessel is deleted
const VESSEL_RELATED_NOTIFICATION_TYPES = [
  // Vessel Status
  'Vessel Approved',
  'Vessel Declined', 
  'Vessel Submitted',
  'Vessel Status Updated',
  
  // Certificate Related
  'Certificate Expired',
  'Certificate Expiring Soon',
  'Certificate RENEWED',
  'Certificate UPDATED',
  'Expired Certificate RENEWED',
  
  // Document Related
  'Document Approved',
  'Document Rejected',
  'Missing Documentation',
  'Documents Approved',
  'Documents Rejected',
  
  // Admin Notifications
  'New Vessel Submission',
  'Vessel Resubmission'
];
```

### **3. Enhanced Cleanup Service**

```javascript
// Enhanced vessel notification service
class EnhancedVesselNotificationService extends VesselNotificationService {
  
  /**
   * Get count of notifications for a vessel (before deletion)
   */
  async getVesselNotificationCount(vesselId) {
    try {
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('vesselId', '==', vesselId)
      );
      
      const snapshot = await getDocs(notificationsQuery);
      return snapshot.size;
    } catch (error) {
      console.error(`❌ Error getting notification count for vessel ${vesselId}:`, error);
      return 0;
    }
  }
  
  /**
   * Delete notifications with detailed logging
   */
  async deleteVesselNotificationsWithLogging(vesselId, vesselName) {
    try {
      console.log(`🗑️ Starting notification cleanup for vessel: ${vesselName} (${vesselId})`);
      
      const notificationsQuery = query(
        collection(db, this.collectionName),
        where('vesselId', '==', vesselId)
      );
      
      const snapshot = await getDocs(notificationsQuery);
      
      if (snapshot.empty) {
        console.log(`ℹ️ No notifications found for vessel ${vesselName}`);
        return { deleted: 0, types: [] };
      }
      
      const notificationTypes = new Set();
      const deletePromises = snapshot.docs.map(doc => {
        const notificationData = doc.data();
        notificationTypes.add(notificationData.title || 'Unknown');
        
        console.log(`🗑️ Deleting notification: ${notificationData.title} (${doc.id})`);
        return doc.ref.delete();
      });
      
      await Promise.all(deletePromises);
      
      const result = {
        deleted: snapshot.docs.length,
        types: Array.from(notificationTypes),
        vesselName: vesselName
      };
      
      console.log(`✅ Deleted ${result.deleted} notifications for vessel ${vesselName}:`, result.types);
      return result;
      
    } catch (error) {
      console.error(`❌ Error deleting notifications for vessel ${vesselId}:`, error);
      return { deleted: 0, types: [], error: error.message };
    }
  }
}
```

### **4. Admin Notification for Cleanup**

```javascript
// Create notification about vessel deletion cleanup
const createVesselDeletionNotification = async (vesselName, notificationsDeleted) => {
  const cleanupNotification = {
    id: `cleanup_${Date.now()}`,
    userId: 'admin', // Send to all admins
    type: 'info',
    title: '🗑️ Vessel Deleted - Notifications Cleaned',
    message: `Vessel "${vesselName}" has been deleted. ${notificationsDeleted} related notifications were automatically cleaned up.`,
    timestamp: new Date().toISOString(),
    isRead: false,
    priority: 'normal',
    actionType: 'cleanup',
    vesselName: vesselName,
    notificationsDeleted: notificationsDeleted
  };
  
  // Send to all admin users
  await sendAdminNotification(cleanupNotification);
};
```

## 📊 **Cleanup Statistics**

### **What Gets Deleted**
- ✅ **Vessel Status Notifications** (Approved, Declined, Submitted)
- ✅ **Certificate Notifications** (Expired, Expiring, Renewed)
- ✅ **Document Notifications** (Approved, Rejected, Missing)
- ✅ **Admin Notifications** (New Submission, Resubmission)
- ✅ **Navigation Data** (Prevents broken links)

### **What Gets Preserved**
- ✅ **Audit Logs** (In archive service)
- ✅ **Vessel Data** (In archive for 30 days)
- ✅ **User Activity History** (In user profiles)
- ✅ **System Logs** (For debugging)

## 🎯 **Benefits of This Approach**

1. **Clean Data**: No orphaned notifications
2. **Better UX**: Users don't see notifications for deleted vessels
3. **Storage Efficiency**: Reduces database size
4. **Audit Trail**: Cleanup is logged and tracked
5. **Recovery Support**: Vessel can be restored without notification conflicts

## ⚠️ **Important Considerations**

### **Recovery Scenario**
If a vessel is restored from archive:
- ✅ **Vessel data** is restored
- ✅ **New notifications** can be created
- ✅ **No conflicts** with old notifications (they're gone)
- ✅ **Clean slate** for the restored vessel

### **Admin Visibility**
- ✅ **Cleanup notification** sent to admins
- ✅ **Detailed logging** of what was deleted
- ✅ **Count tracking** for audit purposes

## 🚀 **Implementation Priority**

**HIGH PRIORITY** - This should be implemented because:
1. **Data Integrity**: Prevents orphaned notifications
2. **User Experience**: Avoids confusion
3. **System Performance**: Reduces database bloat
4. **Compliance**: Clean data management

---

**Recommendation: DELETE vessel-related notifications when vessels are deleted. The current system already does this correctly, but could be enhanced with better logging and admin notifications.**
