import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import FileUploadModal from './FileUploadModal';
import ConnectionStatus from './ConnectionStatus';
import NotificationDropdown from './NotificationDropdown';
import { safeSessionStorageSet } from '../utils/storageUtils';
import { checkUserVesselExists } from '../utils/vesselRestrictions';
import VesselPolicyNotice from './VesselPolicyNotice';
import { realtimeNotificationService } from '../services/realtimeNotificationService';
import VesselApprovalService from '../services/vesselApprovalService';
import VesselApprovalProgress from './VesselApprovalProgress';
import '../style.css';
import '../styles/client-dashboard.css';

// Helper function to calculate time ago
const getTimeAgo = (date) => {
  const now = new Date();
  const diffTime = Math.abs(now - date);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const diffHours = Math.ceil(diffTime / (1000 * 60 * 60));
  const diffMinutes = Math.ceil(diffTime / (1000 * 60));

  if (diffDays > 1) {
    return `${diffDays} days ago`;
  } else if (diffHours > 1) {
    return `${diffHours} hours ago`;
  } else if (diffMinutes > 1) {
    return `${diffMinutes} minutes ago`;
  } else {
    return 'Just now';
  }
};

const ClientDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [userRole, setUserRole] = useState('');
  const [dashboardData, setDashboardData] = useState({
    totalVessels: 0,
    expiringSoon: 0,
    pendingApprovals: 0,
    approvedSubmissions: 0,
    declinedSubmissions: 0,
    recentActivity: [],
    hasDraft: false
  });
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [navigating, setNavigating] = useState(null);
  const [vesselRestriction, setVesselRestriction] = useState({
    hasVessel: false,
    vesselData: null,
    checked: false
  });
  const [showPolicyNotice, setShowPolicyNotice] = useState(false);
  const [vessels, setVessels] = useState([]);

  // Force refresh function
  const forceRefresh = useCallback(() => {
    console.log('Force refreshing dashboard data...');
    setLastRefresh(Date.now());
  }, []);

  // Consolidated dashboard data fetching function
  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (!user) return;
    
    try {
      if (isRefresh) {
        console.log('Refreshing dashboard data for user:', user.uid);
      } else {
        console.log('Fetching dashboard data for user:', user.uid);
      }
      
      // Fetch vessels with status tracking (owned by user)
      const vesselsQuery = query(collection(db, 'vessels'), where('userId', '==', user.uid));
      const vesselsSnapshot = await getDocs(vesselsQuery);
      let totalVessels = vesselsSnapshot.size;
      console.log(`${isRefresh ? 'Refresh - ' : ''}Found owned vessels:`, totalVessels);
      
      // Also fetch vessels that user has been granted access to
      const userDoc = await getDoc(doc(db, 'client', user.uid));
      let accessibleVessels = [];
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const vesselAccess = userData.vesselAccess || [];
        console.log(`${isRefresh ? 'Refresh - ' : ''}User vessel access:`, vesselAccess);
        
        // Fetch details for each accessible vessel
        for (const access of vesselAccess) {
          if (access.isActive && access.vesselId) {
            try {
              const vesselDoc = await getDoc(doc(db, 'vessels', access.vesselId));
              if (vesselDoc.exists()) {
                const vesselData = vesselDoc.data();
                accessibleVessels.push({
                  id: vesselDoc.id,
                  ...vesselData,
                  accessLevel: access.accessLevel,
                  grantedAt: access.grantedAt,
                  validUntil: access.validUntil,
                  isAccessGranted: true
                });
              }
            } catch (error) {
              console.error(`Error fetching accessible vessel${isRefresh ? ' in refresh' : ''}:`, access.vesselId, error);
            }
          }
        }
      }
      
      totalVessels += accessibleVessels.length;
      console.log(`${isRefresh ? 'Refresh - ' : ''}Found accessible vessels:`, accessibleVessels.length);
      console.log(`${isRefresh ? 'Refresh - ' : ''}Total vessels (owned + accessible):`, totalVessels);
      
      // Count vessel submissions by status
      let pendingVessels = 0;
      let approvedVessels = 0;
      let declinedVessels = 0;
      let expiringSoonCount = 0;
      const recentActivity = [];
      const allVessels = [];
      let hasDraft = false;
      
      vesselsSnapshot.forEach((doc) => {
        const vessel = doc.data();
        const vesselWithId = { id: doc.id, ...vessel };
        allVessels.push(vesselWithId);
        const status = vessel.submissionStatus || 'pending';
        console.log(`${isRefresh ? 'Refresh - ' : ''}Processing owned vessel:`, vessel.vesselName, 'Status:', status);
        
        // Check for drafts
        if (vessel.isDraft) {
          hasDraft = true;
        }
        
        switch (status) {
          case 'pending':
            pendingVessels++;
            break;
          case 'approved':
            approvedVessels++;
            break;
          case 'declined':
            declinedVessels++;
            break;
        }
        
        // Add to recent activity
        if (vessel.submittedAt) {
          const submittedDate = new Date(vessel.submittedAt);
          const timeAgo = getTimeAgo(submittedDate);
          recentActivity.push({
            type: status,
            vesselId: doc.id,
            vesselName: vessel.vesselName || 'Unknown',
            message: `Vessel "${vessel.vesselName || 'Unknown'}" ${status === 'pending' ? 'submitted for review' : status}`,
            time: timeAgo,
            date: submittedDate,
            submittedDate: vessel.submittedAt,
            lastUpdated: vessel.lastUpdated || vessel.submittedAt,
            isOwned: true
          });
        }

        // Check for expiring certificates (within 60 days)
        if (vessel.expiryCertificates) {
          vessel.expiryCertificates.forEach(cert => {
            if (cert.dateExpiry) {
              const expiryDate = new Date(cert.dateExpiry);
              const now = new Date();
              const daysUntilExpiry = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));
              
              // Count certificates expiring within 60 days
              if (daysUntilExpiry <= 60 && daysUntilExpiry > 0) {
                expiringSoonCount++;
              }
            }
          });
        }
      });
      
      // Process accessible vessels
      accessibleVessels.forEach((vessel) => {
        const status = vessel.submissionStatus || 'approved'; // Accessible vessels are typically approved
        console.log(`${isRefresh ? 'Refresh - ' : ''}Processing accessible vessel:`, vessel.vesselName, 'Status:', status, 'Access Level:', vessel.accessLevel);
        
        // Count accessible vessels as approved (since they're accessible)
        approvedVessels++;
        
        // Add to recent activity with access info
        const grantedDate = new Date(vessel.grantedAt);
        const timeAgo = getTimeAgo(grantedDate);
        recentActivity.push({
          type: 'access_granted',
          vesselId: vessel.id,
          vesselName: vessel.vesselName || 'Unknown',
          message: `Access granted to vessel "${vessel.vesselName || 'Unknown'}" (${vessel.accessLevel})`,
          time: timeAgo,
          date: grantedDate,
          submittedDate: vessel.grantedAt,
          lastUpdated: vessel.grantedAt,
          isAccessGranted: true,
          accessLevel: vessel.accessLevel
        });
      });
      
      // Sort recent activity by date (most recent first)
      recentActivity.sort((a, b) => b.date - a.date);
      
      // Fetch documents/certificates (handle permissions gracefully)
      let totalDocuments = 0;
      try {
        const documentsQuery = query(collection(db, 'certificates'), where('userId', '==', user.uid));
        const documentsSnapshot = await getDocs(documentsQuery);
        totalDocuments = documentsSnapshot.size;
      } catch (certificatesError) {
        console.warn(`Could not fetch certificates${isRefresh ? ' in refresh' : ''}:`, certificatesError);
        // Count certificates from vessel data instead
        totalDocuments = vesselsSnapshot.docs.reduce((count, doc) => {
          const vessel = doc.data();
          const certificates = vessel.certificates?.length || 0;
          const expiryCerts = vessel.expiryCertificates?.length || 0;
          const noExpiryCerts = vessel.noExpiryDocs?.length || 0;
          const vesselTotal = certificates + expiryCerts + noExpiryCerts;
          
          console.log(`📋 ${isRefresh ? 'REFRESH - ' : ''}Vessel ${vessel.vesselName || 'Unknown'} documents:`, {
            certificates,
            expiryCerts,
            noExpiryCerts,
            vesselTotal
          });
          
          return count + vesselTotal;
        }, 0);
        console.log(`📊 ${isRefresh ? 'REFRESH - ' : ''}Total documents calculated: ${totalDocuments}`);
      }
      
      // Add accessible vessels to the list
      const combinedVessels = [...allVessels, ...accessibleVessels];
      
      const finalData = {
        totalVessels,
        expiringSoon: expiringSoonCount,
        pendingApprovals: pendingVessels,
        approvedSubmissions: approvedVessels,
        declinedSubmissions: declinedVessels,
        recentActivity: recentActivity.slice(0, 5),
        hasDraft
      };
      
      console.log(`${isRefresh ? 'Dashboard data refreshed' : 'Setting dashboard data'}:`, finalData);
      setDashboardData(finalData);
      setVessels(combinedVessels);

      // Check vessel registration restrictions (only on initial load, not refresh)
      if (!isRefresh) {
        try {
          const vesselCheck = await checkUserVesselExists(user.uid);
          setVesselRestriction({
            ...vesselCheck,
            checked: true
          });
        } catch (error) {
          console.error('Error checking vessel restrictions:', error);
          setVesselRestriction({
            hasVessel: false,
            vesselData: null,
            checked: true
          });
        }
      }
    } catch (error) {
      console.error(`Error ${isRefresh ? 'refreshing' : 'fetching'} dashboard data:`, error);
    } finally {
      if (!isRefresh) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [user]);

  // Check for refresh trigger from URL params or localStorage
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const shouldRefresh = urlParams.get('refresh') === 'true' || localStorage.getItem('dashboardRefresh') === 'true';
    
    if (shouldRefresh) {
      console.log('Refresh trigger detected');
      localStorage.removeItem('dashboardRefresh');
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);
      forceRefresh();
    }
  }, [forceRefresh]);

  useEffect(() => {
    const fetchUserRole = async () => {
      if (user) {
        try {
          // First check the 'users' collection (for admin users)
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) {
            setUserRole(userDoc.data().role || 'admin');
            return;
          }
          
          // If not found in 'users', check the 'client' collection (for client users)
          const clientDoc = await getDoc(doc(db, 'client', user.uid));
          if (clientDoc.exists()) {
            setUserRole(clientDoc.data().role || 'client');
            return;
          }
          
          // If neither exists, set default role
          setUserRole(user.role || 'client');
        } catch (error) {
          console.error('Error fetching user role:', error);
          // Fallback to user.role from AuthContext
          setUserRole(user.role || 'client');
        }
      }
    };

    fetchUserRole();
  }, [user]);

  // Initialize real-time notification service
  useEffect(() => {
    if (user) {
      console.log('🔔 Initializing real-time notification service for user:', user.uid);
      
      const handleNotificationsUpdate = (notifications) => {
        console.log('📬 Real-time notifications updated:', notifications.length, 'notifications');
        // Force refresh dashboard data when new notifications arrive
        forceRefresh();
      };

      const handleNotificationError = (error) => {
        console.error('❌ Real-time notification error:', error);
      };

      // Initialize the service
      realtimeNotificationService.initialize(
        user.uid,
        handleNotificationsUpdate,
        handleNotificationError
      ).catch(error => {
        console.error('❌ Error initializing real-time notification service:', error);
      });

      // Cleanup on unmount
      return () => {
        console.log('🧹 Cleaning up real-time notification service');
        realtimeNotificationService.destroy();
      };
    }
  }, [user, forceRefresh]);

  useEffect(() => {
    if (refreshing) {
      console.log('Force refreshing dashboard data...');
    } else {
      setRefreshing(true);
    }
    fetchDashboardData(false);
  }, [user, lastRefresh, fetchDashboardData]);

  // Refresh dashboard data when user returns to the page
  useEffect(() => {
    const handleFocus = () => {
      console.log('Window focused, refreshing dashboard data');
      if (user) {
        // Delay to ensure any pending saves are complete
        setTimeout(() => {
          fetchDashboardData(true);
        }, 1000); // 1 second delay
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [user]);

  const handleSignOut = async () => {
    try {
      logout();
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const handleFileUpload = async (uploadData) => {
    console.log('🚀 Upload handler called!');
    console.log('Upload data received:', uploadData);
    
    try {
      // Basic file information
      const file = uploadData.file;
      const fileName = uploadData.fileName || file?.name;
      const fileType = uploadData.fileType || file?.type;
      const fileSize = uploadData.fileSize || file?.size;
      
      console.log('📁 File details:', { fileName, fileType, fileSize });
      
      // Check if this is an Excel file with processed data
      if (uploadData.processingResult && uploadData.processingResult.success) {
        console.log('📊 Excel file with processed data detected');
        
        // Store processed Excel data for VesselForm
        const uploadSessionData = {
          fileName: fileName,
          fileType: fileType,
          fileSize: fileSize,
          uploadTime: uploadData.uploadTime || new Date().toISOString(),
          processingMethod: 'excel_processing',
          isExcelFile: true,
          processingResult: uploadData.processingResult,
          formData: uploadData.formData,
          statistics: uploadData.statistics,
          // Store file metadata instead of the entire file to avoid localStorage quota issues
          fileMetadata: {
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified
          }
        };
        
        // Use safe storage utility to handle quota errors
        console.log('📦 Attempting to store Excel data in sessionStorage...');
        const stored = safeSessionStorageSet('uploadedFileData', uploadSessionData);
        console.log('📦 Storage result:', stored);
        
        if (!stored) {
          console.log('⚠️ Full data storage failed, trying minimal data...');
          // If full data couldn't be stored, try with minimal data
          const minimalData = {
            fileName: fileName,
            fileType: fileType,
            fileSize: fileSize,
            uploadTime: uploadData.uploadTime || new Date().toISOString(),
            processingMethod: 'excel_processing',
            isExcelFile: true,
            statistics: uploadData.statistics
          };
          const minimalStored = safeSessionStorageSet('uploadedFileData', minimalData);
          console.log('📦 Minimal storage result:', minimalStored);
          
          if (!minimalStored) {
            alert('File processed successfully, but some data couldn\'t be cached. You may need to re-enter some information.');
          }
        } else {
          console.log('✅ Excel data stored successfully in sessionStorage');
        }
        console.log('💾 Excel processing data stored in sessionStorage:', uploadSessionData);
        
        // Show success message with processing details
        const stats = uploadData.statistics;
        alert(`Excel file "${fileName}" processed successfully!\n\n` +
              `📊 Processing Results:\n` +
              `• Sheets processed: ${stats.sheetsProcessed}\n` +
              `• Data points extracted: ${stats.totalDataPoints}\n` +
              `• Vessel information: ${stats.mapping.vesselInformationFields} fields\n` +
              `• General particulars: ${stats.mapping.generalParticularsFields} fields\n` +
              `• Certificates: ${stats.mapping.certificatesCount} items\n` +
              `• Officers & Crew: ${stats.mapping.officersCrewCount} members\n\n` +
              `The vessel form will be auto-filled with this data.`);
        
      } else {
        // Handle non-Excel files or files without processing
        console.log('📄 Non-Excel file or processing failed');
        
        const uploadSessionData = {
          fileName: fileName,
          fileType: fileType,
          fileSize: fileSize,
          uploadTime: uploadData.uploadTime || new Date().toISOString(),
          processingMethod: 'basic_upload',
          isExcelFile: false
        };
        
        sessionStorage.setItem('uploadedFileData', JSON.stringify(uploadSessionData));
        console.log('💾 Basic file data stored in sessionStorage:', uploadSessionData);
        
        // Show success message
        alert(`File "${fileName}" uploaded successfully!\n\n` +
              `File type: ${fileType}\n` +
              `Size: ${(fileSize / 1024 / 1024).toFixed(2)} MB\n\n` +
              `You can now fill out the vessel form manually.`);
      }
      
      // Close modal and navigate to vessel form
      setShowUploadModal(false);
      navigate('/vessels/new');
      
    } catch (error) {
      console.error('❌ Error handling upload:', error);
      alert(`Error handling file: ${error.message}`);
      setShowUploadModal(false);
    }
  };

  const handleViewVessel = (vesselId) => {
    setNavigating(vesselId);
    console.log('Viewing vessel:', vesselId);
    navigate('/my-vessel');
  };

  const handleEditVessel = (vesselId) => {
    setNavigating(vesselId);
    console.log('Editing vessel:', vesselId);
    navigate(`/vessels/edit/${vesselId}`);
  };

  if (loading) {
    return (
      <div className="client-dashboard-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="client-dashboard-container">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <img src="/waveslogo.png" alt="Guardian Waves Logo" className="sidebar-logo" />
          <h3>Guardian Waves</h3>
        </div>
        
        <nav className="sidebar-nav">
          <ul>
            <li className="nav-item active">
              <i className="fas fa-home"></i>
              <span>Dashboard</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/my-vessel')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-ship"></i>
              <span>My Vessel</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/request-vessel-access')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-hand-paper"></i>
              <span>Request Vessel Access</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/audit-logs')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-history"></i>
              <span>Activity Log</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/departure-log')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-clipboard-list"></i>
              <span>Departure Log</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/client-archive-records')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-trash"></i>
              <span>Trash</span>
            </li>
          </ul>
        </nav>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Top Navigation Bar */}
        <div className="top-nav">
          <div className="nav-actions">
            {/* Notifications Dropdown */}
            <NotificationDropdown 
              userId={user?.uid}
              className="dashboard-notifications"
            />

            {/* Profile Dropdown */}
            <div className="profile-dropdown">
              <button 
                className="profile-trigger"
                onClick={() => setShowProfileMenu(!showProfileMenu)}
              >
                {user?.photoURL ? (
                  <img 
                    src={user.photoURL} 
                    alt="Profile" 
                    className="profile-photo"
                  />
                ) : (
                  <div className="profile-initial">
                    {user?.displayName?.charAt(0) || user?.email?.charAt(0)}
                  </div>
                )}
                <span className="profile-name">
                  {user?.displayName || user?.email?.split('@')[0]}
                </span>
                <i className={`fas fa-chevron-${showProfileMenu ? 'up' : 'down'}`}></i>
              </button>

              {showProfileMenu && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">
                    <div className="user-info">
                      <h3>{user?.displayName || user?.email?.split('@')[0]}</h3>
                      <p className="user-email">{user?.email}</p>
                      <span className="user-role">{userRole}</span>
                    </div>
                  </div>
                  <div className="dropdown-items">
                    <a href="/profile" className="dropdown-item">
                      <i className="fas fa-user"></i>
                      Edit Profile
                    </a>
                    <button onClick={handleSignOut} className="dropdown-item">
                      <i className="fas fa-sign-out-alt"></i>
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dashboard Content */}
        <div className="client-dashboard-content">
          {/* Welcome Header */}
          <div className="dashboard-header">
            <div className="header-content">
              <h1>Welcome back, {user?.displayName?.split(' ')[0] || user?.email?.split('@')[0]}!</h1>
              <p className="dashboard-subtitle">Manage your maritime compliance efficiently with GuardianWaves.</p>
            </div>
            <div className="header-status">
              <ConnectionStatus className="dashboard-connection-status" />
              {refreshing && (
                <div className="refresh-indicator">
                  <i className="fas fa-sync fa-spin"></i>
                  <span>Updating data...</span>
                </div>
              )}
            </div>
          </div>


          {/* Quick Actions Section */}
          <div className="quick-actions-section">
            <h2>Quick Actions</h2>
            <div className="quick-actions-grid">
              
              {/* Add New Vessel Card */}
              <div 
                id="vessel-registered-card"
                className={`action-card ${(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'primary-card' : 'primary-card'}`}
              >
                <div className="card-icon">
                  <i className={(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'fas fa-eye' : 'fas fa-plus-circle'}></i>
                </div>
                <div className="card-content">
                  <h3>{(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'View My Vessel' : 'Add New Vessel'}</h3>
                  <p>
                    {(vesselRestriction.hasVessel || dashboardData.totalVessels > 0)
                      ? 'View and manage your vessel information and documents'
                      : 'Register a new vessel and submit for compliance review'
                    }
                  </p>
                  {(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? (
                    <div className="vessel-info">
                      {vesselRestriction.hasVessel ? (
                        <>
                          <p><strong>Your Vessel:</strong> {vesselRestriction.vesselData?.vesselName}</p>
                          <p><strong>Status:</strong> {vesselRestriction.vesselData?.submissionStatus || 'Pending'}</p>
                        </>
                      ) : (
                        <p><strong>Accessible Vessels:</strong> {dashboardData.totalVessels} vessel(s)</p>
                      )}
                    </div>
                  ) : null}
                  <button 
                    className={`action-btn ${(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'primary' : 'primary'}`}
                    onClick={() => (vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? navigate('/my-vessel') : navigate('/vessels/new')}
                    disabled={false}
                  >
                    <i className={(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'fas fa-eye' : 'fas fa-ship'}></i>
                    {(vesselRestriction.hasVessel || dashboardData.totalVessels > 0) ? 'View My Vessel' : 'Start Registration'}
                  </button>
                </div>
              </div>

              {/* Upload Documents Card */}
              <div className="action-card secondary-card">
                <div className="card-icon">
                  <i className="fas fa-cloud-upload-alt"></i>
                </div>
                <div className="card-content">
                  <h3>Upload Shipping Company</h3>
                  <p>Upload certificates, forms, and other required documents</p>
                  <button 
                    className="action-btn secondary"
                    onClick={() => setShowUploadModal(true)}
                  >
                    <i className="fas fa-upload"></i>
                    Upload Files
                  </button>
                </div>
              </div>

              {/* Continue Draft Card - Only show if draft exists */}
              {dashboardData.hasDraft && (
                <div className="action-card accent-card">
                  <div className="card-icon">
                    <i className="fas fa-edit"></i>
                  </div>
                  <div className="card-content">
                    <h3>Continue Draft</h3>
                    <p>Complete your saved vessel registration draft</p>
                    <button 
                      className="action-btn accent"
                      onClick={() => navigate('/vessels')}
                    >
                      <i className="fas fa-arrow-right"></i>
                      Continue Editing
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* My Submissions Table */}
          <div className="submissions-section">
            <div className="section-header">
              <h2>📋 My Submissions</h2>
              <button 
                className="view-all-btn"
                onClick={() => navigate('/my-vessel')}
                title="View your vessel information"
              >
                View All
              </button>
            </div>
            
            <div className="submissions-table-wrapper">
              <table className="submissions-table">
                <thead>
                  <tr>
                    <th>Vessel Name</th>
                    <th>Status</th>
                    <th>Submitted On</th>
                    <th>Last Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboardData.recentActivity.length > 0 ? (
                    dashboardData.recentActivity.slice(0, 3).map((activity, index) => {
                      const vesselName = activity.vesselName || 'Unknown Vessel';
                      let submittedDate = 'N/A';
                      if (activity.type === 'access_granted') {
                        // For accessible vessels, show when access was granted
                        submittedDate = activity.submittedDate ? new Date(activity.submittedDate).toLocaleDateString() : 'N/A';
                      } else {
                        // For owned vessels, show when they were submitted
                        submittedDate = activity.submittedDate ? new Date(activity.submittedDate).toLocaleDateString() : 'N/A';
                      }
                      
                      // Show the appropriate date based on the activity type
                      let lastUpdated = 'N/A';
                      if (activity.type === 'approved' || activity.type === 'declined') {
                        // For approved/declined vessels, show the review date
                        lastUpdated = activity.reviewedAt ? 
                          new Date(activity.reviewedAt).toLocaleDateString() : 
                          (activity.statusChangedAt ? new Date(activity.statusChangedAt).toLocaleDateString() : 'N/A');
                      } else if (activity.type === 'access_granted') {
                        // For accessible vessels, show when access was granted
                        lastUpdated = activity.date ? new Date(activity.date).toLocaleDateString() : 'N/A';
                      } else {
                        // For pending vessels, show last updated or submitted date
                        lastUpdated = activity.lastUpdated ? new Date(activity.lastUpdated).toLocaleDateString() : 'N/A';
                      }
                      
                      return (
                        <tr key={activity.vesselId || index}>
                          <td>
                            <div className="vessel-name">
                              {vesselName}
                            </div>
                          </td>
                          <td>
                            <span className={`status-badge ${activity.type}`}>
                              {activity.type === 'pending' && (() => {
                                // Try to get approval status if available
                                const vesselData = activity.vesselData || {};
                                const approvalStatus = VesselApprovalService.getStatusDisplay(vesselData);
                                if (vesselData.approvalStep !== undefined) {
                                  return `${approvalStatus.icon} ${approvalStatus.name}`;
                                }
                                return '⏳ Pending';
                              })()}
                              {activity.type === 'approved' && '✅ Approved'}
                              {activity.type === 'declined' && '❌ Declined'}
                              {activity.type === 'access_granted' && `🔑 Access Granted (${activity.accessLevel})`}
                            </span>
                          </td>
                          <td>{submittedDate}</td>
                          <td>{lastUpdated}</td>
                          <td>
                            <div className="action-buttons">
                              <button 
                                className={`btn-view ${navigating === activity.vesselId ? 'loading' : ''}`}
                                onClick={() => handleViewVessel(activity.vesselId)}
                                title="View vessel details"
                                disabled={navigating === activity.vesselId}
                              >
                                {navigating === activity.vesselId ? (
                                  <i className="fas fa-spinner fa-spin"></i>
                                ) : (
                                  <i className="fas fa-eye"></i>
                                )}
                                View
                              </button>
                              {(activity.type === 'pending' || activity.type === 'access_granted') && (
                                <button 
                                  className={`btn-edit ${navigating === activity.vesselId ? 'loading' : ''}`}
                                  onClick={() => handleEditVessel(activity.vesselId)}
                                  title="Edit vessel information"
                                  disabled={navigating === activity.vesselId}
                                >
                                  {navigating === activity.vesselId ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-edit"></i>
                                  )}
                                  Update
                                </button>
                              )}
                              {activity.type === 'approved' && (
                                <button 
                                  className={`btn-edit ${navigating === activity.vesselId ? 'loading' : ''}`}
                                  onClick={() => handleEditVessel(activity.vesselId)}
                                  title="Update vessel information"
                                  disabled={navigating === activity.vesselId}
                                >
                                  {navigating === activity.vesselId ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-edit"></i>
                                  )}
                                  Update
                                </button>
                              )}
                              {activity.type === 'declined' && (
                                <button 
                                  className={`btn-resubmit ${navigating === activity.vesselId ? 'loading' : ''}`}
                                  onClick={() => handleEditVessel(activity.vesselId)}
                                  title="Edit and resubmit vessel"
                                  disabled={navigating === activity.vesselId}
                                >
                                  {navigating === activity.vesselId ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-redo"></i>
                                  )}
                                  Resubmit
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="5" className="no-data">
                        <div className="no-submissions">
                          <i className="fas fa-ship"></i>
                          <p>No vessel submissions yet</p>
                          <span>Start by adding your first vessel above.</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Approval Status - Moved from vessel info */}
          {(() => {
            // Find the most relevant vessel for approval status
            // Priority: pending vessels with approvalStep, then pending vessels, then vessels with approvalStep
            const pendingVesselWithStep = vessels.find(v => v.submissionStatus === 'pending' && v.approvalStep !== undefined);
            const pendingVessel = pendingVesselWithStep || vessels.find(v => v.submissionStatus === 'pending');
            const vesselWithApprovalStep = pendingVessel || vessels.find(v => v.approvalStep !== undefined);
            
            return vesselWithApprovalStep ? (
              <div className="approval-status-section">
                <div className="section-header">
                  <h2>📋 Approval Status</h2>
                </div>
                <VesselApprovalProgress 
                  vesselData={vesselWithApprovalStep} 
                  showDetails={true} 
                />
              </div>
            ) : null;
          })()}

        </div>
      </div>

      {/* File Upload Modal */}
      <FileUploadModal 
        isOpen={showUploadModal} 
        onClose={() => {
          console.log('📤 FileUploadModal closed');
          setShowUploadModal(false);
        }} 
        onFileUpload={(file) => {
          console.log('📥 FileUploadModal calling handleFileUpload with:', file);
          handleFileUpload(file);
        }}
      />

      {/* Vessel Policy Notice */}
      <VesselPolicyNotice 
        show={showPolicyNotice}
        onClose={() => setShowPolicyNotice(false)}
      />
    </div>
  );
};

export default ClientDashboard;