import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import vesselAccessRequestService from '../../services/vesselAccessRequestService';
import { db } from '../../config/firebase';
import { collection, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
import { toast } from 'react-toastify';
import '../../styles/vessel-access-manager.css';

const VesselAccessManager = () => {
  const { user } = useAuth();
  const [vessels, setVessels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedVessel, setSelectedVessel] = useState(null);
  const [vesselAccess, setVesselAccess] = useState([]);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Load all vessels
  useEffect(() => {
    loadVessels();
  }, []);

  const loadVessels = async () => {
    setLoading(true);
    try {
      // Get all vessels
      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      
      // Get all client records to check vessel access
      const clientSnapshot = await getDocs(collection(db, 'client'));
      const accessCounts = {};
      
      // Count active access for each vessel from client records
      clientSnapshot.docs.forEach(doc => {
        const userData = doc.data();
        const vesselAccess = userData.vesselAccess || [];
        
        console.log('Debug - Processing user access:', userData.email, vesselAccess);
        
        vesselAccess.forEach(access => {
          if (access.isActive && access.vesselId) {
            // Initialize count if not exists
            if (!accessCounts[access.vesselId]) {
              accessCounts[access.vesselId] = 0;
            }
            
            // Check if access is still valid
            const validUntil = access.validUntil;
            const isValid = !validUntil || new Date(validUntil) > new Date();
            
            if (isValid) {
              accessCounts[access.vesselId]++;
              console.log(`Debug - Incrementing count for vessel ${access.vesselId} to ${accessCounts[access.vesselId]}`);
            }
          }
        });
      });

      console.log('Debug - Final access counts:', accessCounts);

      // Map vessels with their access counts
      const vesselsData = vesselsSnapshot.docs.map(doc => {
        const vesselData = {
          id: doc.id,
          ...doc.data(),
          accessCount: accessCounts[doc.id] || 0
        };
        console.log('Debug - Vessel data:', vesselData);
        return vesselData;
      });

      setVessels(vesselsData);
    } catch (error) {
      console.error('Error loading vessels:', error);
      toast.error('Failed to load vessels. Please check permissions.');
    } finally {
      setLoading(false);
    }
  };

  // Load vessel access for a specific vessel
  const loadVesselAccess = async (vesselId, vesselName) => {
    try {
      setSelectedVessel({ id: vesselId, name: vesselName });
      
      // Get all users and check their vessel access
      const usersSnapshot = await getDocs(collection(db, 'client'));
      const usersWithAccess = [];
      
      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        const vesselAccess = userData.vesselAccess || [];
        
        // Check if user has access to this vessel (active or revoked)
        const vesselAccessEntry = vesselAccess.find(access => 
          access.vesselId === vesselId
        );
        
        if (vesselAccessEntry) {
          usersWithAccess.push({
            userId: userDoc.id,
            email: userData.email,
            username: userData.username,
            access: vesselAccessEntry,
            isActive: vesselAccessEntry.isActive && 
                     (!vesselAccessEntry.validUntil || new Date(vesselAccessEntry.validUntil) > new Date())
          });
        }
      }
      
      setVesselAccess(usersWithAccess);
      setShowAccessModal(true);
    } catch (error) {
      console.error('Error loading vessel access:', error);
      toast.error('Failed to load vessel access');
    }
  };

  // Revoke access
  const handleRevokeAccess = async (userId, vesselId) => {
    if (!window.confirm('Are you sure you want to revoke this user\'s access to the vessel?')) {
      return;
    }

    try {
      const result = await vesselAccessRequestService.revokeVesselAccess(userId, vesselId, user);
      
      if (result.success) {
        toast.success('Access revoked successfully');
        // Reload vessel access
        loadVesselAccess(selectedVessel.id, selectedVessel.name);
      } else {
        toast.error(result.error || 'Failed to revoke access');
      }
    } catch (error) {
      console.error('Error revoking access:', error);
      toast.error('Failed to revoke access');
    }
  };

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  // Get access status
  const getAccessStatus = (access, isActive) => {
    if (!isActive) return 'Revoked';
    if (!access.validUntil) return 'Permanent';
    
    const expiryDate = new Date(access.validUntil);
    const now = new Date();
    
    if (expiryDate < now) {
      return 'Expired';
    } else if (expiryDate.getTime() - now.getTime() < 30 * 24 * 60 * 60 * 1000) { // 30 days
      return 'Expiring Soon';
    } else {
      return 'Active';
    }
  };

  // Get status badge class
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Active': return 'status-active';
      case 'Expiring Soon': return 'status-warning';
      case 'Expired': return 'status-expired';
      case 'Permanent': return 'status-permanent';
      case 'Revoked': return 'status-revoked';
      default: return 'status-active';
    }
  };

  if (loading) {
    return (
      <div className="vessel-access-manager">
        <div className="loading-container">
          <i className="fas fa-spinner fa-spin"></i>
          <p>Loading vessels...</p>
        </div>
      </div>
    );
  }

  // Filter vessels based on search query
  const filteredVessels = vessels.filter(vessel => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      vessel.vesselName?.toLowerCase().includes(query) ||
      vessel.vesselType?.toLowerCase().includes(query) ||
      vessel.companyOwner?.toLowerCase().includes(query) ||
      vessel.imoNumber?.toLowerCase().includes(query)
    );
  });

  return (
    <div className="vessel-access-manager">
      <div className="manager-header">
        <h2>Vessel Access Management</h2>
        <p>View and manage user access to vessels</p>
      </div>

      {/* Search Bar */}
      <div className="search-section">
        <div className="search-bar">
          <input
            type="text"
            placeholder="Search by vessel name, type, company, or official number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          <i className="fas fa-search search-icon"></i>
        </div>
      </div>

      <div className="vessels-list">
        {filteredVessels.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-ship"></i>
            <h3>{searchQuery ? 'No vessels found' : 'No vessels found'}</h3>
            <p>{searchQuery ? 'Try adjusting your search query.' : 'No vessels have been registered yet.'}</p>
          </div>
        ) : (
          filteredVessels.map((vessel) => (
            <div key={vessel.id} className="vessel-card">
              <div className="vessel-info">
                <div className="vessel-header">
                  <h3>{vessel.vesselName}</h3>
                  <div className="access-count">
                    <i className="fas fa-users"></i>
                    <span>{vessel.accessCount || 0}</span>
                  </div>
                </div>
                <p><strong>Type:</strong> {vessel.vesselType}</p>
                <p><strong>Company:</strong> {vessel.companyOwner}</p>
                <p><strong>IMO:</strong> {vessel.imoNumber}</p>
                <p><strong>Status:</strong> 
                  <span className={`status-badge ${vessel.submissionStatus || 'pending'}`}>
                    {vessel.submissionStatus || 'Pending'}
                  </span>
                </p>
              </div>
              <div className="vessel-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => loadVesselAccess(vessel.id, vessel.vesselName)}
                >
                  <i className="fas fa-users"></i>
                  View Access
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Vessel Access Modal */}
      {showAccessModal && selectedVessel && (
        <div className="modal-overlay" onClick={() => setShowAccessModal(false)}>
          <div className="modal-content access-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Vessel Access: {selectedVessel.name}</h2>
              <button 
                className="modal-close"
                onClick={() => setShowAccessModal(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-body">
              {vesselAccess.length === 0 ? (
                <div className="empty-access">
                  <i className="fas fa-user-slash"></i>
                  <h3>No Access Granted</h3>
                  <p>No users currently have access to this vessel.</p>
                </div>
              ) : (
                <div className="access-list">
                  {vesselAccess.map((userAccess) => (
                    <div key={userAccess.userId} className="access-item">
                      <div className="user-info">
                        <h4>{userAccess.username || userAccess.email}</h4>
                        <p><strong>Email:</strong> {userAccess.email}</p>
                        <p><strong>Access Level:</strong> {userAccess.access.accessLevel}</p>
                        <p><strong>Granted:</strong> {formatDate(userAccess.access.grantedAt)}</p>
                        <p><strong>Expires:</strong> {formatDate(userAccess.access.validUntil)}</p>
                        <p><strong>Status:</strong> 
                          <span className={`status-badge ${getStatusBadgeClass(getAccessStatus(userAccess.access, userAccess.isActive))}`}>
                            {getAccessStatus(userAccess.access, userAccess.isActive)}
                          </span>
                        </p>
                        {!userAccess.isActive && userAccess.access.revokedAt && (
                          <p><strong>Revoked:</strong> {formatDate(userAccess.access.revokedAt)}</p>
                        )}
                        {!userAccess.isActive && userAccess.access.revocationReason && (
                          <p><strong>Reason:</strong> {userAccess.access.revocationReason}</p>
                        )}
                      </div>
                      <div className="access-actions">
                        {userAccess.isActive ? (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleRevokeAccess(userAccess.userId, selectedVessel.id)}
                          >
                            <i className="fas fa-times"></i>
                            Revoke Access
                          </button>
                        ) : (
                          <span className="text-muted">
                            <i className="fas fa-eye"></i>
                            Review Mode
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowAccessModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VesselAccessManager;
