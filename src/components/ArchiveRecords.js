import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import archiveService from '../services/archiveService';
import loggingService from '../services/loggingService';
import { toast } from 'react-toastify';
import '../styles/archive-records.css';
import AdminMenu from './admin/AdminMenu';

// ALL CLASS NAMES PREFIXED WITH "ar-" TO AVOID CONFLICTS

const ArchiveRecords = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [archives, setArchives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statistics, setStatistics] = useState(null);
  const [selectedArchive, setSelectedArchive] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  
  const [filters, setFilters] = useState({
    entityType: 'all', // NEW: Filter by entity type
    status: 'all',
    searchQuery: '',
    startDate: '',
    endDate: ''
  });

  useEffect(() => {
    if (user) {
      fetchArchives();
      fetchStatistics();
    }
  }, [user]);

  // Watch for filter changes and refetch data
  useEffect(() => {
    if (user) {
      fetchArchives();
    }
  }, [filters, user]);

  const fetchArchives = async () => {
    try {
      setLoading(true);
      console.log('🔍 Fetching all archived entities with filters:', filters);
      const archiveData = await archiveService.getAllArchivedEntities(filters);
      console.log('📊 Received archive data:', archiveData);
      console.log('📊 Filter entityType:', filters.entityType);
      console.log('📊 Filter status:', filters.status);
      console.log('📊 Archive statuses:', archiveData.map(a => ({ id: a.id, entityType: a.entityType, status: a.status })));
      setArchives(archiveData);
    } catch (error) {
      console.error('Error fetching archives:', error);
      toast.error('Failed to load archived records');
    } finally {
      setLoading(false);
    }
  };

  const fetchStatistics = async () => {
    try {
      const stats = await archiveService.getEnhancedArchiveStatistics();
      setStatistics(stats);
    } catch (error) {
      console.error('Error fetching statistics:', error);
    }
  };

  const handleFilterChange = (filterType, value) => {
    console.log('🔄 Filter changing:', filterType, 'from', filters[filterType], 'to', value);
    setFilters(prev => ({ ...prev, [filterType]: value }));
  };

  const applyFilters = () => {
    // This is now handled automatically by useEffect
    console.log('📋 Manual apply clicked - filters:', filters);
  };

  const clearFilters = () => {
    console.log('🧹 Clearing all filters');
    setFilters({ entityType: 'all', status: 'all', searchQuery: '', startDate: '', endDate: '' });
    // fetchArchives() will be called automatically by useEffect
  };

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
      const adminInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };

      const restoredEntityId = await archiveService.restoreArchivedEntity(selectedArchive.id, adminInfo);

      await loggingService.logAdminEvent(
        'ARCHIVE_RESTORED',
        user.uid,
        user.email,
        'Admin',
        `Restored archived ${selectedArchive.entityType || 'entity'}: ${selectedArchive.vesselName || selectedArchive.companyName || 'Unknown'}`,
        'INFO',
        { archiveId: selectedArchive.id, entityId: restoredEntityId, entityType: selectedArchive.entityType, entityName: selectedArchive.vesselName || selectedArchive.companyName || 'Unknown' }
      );

      toast.success(`${selectedArchive.entityType || 'Entity'} restored successfully!`);
      setShowRestoreConfirm(false);
      setSelectedArchive(null);
      fetchArchives();
      fetchStatistics();
    } catch (error) {
      console.error('Error restoring vessel:', error);
      toast.error(error.message || 'Failed to restore vessel');
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'archived':
        return <span className="ar-status-badge ar-archived">Archived</span>;
      case 'restored':
        return <span className="ar-status-badge ar-restored">Restored</span>;
      case 'permanently_deleted':
        return <span className="ar-status-badge ar-deleted">Permanently Deleted</span>;
      default:
        return <span className="ar-status-badge">{status}</span>;
    }
  };

  // Helper functions for entity display
  const getEntityTypeDisplay = (archive) => {
    const typeMap = {
      'vessels': 'Vessel',
      'clients': 'Client',
      'certificates': 'Certificate',
      'shippingCompanies': 'Shipping Company'
    };
    return typeMap[archive.entityType] || archive.entityType || 'Unknown';
  };

  const getEntityInfo = (archive) => {
    switch (archive.entityType) {
      case 'vessels':
        return {
          name: archive.vesselName || archive.entityData?.vesselName || 'Unknown Vessel',
          secondary: `IMO: ${archive.imoNumber || archive.entityData?.imoNumber || 'N/A'}`,
          tertiary: `Type: ${archive.vesselType || archive.entityData?.vesselType || 'Unknown'}`
        };
      case 'clients':
        return {
          name: archive.companyName || archive.entityData?.companyName || 'Unknown Company',
          secondary: `Contact: ${archive.contactPerson || archive.entityData?.contactPerson || 'Unknown'}`,
          tertiary: `Email: ${archive.email || archive.entityData?.email || 'Unknown'}`
        };
      case 'certificates':
        return {
          name: `${archive.certificateType || archive.entityData?.certificateType || 'Unknown'} Certificate`,
          secondary: `Number: ${archive.certificateNumber || archive.entityData?.certificateNumber || 'N/A'}`,
          tertiary: `Issued by: ${archive.issuingAuthority || archive.entityData?.issuingAuthority || 'Unknown'}`
        };
      case 'shippingCompanies':
        return {
          name: archive.companyName || archive.entityData?.companyName || 'Unknown Company',
          secondary: `Reg: ${archive.registrationNumber || archive.entityData?.registrationNumber || 'N/A'}`,
          tertiary: `Contact: ${archive.contactPerson || archive.entityData?.contactPerson || 'Unknown'}`
        };
      default:
        return {
          name: 'Unknown Entity',
          secondary: 'Unknown',
          tertiary: 'Unknown'
        };
    }
  };

  const getArchiveReason = (archive) => {
    if (archive.declineReason) return archive.declineReason;
    if (archive.deletionReason) return archive.deletionReason;
    return archive.archiveReason || 'Unknown';
  };

  const getDeletedByInfo = (archive) => {
    return {
      name: archive.declinedByName || archive.deletedByName || 'Unknown',
      email: archive.declinedByEmail || archive.deletedByEmail || 'Unknown'
    };
  };

  if (!user) {
    return (
      <div className="ar-wrapper">
        <div className="ar-error-message">
          <i className="fas fa-exclamation-triangle"></i>
          <p>Please log in to view archived records.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ar-wrapper">
      <AdminMenu />
      {/* Header */}
      <div className="ar-header">
        <div className="ar-header-content">
          <div className="ar-header-left">
            <button className="ar-back-button" onClick={() => navigate('/admin-dashboard')}>
              <i className="fas fa-arrow-left"></i>
              Back to Dashboard
            </button>
            <h1 className="ar-title">
              <i className="fas fa-archive"></i>
              Archive Records
            </h1>
            <p className="ar-subtitle">Manage declined vessel submissions and restoration</p>
          </div>
          
          {/* Total Archived Card - Inside Header */}
          {statistics && (
            <div className="ar-header-total-card">
              <div className="ar-stat-card">
                <div className="ar-stat-icon ar-total">
                  <i className="fas fa-archive"></i>
                </div>
                <div className="ar-stat-content">
                  <h3 className="ar-stat-number">{statistics.total}</h3>
                  <p className="ar-stat-label">Total Archived</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Statistics Cards */}
      {statistics && (
        <div className="ar-stats-container">
          {/* Other Statistics - Grid */}
          <div className="ar-stats-grid">
            <div className="ar-stat-card">
              <div className="ar-stat-icon ar-restored-icon">
                <i className="fas fa-undo"></i>
              </div>
              <div className="ar-stat-content">
                <h3 className="ar-stat-number">{statistics.byStatus.restored}</h3>
                <p className="ar-stat-label">Restored</p>
              </div>
            </div>

            {/* Enhanced Statistics */}
            {statistics.byEntityType && (
              <>
                <div className="ar-stat-card">
                  <div className="ar-stat-icon ar-vessels-icon">
                    <i className="fas fa-ship"></i>
                  </div>
                  <div className="ar-stat-content">
                    <h3 className="ar-stat-number">{statistics.byEntityType.vessels || 0}</h3>
                    <p className="ar-stat-label">Vessels</p>
                  </div>
                </div>

                <div className="ar-stat-card">
                  <div className="ar-stat-icon ar-clients-icon">
                    <i className="fas fa-users"></i>
                  </div>
                  <div className="ar-stat-content">
                    <h3 className="ar-stat-number">{statistics.byEntityType.clients || 0}</h3>
                    <p className="ar-stat-label">Client Accounts</p>
                  </div>
                </div>

                <div className="ar-stat-card">
                  <div className="ar-stat-icon ar-companies-icon">
                    <i className="fas fa-building"></i>
                  </div>
                  <div className="ar-stat-content">
                    <h3 className="ar-stat-number">{statistics.byEntityType.shippingCompanies || 0}</h3>
                    <p className="ar-stat-label">Shipping Companies</p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Filters Section */}
      <div className="ar-filters-section">
        <div className="ar-filters-grid">
          <div className="ar-filter-group">
            <label className="ar-filter-label">Entity Type</label>
            <select
              className="ar-filter-input"
              value={filters.entityType}
              onChange={(e) => handleFilterChange('entityType', e.target.value)}
            >
              <option value="all">All Types</option>
              <option value="vessels">Vessels</option>
              <option value="clients">Client Accounts</option>
              <option value="certificates">Certificates</option>
              <option value="shippingCompanies">Shipping Companies</option>
            </select>
          </div>

          <div className="ar-filter-group">
            <label className="ar-filter-label">Status</label>
            <select
              className="ar-filter-input"
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="archived">Archived</option>
              <option value="restored">Restored</option>
              <option value="permanently_deleted">Permanently Deleted</option>
            </select>
          </div>

          <div className="ar-filter-group">
            <label className="ar-filter-label">Search</label>
            <input
              type="text"
              className="ar-filter-input"
              placeholder="Vessel name, official number, company..."
              value={filters.searchQuery}
              onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && applyFilters()}
            />
          </div>

          <div className="ar-filter-group">
            <label className="ar-filter-label">Start Date</label>
            <input
              type="date"
              className="ar-filter-input"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
            />
          </div>

          <div className="ar-filter-group">
            <label className="ar-filter-label">End Date</label>
            <input
              type="date"
              className="ar-filter-input"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
            />
          </div>

          <div className="ar-filter-actions">
            <button onClick={applyFilters} className="ar-btn-apply">
              <i className="fas fa-search"></i>
              Apply
            </button>
            <button onClick={clearFilters} className="ar-btn-clear">
              <i className="fas fa-times"></i>
              Clear
            </button>
            <button onClick={fetchArchives} className="ar-btn-refresh">
              <i className="fas fa-sync-alt"></i>
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Archives Table */}
      <div className="ar-archives-section">
        <div className="ar-section-header">
          <h2 className="ar-section-title">Archived Vessels</h2>
          <span className="ar-count-badge">{archives.length} records</span>
        </div>

        {loading ? (
          <div className="ar-loading-state">
            <i className="fas fa-spinner fa-spin"></i>
            <p>Loading archived records...</p>
          </div>
        ) : archives.length === 0 ? (
          <div className="ar-empty-state">
            <i className="fas fa-inbox"></i>
            <p>No archived records found</p>
            <span>Declined vessels will appear here automatically</span>
          </div>
        ) : (
          <div className="ar-table-wrapper">
            <table className="ar-table">
              <thead>
                <tr>
                  <th>Entity Type</th>
                  <th>Entity Information</th>
                  <th>Archive Reason</th>
                  <th>Deleted By</th>
                  <th>Deleted Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {archives.map((archive) => {
                  const canRestore = archive.status === 'archived' && archive.canRestore;
                  
                  const entityInfo = getEntityInfo(archive);
                  const deletedByInfo = getDeletedByInfo(archive);
                  
                  return (
                    <tr key={archive.id} className={`ar-table-row ar-status-${archive.status}`}>
                      <td>
                        <div className="ar-entity-type">
                          <strong>{getEntityTypeDisplay(archive)}</strong>
                        </div>
                      </td>
                      <td>
                        <div className="ar-entity-info">
                          <strong>{entityInfo.name}</strong>
                          <small>{entityInfo.secondary}</small>
                          <small>{entityInfo.tertiary}</small>
                        </div>
                      </td>
                      <td>
                        <div className="ar-archive-reason">
                          {getArchiveReason(archive).length > 50 
                            ? `${getArchiveReason(archive).substring(0, 50)}...` 
                            : getArchiveReason(archive)}
                        </div>
                      </td>
                      <td>
                        <div className="ar-admin-info">
                          {deletedByInfo.name}
                          <small>{deletedByInfo.email}</small>
                        </div>
                      </td>
                      <td className="ar-date-cell">{formatDate(archive.deletedAt || archive.archivedAt)}</td>
                      <td>{getStatusBadge(archive.status)}</td>
                      <td>
                        <div className="ar-action-buttons">
                          <button className="ar-btn-view" onClick={() => handleViewDetails(archive)} title="View Details">
                            <i className="fas fa-eye"></i>
                          </button>
                          
                          {canRestore && (
                            <button className="ar-btn-restore" onClick={() => handleRestoreClick(archive)} title="Restore Vessel">
                              <i className="fas fa-undo"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {showDetailsModal && selectedArchive && (
        <div className="ar-modal-overlay" onClick={() => setShowDetailsModal(false)}>
          <div className="ar-modal-content ar-details-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header">
              <h2 className="ar-modal-title">
                <i className="fas fa-file-alt"></i>
                Archive Details
              </h2>
              <button className="ar-close-btn" onClick={() => setShowDetailsModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="ar-modal-body">
              <div className="ar-details-section">
                <h3 className="ar-details-title">Vessel Information</h3>
                <div className="ar-details-grid">
                  <div className="ar-detail-item">
                    <label>Vessel Name:</label>
                    <span>{selectedArchive.vesselName}</span>
                  </div>
                  <div className="ar-detail-item">
                    <label>Official Number:</label>
                    <span>{selectedArchive.imoNumber}</span>
                  </div>
                  <div className="ar-detail-item">
                    <label>Vessel Type:</label>
                    <span>{selectedArchive.vesselType}</span>
                  </div>
                  <div className="ar-detail-item">
                    <label>Company Owner:</label>
                    <span>{selectedArchive.companyOwner}</span>
                  </div>
                </div>
              </div>

              <div className="ar-details-section">
                <h3 className="ar-details-title">Archive Information</h3>
                <div className="ar-details-grid">
                  <div className="ar-detail-item">
                    <label>Status:</label>
                    {getStatusBadge(selectedArchive.status)}
                  </div>
                  <div className="ar-detail-item">
                    <label>Archived Date:</label>
                    <span>{formatDate(selectedArchive.archivedAt)}</span>
                  </div>
                  <div className="ar-detail-item">
                    <label>Declined By:</label>
                    <span>{selectedArchive.declinedByName}</span>
                  </div>
                  <div className="ar-detail-item ar-full-width">
                    <label>Decline Reason:</label>
                    <span>{selectedArchive.declineReason}</span>
                  </div>
                  {selectedArchive.restoredAt && (
                    <>
                      <div className="ar-detail-item">
                        <label>Restored Date:</label>
                        <span>{formatDate(selectedArchive.restoredAt)}</span>
                      </div>
                      <div className="ar-detail-item">
                        <label>Restored By:</label>
                        <span>{selectedArchive.restoredByName}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <details className="ar-details-section">
                <summary className="ar-details-summary">
                  <h3 className="ar-details-title">Complete Vessel Data</h3>
                </summary>
                <pre className="ar-vessel-data-json">
                  {JSON.stringify(selectedArchive.vesselData, null, 2)}
                </pre>
              </details>
            </div>

            <div className="ar-modal-footer">
              <button className="ar-btn-secondary" onClick={() => setShowDetailsModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Confirmation Modal */}
      {showRestoreConfirm && selectedArchive && (
        <div className="ar-modal-overlay" onClick={() => !actionLoading && setShowRestoreConfirm(false)}>
          <div className="ar-modal-content ar-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header">
              <h2 className="ar-modal-title">
                <i className="fas fa-undo"></i>
                Restore Vessel
              </h2>
            </div>

            <div className="ar-modal-body">
              <div className="ar-confirm-message">
                <i className="fas fa-question-circle ar-confirm-icon"></i>
                <p className="ar-confirm-text">Are you sure you want to restore this vessel?</p>
                <div className="ar-vessel-summary">
                  <strong>{selectedArchive.vesselName}</strong>
                  <span>IMO: {selectedArchive.imoNumber}</span>
                </div>
                <div className="ar-info-box">
                  <i className="fas fa-info-circle"></i>
                  <p>This vessel will be restored to <strong>Pending</strong> status for re-review.</p>
                </div>
              </div>
            </div>

            <div className="ar-modal-footer">
              <button className="ar-btn-primary" onClick={handleRestoreConfirm} disabled={actionLoading}>
                {actionLoading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Restoring...
                  </>
                ) : (
                  <>
                    <i className="fas fa-check"></i>
                    Yes, Restore
                  </>
                )}
              </button>
              <button className="ar-btn-secondary" onClick={() => setShowRestoreConfirm(false)} disabled={actionLoading}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ArchiveRecords;

