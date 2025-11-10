import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import FileUploadModal from './FileUploadModal';
// Removed complex file processing imports - ready for new approach
import { safeSessionStorageSet } from '../utils/storageUtils';
import { checkUserVesselExists } from '../utils/vesselRestrictions';
import '../style.css';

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

const Dashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [userRole, setUserRole] = useState('');
  const [dashboardData, setDashboardData] = useState({
    totalVessels: 0,
    totalDocuments: 0,
    pendingApprovals: 0,
    approvedSubmissions: 0,
    declinedSubmissions: 0,
    recentActivity: []
  });
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [vesselRestriction, setVesselRestriction] = useState({
    hasVessel: false,
    vesselData: null,
    checked: false
  });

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

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (user) {
        try {
          setLoading(true);
          
          // Fetch vessels with status tracking
          const vesselsQuery = query(collection(db, 'vessels'), where('userId', '==', user.uid));
          const vesselsSnapshot = await getDocs(vesselsQuery);
          const totalVessels = vesselsSnapshot.size;
          
          // Count vessel submissions by status
          let pendingVessels = 0;
          let approvedVessels = 0;
          let declinedVessels = 0;
          const recentActivity = [];
          
          vesselsSnapshot.forEach((doc) => {
            const vessel = doc.data();
            const status = vessel.submissionStatus || 'pending';
            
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
                message: `Vessel "${vessel.vesselName || 'Unknown'}" ${status === 'pending' ? 'submitted for review' : status}`,
                time: timeAgo,
                date: submittedDate
              });
            }
          });
          
          // Sort recent activity by date (most recent first)
          recentActivity.sort((a, b) => b.date - a.date);
          
          // Fetch documents/certificates
          const documentsQuery = query(collection(db, 'certificates'), where('userId', '==', user.uid));
          const documentsSnapshot = await getDocs(documentsQuery);
          const totalDocuments = documentsSnapshot.size;
          
          setDashboardData({
            totalVessels,
            totalDocuments,
            pendingApprovals: pendingVessels,
            approvedSubmissions: approvedVessels,
            declinedSubmissions: declinedVessels,
            recentActivity: recentActivity.slice(0, 5) // Show only latest 5 activities
          });

          // Check vessel registration restrictions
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
        } catch (error) {
          console.error('Error fetching dashboard data:', error);
        } finally {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();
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
        const stored = safeSessionStorageSet('uploadedFileData', uploadSessionData);
        if (!stored) {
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
          if (!minimalStored) {
            alert('File processed successfully, but some data couldn\'t be cached. You may need to re-enter some information.');
          }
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

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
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
            <li className="nav-item">
              <i className="fas fa-file"></i>
              <span>Shipping Company</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/vessels')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-ship"></i>
              <span>Vessel Information</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/vessel-accounts')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-users"></i>
              <span>Client Accounts</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/system-logs')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-history"></i>
              <span>System Logs</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/audit-logs')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-clipboard-list"></i>
              <span>Audit Logs</span>
            </li>
            <li className="nav-item">
              <i className="fas fa-archive"></i>
              <span>Archive Records</span>
            </li>
            {userRole === 'Admin' && (
              <li 
                className="nav-item"
                onClick={() => navigate('/admin/review')}
                style={{ cursor: 'pointer' }}
              >
                <i className="fas fa-users-cog"></i>
                <span>Admin Review</span>
              </li>
            )}
          </ul>
        </nav>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Top Navigation Bar */}
        <div className="top-nav">
          <div className="top-nav-spacer"></div>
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

        {/* NEW Professional Dashboard Content */}
        <div className="dashboard-content">
          {/* Welcome Header */}
          <div className="dashboard-header">
            <h1>Welcome back, {user?.displayName?.split(' ')[0] || user?.email?.split('@')[0]}!</h1>
            <p className="dashboard-subtitle">Here's what's happening with your maritime compliance today.</p>
          </div>

          {/* Main Dashboard Cards */}
          <div className="dashboard-cards">
            
            {/* 1. Vessel Management Card */}
            <div className="dashboard-card vessel-card">
              <div className="card-header">
                <div className="card-icon vessel-icon">
                  <i className="fas fa-ship"></i>
                </div>
                <div className="card-title">
                  <h3>Vessel Management</h3>
                  <p>Manage your registered vessels</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-number">{dashboardData.totalVessels}</div>
                <div className="stat-label">Registered Vessels</div>
              </div>
              
              <div className="card-actions">
                <button 
                  className={vesselRestriction.hasVessel ? 'btn-disabled' : 'btn-primary'}
                  onClick={() => vesselRestriction.hasVessel ? null : navigate('/vessels/new')}
                  disabled={vesselRestriction.hasVessel}
                  title={vesselRestriction.hasVessel ? 'You can only register one vessel per account' : 'Register a new vessel'}
                >
                  <i className={vesselRestriction.hasVessel ? 'fas fa-check' : 'fas fa-plus'}></i>
                  {vesselRestriction.hasVessel ? 'Vessel Registered' : 'Add New Vessel'}
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => navigate('/vessels')}
                >
                  <i className="fas fa-list"></i>
                  View All Vessels
                </button>
              </div>
            </div>

            {/* 2. Document Upload & Tracking Card */}
            <div className="dashboard-card document-card">
              <div className="card-header">
                <div className="card-icon document-icon">
                  <i className="fas fa-file-alt"></i>
                </div>
                <div className="card-title">
                  <h3>Document Upload & Tracking</h3>
                  <p>Upload and track your certificates</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-number">{dashboardData.totalDocuments}</div>
                <div className="stat-label">
                  Uploaded Shipping Company 
                  {dashboardData.pendingApprovals > 0 && (
                    <span className="pending-badge">({dashboardData.pendingApprovals} Pending)</span>
                  )}
                </div>
              </div>
              
              <div className="card-actions">
                <button 
                  className="btn-primary"
                  onClick={() => setShowUploadModal(true)}
                >
                  <i className="fas fa-upload"></i>
                  Upload File
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => navigate('/documents')}
                >
                  <i className="fas fa-folder-open"></i>
                  View Shipping Company
                </button>
              </div>
            </div>

            {/* 3. Submission Status & Notifications Card */}
            <div className="dashboard-card status-card">
              <div className="card-header">
                <div className="card-icon status-icon">
                  <i className="fas fa-bell"></i>
                </div>
                <div className="card-title">
                  <h3>Submission Status</h3>
                  <p>Track your submission progress</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-number">{dashboardData.approvedSubmissions + dashboardData.pendingApprovals + dashboardData.declinedSubmissions}</div>
                <div className="stat-label">Total Submissions</div>
              </div>
              
              <div className="status-summary">
                <div className="status-item approved">
                  <i className="fas fa-check-circle"></i>
                  <span className="status-count">{dashboardData.approvedSubmissions}</span>
                  <span className="status-label">Approved</span>
                </div>
                
                <div className="status-item pending">
                  <i className="fas fa-clock"></i>
                  <span className="status-count">{dashboardData.pendingApprovals}</span>
                  <span className="status-label">Pending</span>
                </div>
                
                <div className="status-item declined">
                  <i className="fas fa-times-circle"></i>
                  <span className="status-count">{dashboardData.declinedSubmissions}</span>
                  <span className="status-label">Declined</span>
                </div>
              </div>
              
              <div className="card-actions">
                <button 
                  className="btn-primary"
                  onClick={() => navigate('/status')}
                >
                  <i className="fas fa-list-check"></i>
                  View All Status
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => navigate('/support')}
                >
                  <i className="fas fa-headset"></i>
                  Contact Support
                </button>
              </div>
            </div>
          </div>

          {/* Recent Activity Section */}
          <div className="recent-activity-section">
            <div className="section-header">
            <h2>Recent Activity</h2>
              <button 
                className="view-all-btn"
                onClick={() => navigate('/status')}
              >
                View All
              </button>
            </div>
            
            <div className="activity-list">
              {dashboardData.recentActivity.length > 0 ? (
                dashboardData.recentActivity.map((activity, index) => (
                  <div key={index} className={`activity-item ${activity.type}`}>
                    <div className="activity-icon">
                      {activity.type === 'approved' && <i className="fas fa-check-circle"></i>}
                      {activity.type === 'pending' && <i className="fas fa-clock"></i>}
                      {activity.type === 'uploaded' && <i className="fas fa-upload"></i>}
                    </div>
                    <div className="activity-content">
                      <p className="activity-message">{activity.message}</p>
                      <span className="activity-time">{activity.time}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="no-activity">
                  <i className="fas fa-inbox"></i>
            <p>No recent activity</p>
                  <span>Your activity will appear here once you start using the platform.</span>
                </div>
              )}
            </div>
          </div>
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
    </div>
  );
};

export default Dashboard; 