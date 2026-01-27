import React, { useState } from 'react';
import { db } from '../firebase';
import { collection, getDocs, doc, deleteDoc, query, where } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { vesselNotificationService } from '../services/vesselNotificationService';
import archiveService from '../services/archiveService';
import loggingService from '../services/loggingService';
import { useAuth } from '../contexts/AuthContext';

const DeletePendingSubmissions = () => {
  const { user } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingCount, setPendingCount] = useState(null);

  const checkPendingCount = async () => {
    try {
      const vesselsRef = collection(db, 'vessels');
      const pendingQuery = query(vesselsRef, where('submissionStatus', '==', 'pending'));
      const snapshot = await getDocs(pendingQuery);
      
      // Get archived vessels to filter out archived ones
      const archivedSnapshot = await getDocs(collection(db, 'archivedVessels'));
      const archivedVesselIds = new Set();
      
      archivedSnapshot.docs.forEach(doc => {
        const data = doc.data();
        if (data.status === 'archived') {
          // Check both field names - declined vessels use originalVesselId, others use originalEntityId
          const originalId = data.originalEntityId || data.originalVesselId;
          if (originalId) {
            archivedVesselIds.add(originalId);
          }
        }
      });
      
      // Filter out archived vessels and drafts
      const nonArchivedPending = snapshot.docs.filter(doc => {
        const vesselData = doc.data();
        // Exclude drafts - they're work-in-progress, not submissions to review
        if (vesselData.isDraft) {
          return false;
        }
        return !archivedVesselIds.has(doc.id) && !vesselData.isSoftDeleted;
      });
      
      setPendingCount(nonArchivedPending.length);
    } catch (error) {
      console.error('Error checking pending count:', error);
      toast.error('Failed to check pending submissions count');
    }
  };

  const deleteAllPendingSubmissions = async () => {
    if (!user) {
      toast.error('You must be logged in to delete submissions');
      return;
    }

    if (!pendingCount) {
      await checkPendingCount();
      return;
    }

    const deletionReason = prompt(
      `Please provide a reason for deleting ALL ${pendingCount} pending submissions (optional):\n\n` +
      'This will archive all pending submissions and they can be recovered anytime.'
    );

    const confirmDelete = window.confirm(
      `Are you sure you want to archive ALL ${pendingCount} pending submissions?\n\n` +
      'This will move them to archive and they can be recovered anytime.'
    );

    if (!confirmDelete) {
      return;
    }

    setIsDeleting(true);
    
    try {
      console.log('🚀 Starting archival of pending submissions...');
      
      // Get all vessels with pending status
      const vesselsRef = collection(db, 'vessels');
      const pendingQuery = query(vesselsRef, where('submissionStatus', '==', 'pending'));
      const snapshot = await getDocs(pendingQuery);

      console.log(`📊 Found ${snapshot.size} pending submissions to archive`);

      if (snapshot.size === 0) {
        toast.info('No pending submissions found. Database is clean!');
        setPendingCount(0);
        setIsDeleting(false);
        return;
      }

      // Archive each pending submission
      const archivePromises = [];
      let archivedCount = 0;
      let totalNotificationsDeleted = 0;
      
      const adminInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };
      
      snapshot.forEach((docSnapshot) => {
        const vesselData = docSnapshot.data();
        const vesselId = docSnapshot.id;
        
        // Skip drafts - they're work-in-progress, not submissions to review
        if (vesselData.isDraft) {
          console.log(`🚫 Skipping draft vessel: ${vesselId} - ${vesselData.vesselName || 'Unknown'}`);
          return;
        }
        
        console.log(`🗑️ Archiving vessel: ${vesselId} - ${vesselData.vesselName || 'Unknown'}`);
        
        archivePromises.push(
          // First delete notifications for this vessel
          vesselNotificationService.deleteVesselNotifications(vesselId)
            .then((notificationsDeleted) => {
              totalNotificationsDeleted += notificationsDeleted;
              if (notificationsDeleted > 0) {
                console.log(`🗑️ Deleted ${notificationsDeleted} notifications for vessel ${vesselId}`);
              }
              
              // Then archive the vessel
              return archiveService.archiveEntity(
                'vessels',
                vesselId,
                vesselData,
                deletionReason || 'Bulk deletion of pending submissions',
                adminInfo,
                {
                  vesselName: vesselData.vesselName || 'Unknown',
                  imoNumber: vesselData.imoNumber || 'N/A',
                  companyOwner: vesselData.companyOwner || 'Unknown',
                  vesselType: vesselData.vesselType || 'Unknown'
                }
              );
            })
            .then(async () => {
              // Log vessel deletion to audit logs
              await loggingService.logAdminEvent(
                'VESSEL_DELETED',
                user.uid,
                user.email,
                'admin',
                `Bulk deleted pending vessel: ${vesselData.vesselName || 'Unknown'} (${vesselData.imoNumber || 'N/A'})`,
                {
                  vesselId: vesselId,
                  vesselName: vesselData.vesselName || 'Unknown',
                  imoNumber: vesselData.imoNumber || 'N/A',
                  companyOwner: vesselData.companyOwner || 'Unknown',
                  vesselType: vesselData.vesselType || 'Unknown',
                  deletionReason: deletionReason || 'Bulk deletion of pending submissions',
                  bulkDeletion: true
                }
              );
              
              archivedCount++;
              console.log(`✅ Archived ${archivedCount}/${snapshot.size}: ${vesselData.vesselName || 'Unknown'}`);
            })
            .catch((error) => {
              console.error(`❌ Failed to archive ${vesselData.vesselName || 'Unknown'}:`, error);
              throw error;
            })
        );
      });

      // Wait for all archival operations to complete
      console.log('⏳ Processing archival...');
      await Promise.all(archivePromises);

      console.log(`✅ Successfully archived ${snapshot.size} pending submissions!`);
      if (totalNotificationsDeleted > 0) {
        console.log(`🗑️ Also cleaned up ${totalNotificationsDeleted} associated notifications`);
        toast.success(`Successfully archived ${snapshot.size} pending submissions and ${totalNotificationsDeleted} notifications! Can be recovered anytime.`);
      } else {
        toast.success(`Successfully archived ${snapshot.size} pending submissions! Can be recovered anytime.`);
      }
      
      // Reset count and refresh page after a short delay
      setPendingCount(0);
      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (error) {
      console.error('❌ Error archiving pending submissions:', error);
      toast.error(`Error archiving submissions: ${error.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div style={{
      background: '#fff3cd',
      border: '1px solid #ffeaa7',
      borderRadius: '8px',
      padding: '16px',
      margin: '20px 0',
      textAlign: 'center'
    }}>
      <h3 style={{ color: '#856404', margin: '0 0 12px 0' }}>
        🗑️ Delete All Pending Submissions
      </h3>
      <p style={{ color: '#856404', margin: '0 0 16px 0' }}>
        This will permanently delete all vessel submissions with "pending" status from the database.
      </p>
      
      {pendingCount !== null && (
        <p style={{ 
          color: '#dc3545', 
          fontWeight: 'bold', 
          margin: '0 0 16px 0',
          fontSize: '18px'
        }}>
          Found {pendingCount} pending submissions
        </p>
      )}
      
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
        <button
          onClick={checkPendingCount}
          disabled={isDeleting}
          style={{
            background: '#17a2b8',
            color: 'white',
            border: 'none',
            padding: '10px 20px',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px'
          }}
        >
          Check Count
        </button>
        
        <button
          onClick={deleteAllPendingSubmissions}
          disabled={isDeleting || pendingCount === 0}
          style={{
            background: isDeleting ? '#6c757d' : '#dc3545',
            color: 'white',
            border: 'none',
            padding: '10px 20px',
            borderRadius: '6px',
            cursor: isDeleting ? 'not-allowed' : 'pointer',
            fontSize: '14px'
          }}
        >
          {isDeleting ? 'Deleting...' : 'Delete All Pending'}
        </button>
      </div>
      
      {isDeleting && (
        <div style={{ marginTop: '12px' }}>
          <div style={{
            width: '20px',
            height: '20px',
            border: '2px solid #f3f3f3',
            borderTop: '2px solid #dc3545',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto'
          }}></div>
          <p style={{ margin: '8px 0 0 0', color: '#856404' }}>
            Deleting submissions... Please wait.
          </p>
        </div>
      )}
      
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default DeletePendingSubmissions;

