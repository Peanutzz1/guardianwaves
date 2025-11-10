import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import archiveService from '../services/archiveService';
import { toast } from 'react-toastify';
import ClientLayout from './ClientLayout';
import '../styles/client-archive-records.css';

// CLIENT-SIDE ARCHIVE RECORDS - FOR OFFICERS/CREW AND CERTIFICATES
// SEPARATE FROM ADMIN ARCHIVE RECORDS

const ClientArchiveRecords = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [archives, setArchives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statistics, setStatistics] = useState({
    total: 0,
    archived: 0,
    restored: 0,
    recentlyDeleted: 0
  });
  const [selectedArchive, setSelectedArchive] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  
  const [filters, setFilters] = useState({
    status: 'all',
    searchQuery: '',
    startDate: '',
    endDate: ''
  });

  const fetchArchives = useCallback(async () => {
    try {
      setLoading(true);
      console.log('🔍 Fetching archived officers/crew for client:', user.uid);
      const archiveData = await archiveService.getArchivedOfficersCrew(user.uid, filters);
      setArchives(archiveData);
      
      // Calculate statistics
      const stats = {
        total: archiveData.length,
        archived: archiveData.filter(a => a.status === 'archived').length,
        restored: archiveData.filter(a => a.status === 'restored').length,
        recentlyDeleted: archiveData.filter(a => {
          const deletedDate = new Date(a.deletedAt);
          const weekAgo = new Date();
          weekAgo.setDate(weekAgo.getDate() - 7);
          return deletedDate > weekAgo;
        }).length
      };
      setStatistics(stats);
    } catch (error) {
      console.error('Error fetching archives:', error);
      console.error('Error details:', {
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      setArchives([]); // Set empty array on error
      setStatistics({
        total: 0,
        archived: 0,
        restored: 0,
        recentlyDeleted: 0
      });
      toast.error(`Failed to load archived officers/crew: ${error.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  }, [user, filters]);

  useEffect(() => {
    if (user) {
      fetchArchives();
    }
  }, [user, fetchArchives]);

  const handleViewDetails = (archive) => {
    setSelectedArchive(archive);
    setShowDetailsModal(true);
  };

  const handleRestoreClick = (archive) => {
    setSelectedArchive(archive);
    setShowRestoreConfirm(true);
  };

  const handleRestoreConfirm = async () => {
    if (!selectedArchive) return;

    try {
      setActionLoading(true);
      
      const clientInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };

      if (selectedArchive.entityType === 'certificates') {
        // Restore certificate back to vessel
        const { db } = await import('../firebase');
        const { doc, updateDoc, getDoc } = await import('firebase/firestore');
        
        const vesselRef = doc(db, 'vessels', selectedArchive.vesselId);
        const vesselSnap = await getDoc(vesselRef);
        
        if (!vesselSnap.exists()) {
          throw new Error('Original vessel not found');
        }
        
        const vesselData = vesselSnap.data();
        const sourceArray = selectedArchive.archivedFrom || 'expiryCertificates';
        const currentCertificates = vesselData[sourceArray] || [];
        
        // Add the restored certificate back to the array
        const restoredCertificateData = {
          ...selectedArchive.entityData,
          restoredFromArchive: true,
          restoredAt: new Date().toISOString(),
          restoredBy: clientInfo.uid
        };
        
        await updateDoc(vesselRef, {
          [sourceArray]: [...currentCertificates, restoredCertificateData],
          lastUpdated: new Date().toISOString()
        });
        
        // Update archive record
        const archiveRef = doc(db, 'archivedVessels', selectedArchive.id);
        await updateDoc(archiveRef, {
          status: 'restored',
          restoredAt: new Date().toISOString(),
          restoredBy: clientInfo.uid,
          restoredByEmail: clientInfo.email,
          restoredByName: clientInfo.displayName || clientInfo.email
        });
        
        toast.success(`Certificate "${selectedArchive.certificateType}" restored successfully to ${selectedArchive.vesselName}!`);
      } else {
        // Restore officer/crew (existing functionality)
        await archiveService.restoreArchivedOfficerCrew(selectedArchive.id, clientInfo);
        toast.success(`${selectedArchive.officerName} restored successfully to ${selectedArchive.vesselName}!`);
      }
      
      setShowRestoreConfirm(false);
      setSelectedArchive(null);
      fetchArchives();
    } catch (error) {
      console.error('Error restoring item:', error);
      toast.error(error.message || 'Failed to restore item');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({ ...prev, [filterType]: value }));
  };

  const clearFilters = () => {
    setFilters({ status: 'all', searchQuery: '', startDate: '', endDate: '' });
  };


  if (loading) {
    return (
      <div className="car-container">
        <div className="car-loading">
          <div className="car-spinner"></div>
          <p>Loading archive records...</p>
        </div>
      </div>
    );
  }

  return (
    <ClientLayout>
      <div className="car-container">
        <div className="car-header">
          <div className="car-header-content">
            <h1>🗂️ Archive Records</h1>
            <p>View and restore deleted officers/crew and certificates</p>
          </div>
        </div>

      {/* Statistics Cards */}
      <div className="car-statistics-grid">
        <div className="car-stat-card">
          <div className="car-stat-icon car-stat-total">
            <i className="fas fa-archive"></i>
          </div>
          <div className="car-stat-content">
            <h3>{statistics.total}</h3>
            <p>Total Archived</p>
          </div>
        </div>

        <div className="car-stat-card">
          <div className="car-stat-icon car-stat-archived">
            <i className="fas fa-box"></i>
          </div>
          <div className="car-stat-content">
            <h3>{statistics.archived}</h3>
            <p>Can Restore</p>
          </div>
        </div>

        <div className="car-stat-card">
          <div className="car-stat-icon car-stat-restored">
            <i className="fas fa-undo"></i>
          </div>
          <div className="car-stat-content">
            <h3>{statistics.restored}</h3>
            <p>Restored</p>
          </div>
        </div>

        <div className="car-stat-card">
          <div className="car-stat-icon car-stat-recent">
            <i className="fas fa-clock"></i>
          </div>
          <div className="car-stat-content">
            <h3>{statistics.recentlyDeleted}</h3>
            <p>Last 7 Days</p>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="car-filters-card">
        <div className="car-filters-grid">
          <div className="car-filter-group">
            <label>Status</label>
            <select 
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="archived">Archived</option>
              <option value="restored">Restored</option>
            </select>
          </div>

          <div className="car-filter-group">
            <label>Search</label>
            <input
              type="text"
              placeholder="Search by name, position, certificate type..."
              value={filters.searchQuery}
              onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
            />
          </div>

          <div className="car-filter-group">
            <label>From Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
            />
          </div>

          <div className="car-filter-group">
            <label>To Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
            />
          </div>
        </div>

        <button onClick={clearFilters} className="car-clear-filters-btn">
          <i className="fas fa-times"></i> Clear Filters
        </button>
      </div>

      {/* Archives Table */}
      <div className="car-table-container">
        {archives.length === 0 ? (
          <div className="car-empty-state">
            <i className="fas fa-archive"></i>
            <h3>No Archived Records</h3>
            <p>You haven't deleted any officers/crew or certificates yet.</p>
            <p className="car-empty-hint">When you delete officers/crew or certificates from your vessel, they'll be archived here and can be recovered anytime.</p>
          </div>
        ) : (
          <table className="car-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Name/Certificate</th>
                <th>Details</th>
                <th>Vessel</th>
                <th>Deleted On</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {archives.map((archive) => {
                const isCertificate = archive.entityType === 'certificates';
                
                return (
                  <tr key={archive.id}>
                    <td>
                      <span className={`car-badge ${isCertificate ? 'car-badge-certificate' : 'car-badge-officer'}`}>
                        {isCertificate ? '📜 Cert' : '👤 Officer'}
                      </span>
                    </td>
                    <td>
                      <strong>
                        {isCertificate ? archive.certificateType : archive.officerName}
                      </strong>
                    </td>
                    <td>
                      {isCertificate 
                        ? `${archive.certificateNumber || 'N/A'}` 
                        : `${archive.officerPosition || ''} - ${archive.officerRank || ''}`
                      }
                    </td>
                    <td>{archive.vesselName}</td>
                    <td>{archive.deletedAt?.toLocaleDateString()}</td>
                    <td>
                      <span className={`car-badge car-badge-${archive.status}`}>
                        {archive.status === 'archived' && '📦 Archived'}
                        {archive.status === 'restored' && '♻️ Restored'}
                      </span>
                    </td>
                    <td>
                      <div className="car-action-buttons">
                        <button
                          onClick={() => handleViewDetails(archive)}
                          className="car-btn car-btn-view"
                          title="View details"
                        >
                          <i className="fas fa-eye"></i> View
                        </button>
                        {archive.status === 'archived' && archive.canRestore && (
                          <button
                            onClick={() => handleRestoreClick(archive)}
                            className="car-btn car-btn-restore"
                            title={isCertificate ? "Restore certificate" : "Restore officer/crew"}
                          >
                            <i className="fas fa-undo"></i> Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Details Modal */}
      {showDetailsModal && selectedArchive && (
        <div className="car-modal-overlay" onClick={() => setShowDetailsModal(false)}>
          <div className="car-modal" onClick={(e) => e.stopPropagation()}>
            <div className="car-modal-header">
              <h2>
                {selectedArchive.entityType === 'certificates' ? 'Certificate Details' : 'Officer/Crew Details'}
              </h2>
              <button onClick={() => setShowDetailsModal(false)} className="car-modal-close">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="car-modal-content">
              <div className="car-detail-section">
                <h3>Basic Information</h3>
                <div className="car-detail-grid">
                  {selectedArchive.entityType === 'certificates' ? (
                    <>
                      <div className="car-detail-group">
                        <label>Certificate Type:</label>
                        <p>{selectedArchive.certificateType}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Certificate Number:</label>
                        <p>{selectedArchive.certificateNumber || 'N/A'}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Issuing Authority:</label>
                        <p>{selectedArchive.issuingAuthority || 'Unknown'}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Vessel:</label>
                        <p>{selectedArchive.vesselName}</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="car-detail-group">
                        <label>Name:</label>
                        <p>{selectedArchive.officerName}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Position:</label>
                        <p>{selectedArchive.officerPosition}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Rank:</label>
                        <p>{selectedArchive.officerRank}</p>
                      </div>
                      <div className="car-detail-group">
                        <label>Vessel:</label>
                        <p>{selectedArchive.vesselName}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="car-detail-section">
                <h3>Archive Information</h3>
                <div className="car-detail-grid">
                  <div className="car-detail-group">
                    <label>Deleted On:</label>
                    <p>{selectedArchive.deletedAt?.toLocaleString()}</p>
                  </div>
                  <div className="car-detail-group">
                    <label>Status:</label>
                    <p>
                      <span className={`car-badge car-badge-${selectedArchive.status}`}>
                        {selectedArchive.status}
                      </span>
                    </p>
                  </div>
                  <div className="car-detail-group">
                    <label>Deletion Reason:</label>
                    <p>{selectedArchive.deletionReason || 'No reason provided'}</p>
                  </div>
                </div>
              </div>

              {selectedArchive.entityData && (
                <div className="car-detail-section">
                  <h3>Full {selectedArchive.entityType === 'certificates' ? 'Certificate' : 'Officer/Crew'} Data</h3>
                  <div className="car-detail-data">
                    <pre>{JSON.stringify(selectedArchive.entityData, null, 2)}</pre>
                  </div>
                </div>
              )}

              {selectedArchive.status === 'restored' && selectedArchive.restoredAt && (
                <div className="car-detail-section car-detail-success">
                  <h3>✅ Restoration Details</h3>
                  <div className="car-detail-grid">
                    <div className="car-detail-group">
                      <label>Restored On:</label>
                      <p>{selectedArchive.restoredAt?.toLocaleString()}</p>
                    </div>
                    <div className="car-detail-group">
                      <label>Restored By:</label>
                      <p>{selectedArchive.restoredByName || 'Unknown'}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Restore Confirmation Modal */}
      {showRestoreConfirm && selectedArchive && (
        <div className="car-modal-overlay">
          <div className="car-modal car-modal-confirm">
            <div className="car-modal-header">
              <h2>Confirm Restore</h2>
            </div>
            <div className="car-modal-content">
              <div className="car-confirm-message">
                <i className="fas fa-question-circle"></i>
                <p>
                  Are you sure you want to restore <strong>
                    {selectedArchive.entityType === 'certificates' 
                      ? selectedArchive.certificateType 
                      : selectedArchive.officerName
                    }
                  </strong>
                  {selectedArchive.entityType === 'certificates' 
                    ? ` (Certificate)` 
                    : ` (${selectedArchive.officerPosition})`
                  } 
                  to <strong>{selectedArchive.vesselName}</strong>?
                </p>
                <p className="car-confirm-hint">
                  {selectedArchive.entityType === 'certificates' 
                    ? "This will add the certificate back to your vessel's certificate list."
                    : "This will add them back to your vessel's officers and crew list."
                  }
                </p>
              </div>
            </div>
            <div className="car-modal-actions">
              <button 
                onClick={handleRestoreConfirm}
                className="car-btn car-btn-restore"
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i> Restoring...
                  </>
                ) : (
                  <>
                    <i className="fas fa-undo"></i> Yes, Restore
                  </>
                )}
              </button>
              <button 
                onClick={() => setShowRestoreConfirm(false)}
                className="car-btn car-btn-cancel"
                disabled={actionLoading}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </ClientLayout>
  );
};

export default ClientArchiveRecords;

