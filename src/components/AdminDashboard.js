import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, query, getDocs, doc, getDoc, orderBy } from 'firebase/firestore';
import NotificationDropdown from './NotificationDropdown';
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

const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showRecentTable, setShowRecentTable] = useState(false);
  const [userRole, setUserRole] = useState('');
  const [recentSubmissions, setRecentSubmissions] = useState([]);
  const [showScrollUp, setShowScrollUp] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const sidebarNavRef = useRef(null);
  const [dashboardData, setDashboardData] = useState({
    totalVessels: 0,
    totalDocuments: 0,
    pendingApprovals: 0,
    approvedSubmissions: 0,
    declinedSubmissions: 0,
    totalApprovedVessels: 0,
    totalShippingCompanies: 0, // Will be fetched from database
    recentActivity: []
  });
  const [loading, setLoading] = useState(true);

  // Function to fetch client email from userId
  const fetchClientEmail = async (userId) => {
    if (!userId) return 'Unknown';
    
    try {
      // First try to get from 'client' collection
      const clientDoc = await getDoc(doc(db, 'client', userId));
      if (clientDoc.exists()) {
        return clientDoc.data().email || 'Unknown';
      }
      
      // If not found in client collection, try 'users' collection
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        return userDoc.data().email || 'Unknown';
      }
      
      return 'Unknown';
    } catch (error) {
      console.error('Error fetching client email:', error);
      return 'Unknown';
    }
  };

  useEffect(() => {
    const fetchUserRole = async () => {
      if (user) {
        try {
          // Use custom auth user data directly
          setUserRole(user.role || 'Admin');
        } catch (error) {
          console.error('Error fetching user role:', error);
        }
      }
    };

    fetchUserRole();
  }, [user]);

  // Function to fetch dashboard data
  const fetchDashboardData = async () => {
    if (user) {
      try {
        setLoading(true);
        
        // Debug: Check user role first
        console.log('🔍 Admin Dashboard Debug:');
        console.log('Current user:', user.uid, user.email);
        console.log('User role from custom auth:', user.role);
        
        // Fetch all vessels for admin view
        console.log('📡 Fetching vessels...');
        const vesselsQuery = query(collection(db, 'vessels'));
        const vesselsSnapshot = await getDocs(vesselsQuery);
        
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
        
        console.log('📊 AdminDashboard - Archived vessel IDs:', Array.from(archivedVesselIds));
        
        // Filter out archived vessels
        const nonArchivedVessels = vesselsSnapshot.docs.filter(doc => {
          return !archivedVesselIds.has(doc.id) && !doc.data().isSoftDeleted;
        });
        
        const totalVessels = nonArchivedVessels.length;
        console.log('Total vessels found (excluding archived):', totalVessels);
        
        // Count vessel submissions by status and organize data
        let pendingVessels = 0;
        let approvedVessels = 0;
        let declinedVessels = 0;
        const recentActivity = [];
        const pendingSubs = [];
        const recentSubs = [];
        
        nonArchivedVessels.forEach((doc) => {
          const vessel = doc.data();
          const status = vessel.submissionStatus || 'pending';
          const vesselData = {
            id: doc.id,
            ...vessel
          };
          
          // Debug: Log each vessel found
          console.log('Vessel found:', {
            id: doc.id,
            vesselName: vessel.vesselName,
            status: status,
            isDraft: vessel.isDraft,
            userId: vessel.userId,
            submittedAt: vessel.submittedAt,
            allFields: Object.keys(vessel) // Log all fields to debug
          });
          
          // Exclude drafts - they're work-in-progress, not submissions to review
          if (vessel.isDraft) {
            console.log(`🚫 Excluding draft vessel from counts: ${vessel.vesselName} (${doc.id})`);
            return; // Skip this vessel
          }
          
          // Make status check case-insensitive
          const normalizedStatus = status.toLowerCase();
          switch (normalizedStatus) {
            case 'pending':
              pendingVessels++;
              pendingSubs.push(vesselData);
              break;
            case 'approved':
              approvedVessels++;
              break;
            case 'declined':
              declinedVessels++;
              break;
            default:
              console.warn('Unknown vessel status:', status, 'for vessel:', vessel.vesselName);
              // Treat unknown status as pending
              pendingVessels++;
              pendingSubs.push(vesselData);
              break;
          }
          
          // Add to recent activity and recent submissions (last 7 days)
          if (vessel.submittedAt) {
            const submittedDate = new Date(vessel.submittedAt);
            const timeAgo = getTimeAgo(submittedDate);
            const daysSinceSubmission = Math.ceil((new Date() - submittedDate) / (1000 * 60 * 60 * 24));
            
            recentActivity.push({
              type: status,
              message: `Vessel "${vessel.vesselName || 'Unknown'}" ${status === 'pending' ? 'submitted for review' : status}`,
              time: timeAgo,
              date: submittedDate,
              vesselId: doc.id,
              vesselName: vessel.vesselName || 'Unknown'
            });
            
            // Add to recent submissions if within last 7 days
            if (daysSinceSubmission <= 7) {
              recentSubs.push(vesselData);
            }
          }
        });
        
        // Sort pending submissions by submission date (oldest first for review priority)
        pendingSubs.sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));
        
        // Sort recent submissions by submission date (newest first)
        recentSubs.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
        
        // Fetch client emails for recent submissions
        const recentSubsWithEmails = await Promise.all(
          recentSubs.map(async (submission) => {
            const clientEmail = await fetchClientEmail(submission.userId);
            return {
              ...submission,
              clientEmail: clientEmail
            };
          })
        );
        
        // Store recent submissions for the modal table
        setRecentSubmissions(recentSubsWithEmails);
        
        // Store submissions data for potential future use
        console.log('Pending submissions:', pendingSubs.length);
        console.log('Recent submissions:', recentSubs.length);
        
        // Sort recent activity by date (most recent first)
        recentActivity.sort((a, b) => b.date - a.date);
        
        // Fetch all documents/certificates (handle permissions gracefully)
        let totalDocuments = 0;
        try {
          const documentsQuery = query(collection(db, 'certificates'));
          const documentsSnapshot = await getDocs(documentsQuery);
          totalDocuments = documentsSnapshot.size;
        } catch (certificatesError) {
          console.warn('Admin could not fetch certificates:', certificatesError);
          // Count certificates from vessel data instead
          totalDocuments = nonArchivedVessels.reduce((count, doc) => {
            const vessel = doc.data();
            const certCount = (vessel.certificates?.length || 0) + 
                             (vessel.expiryCertificates?.length || 0) + 
                             (vessel.noExpiryDocs?.length || 0);
            return count + certCount;
          }, 0);
        }
        
        // Fetch shipping companies count (excluding soft-deleted)
        let totalShippingCompanies = 0;
        try {
          const companiesRef = collection(db, 'shippingCompanies');
          const companiesQuery = query(companiesRef, orderBy('name', 'asc'));
          const companiesSnapshot = await getDocs(companiesQuery);
          
          // Filter out soft-deleted companies
          totalShippingCompanies = companiesSnapshot.docs.filter(
            doc => !doc.data().isSoftDeleted
          ).length;
          
          console.log('Total shipping companies (excluding soft-deleted):', totalShippingCompanies);
        } catch (companiesError) {
          console.warn('Could not fetch shipping companies count:', companiesError);
          // Keep default value of 0 if fetch fails
        }
        
          // Calculate last 24 hours submissions
          const last24Hours = new Date();
          last24Hours.setHours(last24Hours.getHours() - 24);
          
          const recentSubmissions = recentActivity.filter(activity => 
            activity.date > last24Hours
          ).length;
          
          const finalData = {
            totalVessels,
            totalDocuments,
            pendingApprovals: pendingVessels,
            approvedSubmissions: approvedVessels,
            declinedSubmissions: declinedVessels,
            totalApprovedVessels: approvedVessels,
            totalShippingCompanies, // Dynamically fetched from database
            recentActivity: recentActivity.slice(0, 5),
            recentSubmissions, // Last 24 hours
            totalSubmissions: pendingVessels + approvedVessels + declinedVessels
          };
          
        // Debug: Log summary of all vessels found
        console.log('📊 Vessel Status Summary:');
        console.log('Total vessels found:', totalVessels);
        console.log('Pending vessels:', pendingVessels);
        console.log('Approved vessels:', approvedVessels);
        console.log('Declined vessels:', declinedVessels);
        
        // Debug: Log all vessel statuses found
        const statusCounts = {};
        nonArchivedVessels.forEach((doc) => {
          const vessel = doc.data();
          const status = vessel.submissionStatus || 'pending';
          statusCounts[status] = (statusCounts[status] || 0) + 1;
        });
        console.log('📈 Status distribution:', statusCounts);
          setDashboardData(finalData);
      } catch (error) {
        console.error('❌ Error fetching dashboard data:', error);
        console.error('Error details:', {
          code: error.code,
          message: error.message,
          stack: error.stack
        });
        
        // Show user-friendly error message
        if (error.code === 'permission-denied') {
          console.error('🚫 Permission denied - Check Firestore rules and user role');
        }
      } finally {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  // Handle sidebar scroll
  useEffect(() => {
    const checkScroll = () => {
      if (sidebarNavRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = sidebarNavRef.current;
        setShowScrollUp(scrollTop > 0);
        setShowScrollDown(scrollTop < scrollHeight - clientHeight - 10);
      }
    };

    if (sidebarNavRef.current) {
      checkScroll();
      sidebarNavRef.current.addEventListener('scroll', checkScroll);
      // Check on resize
      window.addEventListener('resize', checkScroll);
    }

    return () => {
      if (sidebarNavRef.current) {
        sidebarNavRef.current.removeEventListener('scroll', checkScroll);
      }
      window.removeEventListener('resize', checkScroll);
    };
  }, []);

  const scrollSidebar = (direction) => {
    if (sidebarNavRef.current) {
      const scrollAmount = 100;
      sidebarNavRef.current.scrollBy({
        top: direction === 'up' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  // Function to refresh dashboard data
  const refreshDashboardData = () => {
    fetchDashboardData();
  };

  // Function to handle viewing vessel details
  const handleViewVessel = (vesselId) => {
    // Navigate to admin review page with the specific vessel
    navigate(`/admin/review?vessel=${vesselId}`);
  };


  const handleSignOut = async () => {
    try {
      logout();
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Error signing out:', error);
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
          <img src="/cgssnagalogo.jpg" alt="CGSS NAGA Logo" className="sidebar-logo" />
          <h3>CGSS NAGA</h3>
        </div>
        
        <div className="sidebar-scroll-container">
          {showScrollUp && (
            <button 
              className="sidebar-scroll-btn scroll-up"
              onClick={() => scrollSidebar('up')}
              aria-label="Scroll up"
            >
              <i className="fas fa-chevron-up"></i>
            </button>
          )}
          <nav className="sidebar-nav" ref={sidebarNavRef}>
            <ul>
            <li className="nav-item active">
              <i className="fas fa-home"></i>
              <span>Dashboard</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/admin/review')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-users-cog"></i>
              <span>Admin Review</span>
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
              onClick={() => navigate('/admin/shipping-companies')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-file"></i>
              <span>Shipping Company</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/admin/vessel-access')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-hand-paper"></i>
              <span>Vessel Access</span>
            </li>
            <li 
              className="nav-item"
              onClick={() => navigate('/admin/departure-log')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-anchor"></i>
              <span>Departure Log</span>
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
            <li 
              className="nav-item"
              onClick={() => navigate('/admin/analytics')}
              style={{ cursor: 'pointer' }}
            >
              <i className="fas fa-chart-bar"></i>
              <span>Analytics</span>
            </li>
          </ul>
        </nav>
        {showScrollDown && (
          <button 
            className="sidebar-scroll-btn scroll-down"
            onClick={() => scrollSidebar('down')}
            aria-label="Scroll down"
          >
            <i className="fas fa-chevron-down"></i>
          </button>
        )}
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Top Navigation Bar */}
        <div className="top-nav">
          <div className="top-nav-spacer"></div>
          <div className="top-nav-actions">
            {/* Admin Notifications - Now Functional */}
            <NotificationDropdown 
              userId={user?.uid}
              className="admin-notifications"
            />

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

        {/* Admin Dashboard Content */}
        <div className="dashboard-content">
          {/* Welcome Header */}
          <div className="dashboard-header">
            <div className="header-content">
              <h1>Welcome back, {user?.displayName?.split(' ')[0] || user?.email?.split('@')[0]}!</h1>
              <p className="dashboard-subtitle">Monitor and manage maritime compliance across the platform.</p>
            </div>
          </div>


          {/* Main Dashboard Cards - Review Focused */}
          <div className="dashboard-cards">
            
            {/* 1. Pending Review & Recent Submissions Card */}
            <div className="dashboard-card pending-review-card">
              <div className="card-header">
                <div className="card-icon pending-icon">
                  <i className="fas fa-clock"></i>
                </div>
                <div className="card-title">
                  <h3>Pending Review & Recent Submissions</h3>
                  <p>Vessel submissions awaiting your review and recent activity</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-group">
                  <div className="stat-number">{dashboardData.pendingApprovals}</div>
                  <div className="stat-label">Submissions Pending</div>
                </div>
                <div className="stat-group">
                  <div className="stat-number secondary-stat">{dashboardData.recentSubmissions || 0}</div>
                  <div className="stat-label secondary-label">Last 24 Hours</div>
                </div>
              </div>
              
              <div className="card-actions">
                <button 
                  className="btn-primary"
                  onClick={() => navigate('/admin/review')}
                >
                  <i className="fas fa-clipboard-check"></i>
                  Review Now
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => setShowRecentTable(true)}
                >
                  <i className="fas fa-eye"></i>
                  View Recent
                </button>
              </div>
            </div>

            {/* 2. Total Approved Vessels Card */}
            <div className="dashboard-card approved-vessels-card">
              <div className="card-header">
                <div className="card-icon approved-icon">
                  <i className="fas fa-ship"></i>
                </div>
                <div className="card-title">
                  <h3>Total Approved Vessels</h3>
                  <p>Vessels that have been approved for operation</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-number">{dashboardData.totalApprovedVessels}</div>
                <div className="stat-label">Vessels Approved</div>
              </div>
              
              <div className="card-actions">
                <button 
                  className="btn-primary"
                  onClick={() => navigate('/vessels')}
                >
                  <i className="fas fa-list"></i>
                  View All Vessels
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => navigate('/admin/analytics')}
                >
                  <i className="fas fa-chart-bar"></i>
                  View Analytics
                </button>
              </div>
            </div>

            {/* 3. Total Shipping Companies Card */}
            <div className="dashboard-card shipping-companies-card">
              <div className="card-header">
                <div className="card-icon companies-icon">
                  <i className="fas fa-building"></i>
                </div>
                <div className="card-title">
                  <h3>Total Shipping Companies</h3>
                  <p>Registered shipping companies in the system</p>
                </div>
              </div>
              
              <div className="card-stats">
                <div className="stat-number">{dashboardData.totalShippingCompanies}</div>
                <div className="stat-label">Companies Registered</div>
              </div>
              
              <div className="card-actions">
                <button 
                  className="btn-primary"
                  onClick={() => navigate('/admin/shipping-companies')}
                >
                  <i className="fas fa-list"></i>
                  View Companies
                </button>
                <button 
                  className="btn-secondary"
                  onClick={() => navigate('/admin/shipping-companies/register')}
                >
                  <i className="fas fa-plus"></i>
                  Add Company
                </button>
              </div>
            </div>
          </div>

          {/* Vessel Review Tables removed - using modal approach instead */}

          {/* Recent Activity Section */}
          <div className="recent-activity-section">
            <div className="section-header">
              <h2>Recent Activity</h2>
              <button 
                className="view-all-btn"
                onClick={() => navigate('/admin/review')}
              >
                View All
              </button>
            </div>
            
            <div className="activity-list">
              {dashboardData.recentActivity.length > 0 ? (
                dashboardData.recentActivity.map((activity, index) => (
                  <div 
                    key={index} 
                    className={`activity-item ${activity.type} clickable`}
                    onClick={() => handleViewVessel(activity.vesselId)}
                    title={`Click to view vessel: ${activity.vesselName}`}
                  >
                    <div className="activity-icon">
                      {activity.type === 'approved' && <i className="fas fa-check-circle"></i>}
                      {activity.type === 'pending' && <i className="fas fa-clock"></i>}
                      {activity.type === 'declined' && <i className="fas fa-times-circle"></i>}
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
                  <span>System activity will appear here.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Submissions Modal */}
      {showRecentTable && (
        <div className="modal-overlay" onClick={() => setShowRecentTable(false)}>
          <div className="recent-submissions-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Recent Submissions (Last 7 Days)</h2>
              <button 
                className="close-modal"
                onClick={() => setShowRecentTable(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-content">
              <table className="submissions-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Vessel Name</th>
                    <th>Official Number</th>
                    <th>Vessel Type</th>
                    <th>Submitted On</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSubmissions.length > 0 ? (
                    recentSubmissions.map((submission) => {
                      const submittedDate = submission.submittedAt ? new Date(submission.submittedAt).toLocaleDateString() : 'N/A';
                      const status = submission.submissionStatus || 'pending';
                      
                      return (
                        <tr key={submission.id}>
                          <td>
                            <div className="client-info">
                              <div className="client-name">
                                {submission.clientEmail || submission.submittedByName || submission.submitterName || 'Unknown'}
                              </div>
                              <div className="client-company">
                                {submission.companyOwner || 'Unknown Company'}
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="vessel-name">{submission.vesselName || 'Unknown Vessel'}</div>
                          </td>
                          <td>
                            <span className="imo-number">{submission.imoNumber || 'N/A'}</span>
                          </td>
                          <td>
                            <span className="vessel-type">{submission.vesselType || 'N/A'}</span>
                          </td>
                          <td>{submittedDate}</td>
                          <td>
                            <span className={`status-badge ${status}`}>
                              {status.toUpperCase()}
                            </span>
                          </td>
                          <td>
                            <button 
                              className="btn-view-admin"
                              onClick={() => handleViewVessel(submission.id)}
                            >
                              <i className="fas fa-eye"></i> View
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="7" className="no-data">
                        <div className="no-recent-submissions">
                          <i className="fas fa-inbox"></i>
                          <p>No recent submissions</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;

