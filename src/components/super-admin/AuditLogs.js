import React, { useState, useEffect } from 'react';
import superAdminService from '../../services/superAdminService';
import archiveService from '../../services/archiveService';
import loggingService from '../../services/loggingService';
import { toast } from 'react-toastify';
import { useAuth } from '../../contexts/AuthContext';
import AdminMenu from '../admin/AdminMenu';
import '../../styles/super-admin-components.css';
import '../../styles/system-logs.css';

const AuditLogs = () => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [admins, setAdmins] = useState([]);
  const [stats, setStats] = useState(null);
  const [deletedVessels, setDeletedVessels] = useState([]);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showDeletedVesselsModal, setShowDeletedVesselsModal] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const timelineRef = React.useRef(null);
  const [filters, setFilters] = useState({
    category: '',
    severity: '',
    action: '',
    adminEmail: '',
    startDate: '',
    endDate: '',
    limit: 100
  });

  useEffect(() => {
    loadAdmins();
    loadDeletedVessels();
  }, []);

  useEffect(() => {
    loadAuditLogs();
  }, [filters]);

  useEffect(() => {
    if (logs.length > 0 || deletedVessels.length > 0) {
      calculateStats(logs);
    }
  }, [logs, deletedVessels]);

  // Auto-scroll to results when filters change and logs are loaded
  useEffect(() => {
    const hasActiveFilters = Object.entries(filters).some(([key, value]) => 
      key !== 'limit' && value
    );
    
    if (hasActiveFilters && timelineRef.current && logs.length > 0 && !searchQuery.trim()) {
      const timeoutId = setTimeout(() => {
        timelineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 400); // Wait a bit for logs to render
      
      return () => clearTimeout(timeoutId);
    }
  }, [logs.length, filters, searchQuery]);

  // Auto-scroll to results when search query changes (debounced)
  useEffect(() => {
    if (searchQuery.trim() && timelineRef.current && logs.length > 0) {
      const timeoutId = setTimeout(() => {
        timelineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 500); // Wait 500ms after user stops typing
      
      return () => clearTimeout(timeoutId);
    }
  }, [searchQuery, logs.length]);

  const loadDeletedVessels = async () => {
    try {
      // Get all archived vessels (both archived and restored)
      const archives = await archiveService.getAllArchivedEntities({
        entityType: 'vessels'
      });
      // Filter for vessels deleted by admins (not declined)
      const adminDeletedVessels = archives.filter(
        archive => archive.archiveReason === 'deleted' && archive.entityType === 'vessels'
      );
      setDeletedVessels(adminDeletedVessels);
    } catch (error) {
      console.error('Error loading deleted vessels:', error);
    }
  };

  const loadAdmins = async () => {
    try {
      const adminsList = await superAdminService.getAllAdmins();
      setAdmins(adminsList);
    } catch (error) {
      console.error('Error loading admins:', error);
    }
  };

  const loadAuditLogs = async () => {
    try {
      setLoading(true);
      console.log('🔄 Loading audit logs with filters:', filters);
      const auditLogs = await superAdminService.getAuditLogs(filters);
      console.log('📊 Received audit logs:', auditLogs.length);
      setLogs(auditLogs);
      
      if (auditLogs.length === 0) {
        console.warn('⚠️ No audit logs returned. Check browser console for debugging info.');
        toast.info('No admin audit logs found. Check console for details.');
      }
    } catch (error) {
      console.error('❌ Error loading audit logs:', error);
      console.error('Error details:', error.message, error.stack);
      toast.error('Failed to load audit logs: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (logsData) => {
    const statsData = {
      total: logsData.length,
      byAdmin: {},
      byCategory: {},
      bySeverity: {},
      byAction: {},
      recentActivity: logsData.slice(0, 10),
      deletedVesselsCount: deletedVessels.filter(v => v.status === 'archived').length,
      restoredVesselsCount: deletedVessels.filter(v => v.status === 'restored').length
    };

    logsData.forEach(log => {
      // Count by admin
      const adminEmail = log.userEmail || 'Unknown';
      statsData.byAdmin[adminEmail] = (statsData.byAdmin[adminEmail] || 0) + 1;
      
      // Count by category
      statsData.byCategory[log.category] = (statsData.byCategory[log.category] || 0) + 1;
      
      // Count by severity
      statsData.bySeverity[log.severity] = (statsData.bySeverity[log.severity] || 0) + 1;
      
      // Count by action
      statsData.byAction[log.action] = (statsData.byAction[log.action] || 0) + 1;
    });

    setStats(statsData);
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const clearFilters = () => {
    setFilters({
      category: '',
      severity: '',
      action: '',
      adminEmail: '',
      startDate: '',
      endDate: '',
      limit: 100
    });
  };

  const handleRestoreVessel = async (archiveId) => {
    if (!user) {
      toast.error('You must be logged in to restore vessels');
      return;
    }

    try {
      setRestoreLoading(true);
      const adminInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };

      const restoredVesselId = await archiveService.restoreArchivedEntity(archiveId, adminInfo);

      // Log the restoration
      await loggingService.logAdminEvent(
        'VESSEL_RESTORED',
        user.uid,
        user.email,
        'admin',
        `Restored deleted vessel: ${deletedVessels.find(v => v.id === archiveId)?.vesselName || 'Unknown'}`,
        {
          archiveId: archiveId,
          vesselId: restoredVesselId,
          vesselName: deletedVessels.find(v => v.id === archiveId)?.vesselName || 'Unknown'
        }
      );

      toast.success('Vessel restored successfully!');
      await loadDeletedVessels();
      await loadAuditLogs();
    } catch (error) {
      console.error('Error restoring vessel:', error);
      toast.error(error.message || 'Failed to restore vessel');
    } finally {
      setRestoreLoading(false);
    }
  };

  const exportLogs = () => {
    const csvContent = [
      ['Timestamp', 'Action', 'Admin Email', 'Admin Role', 'Description', 'Category', 'Severity'],
      ...logs.map(log => [
        new Date(log.timestamp?.toDate?.() || log.timestamp).toISOString(),
        log.action,
        log.userEmail,
        log.userRole,
        log.description,
        log.category,
        log.severity
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'ERROR': return '#dc3545';
      case 'WARNING': return '#ffc107';
      case 'INFO': return '#17a2b8';
      default: return '#6c757d';
    }
  };

  const getActionIcon = (action) => {
    const iconMap = {
      'LOGIN': 'sign-in-alt',
      'LOGOUT': 'sign-out-alt',
      'VESSEL_CREATED': 'ship',
      'VESSEL_UPDATED': 'edit',
      'VESSEL_SUBMITTED': 'paper-plane',
      'VESSEL_APPROVED': 'check-circle',
      'VESSEL_REJECTED': 'times-circle',
      'VESSEL_STEP_APPROVED': 'check-circle',
      'VESSEL_AWAITING_COAST_GUARD': 'building',
      'VESSEL_COAST_GUARD_VERIFIED': 'shield-alt',
      'VESSEL_AWAITING_FINAL_APPROVAL': 'clock',
      'VESSEL_APPROVAL_STEP_UPDATED': 'edit',
      'VESSEL_ACCESS_GRANTED': 'unlock-alt',
      'VESSEL_ACCESS_REVOKED': 'lock',
      'ADMIN_CREATED': 'user-plus',
      'ADMIN_UPDATED': 'user-edit',
      'ADMIN_DEACTIVATED': 'user-times',
      'SUPER_ADMIN_CREATED': 'crown',
      'SUPER_ADMIN_UPDATED': 'crown',
      'SUPER_ADMIN_DEACTIVATED': 'crown',
      'SYSTEM_SETTINGS_UPDATED': 'cogs',
      'CERTIFICATE_UPDATED': 'certificate',
      'DOCUMENT_APPROVED': 'check-circle',
      'DOCUMENT_REJECTED': 'times-circle',
      'LICENSE_UPDATED': 'id-card',
      'ERROR': 'exclamation-triangle'
    };
    return iconMap[action] || 'circle';
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp?.toDate?.() || timestamp);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const date = new Date(timestamp?.toDate?.() || timestamp);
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

  // Filter logs based on search query
  const filteredLogs = logs.filter(log => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      log.action?.toLowerCase().includes(query) ||
      log.description?.toLowerCase().includes(query) ||
      log.userEmail?.toLowerCase().includes(query) ||
      log.userRole?.toLowerCase().includes(query) ||
      log.category?.toLowerCase().includes(query)
    );
  });

  if (loading) {
    return (
      <div className="system-logs-container">
        <AdminMenu />
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Loading admin audit logs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="system-logs-page-wrapper">
      <div className="system-logs-container">
        <AdminMenu />
        
        {/* Header Section */}
        <header className="system-logs-header">
        <div className="system-logs-title">
          <span className="section-eyebrow">Admin Activity Monitor</span>
          <div className="title-row">
            <h1>
              <i className="fas fa-user-shield"></i>
              Admin Audit Logs
            </h1>
            <span className="records-badge">{filteredLogs.length} Records</span>
          </div>
          <p>Track and monitor all administrative actions performed by admin users across the system.</p>
        </div>
        <div className="header-actions">
          <button className="action-btn outline" onClick={loadAuditLogs} title="Refresh logs">
            <i className="fas fa-sync-alt"></i>
            Refresh
          </button>
          <button 
            className="action-btn primary" 
            onClick={exportLogs} 
            disabled={filteredLogs.length === 0}
          >
            <i className="fas fa-download"></i>
            Export CSV
          </button>
        </div>
      </header>

      {/* Statistics Overview */}
      {stats && (
        <section className="stats-overview">
          <article className="stat-card">
            <div className="stat-card-header">
              <div className="stat-icon default">
                <i className="fas fa-list"></i>
              </div>
              <span className="stat-label">Total Admin Actions</span>
            </div>
            <div className="stat-value">{stats.total}</div>
            <span className="stat-footnote">Actions by all admins</span>
          </article>

          <article 
            className="stat-card clickable-stat-card" 
            onClick={() => {
              // Scroll to the timeline section
              if (timelineRef.current) {
                timelineRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
            style={{ cursor: 'pointer' }}
            title="Click to view admin activity timeline"
          >
            <div className="stat-card-header">
              <div className="stat-icon info">
                <i className="fas fa-users"></i>
              </div>
              <span className="stat-label">Active Admins</span>
            </div>
            <div className="stat-value">{Object.keys(stats.byAdmin).length}</div>
            <span className="stat-footnote">Admins with activity</span>
          </article>

          <article 
            className="stat-card clickable-stat-card" 
            onClick={() => setShowDeletedVesselsModal(true)}
            style={{ cursor: 'pointer' }}
            title="Click to view deleted vessels"
          >
            <div className="stat-card-header">
              <div className="stat-icon warning">
                <i className="fas fa-trash-alt"></i>
              </div>
              <span className="stat-label">Deleted Vessels</span>
            </div>
            <div className="stat-value">{stats.deletedVesselsCount || 0}</div>
            <span className="stat-footnote">Vessels deleted by admins</span>
          </article>

          <article 
            className="stat-card clickable-stat-card" 
            onClick={() => setShowRestoreModal(true)}
            style={{ cursor: 'pointer' }}
            title="Click to view restored vessels"
          >
            <div className="stat-card-header">
              <div className="stat-icon danger">
                <i className="fas fa-undo"></i>
              </div>
              <span className="stat-label">Restore</span>
            </div>
            <div className="stat-value">{stats.restoredVesselsCount || 0}</div>
            <span className="stat-footnote">Vessels that have been restored</span>
          </article>
        </section>
      )}

      {/* Search Bar */}
      <div className="search-section">
        <div className="search-box">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search by action, admin email, description, or category..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          {searchQuery && (
            <button 
              className="search-clear" 
              onClick={() => setSearchQuery('')}
              title="Clear search"
            >
              <i className="fas fa-times"></i>
            </button>
          )}
        </div>
        <div className="search-results">
          {searchQuery && (
            <span>{filteredLogs.length} result{filteredLogs.length !== 1 ? 's' : ''} found</span>
          )}
        </div>
      </div>

      {/* Filters */}
      <section className="filters-panel">
        <div className="filters-header">
          <div>
            <h2>Filters</h2>
            <p>Filter by admin, action (approve/delete vessels), and date range.</p>
          </div>
          <div className="filter-actions">
            {Object.entries(filters).some(([key, value]) => key !== 'limit' && value) && (
              <span className="active-filters-badge">
                {Object.entries(filters).filter(([key, value]) => key !== 'limit' && value).length} active
              </span>
            )}
            <button 
              className="action-btn subtle" 
              onClick={() => {
                const filtersActive = Object.entries(filters).some(([key, value]) => key !== 'limit' && value);
                if (filtersActive) {
                  clearFilters();
                }
              }}
            >
              <i className="fas fa-redo"></i> Clear
            </button>
            <button onClick={loadAuditLogs} className="action-btn outline">
              <i className="fas fa-sync-alt"></i>
              Refresh
            </button>
          </div>
        </div>

        <div className="filters-grid">
          <div className="filter-group">
            <label><i className="fas fa-user"></i> Admin</label>
            <div className="input-wrapper">
              <i className="fas fa-user-shield"></i>
              <select
                value={filters.adminEmail}
                onChange={(e) => handleFilterChange('adminEmail', e.target.value)}
              >
                <option value="">All Admins</option>
                {admins.map(admin => (
                  <option key={admin.id} value={admin.email}>
                    {admin.email} ({admin.username || 'Admin'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="filter-group">
            <label><i className="fas fa-tasks"></i> Action</label>
            <div className="input-wrapper">
              <i className="fas fa-list"></i>
              <select
                value={filters.action}
                onChange={(e) => handleFilterChange('action', e.target.value)}
              >
                <option value="">All Actions</option>
                <option value="VESSEL_APPROVED">Vessel Approved</option>
                <option value="VESSEL_DELETED">Vessel Deleted</option>
              </select>
            </div>
          </div>

          <div className="filter-group">
            <label><i className="fas fa-calendar-alt"></i> Start Date</label>
            <div className="input-wrapper">
              <i className="fas fa-calendar"></i>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
              />
            </div>
          </div>

          <div className="filter-group">
            <label><i className="fas fa-calendar-alt"></i> End Date</label>
            <div className="input-wrapper">
              <i className="fas fa-calendar"></i>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
              />
            </div>
          </div>

          <div className="filter-group">
            <label><i className="fas fa-list-ol"></i> Results</label>
            <div className="input-wrapper">
              <i className="fas fa-list"></i>
              <select
                value={filters.limit}
                onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
              >
                <option value="50">50 entries</option>
                <option value="100">100 entries</option>
                <option value="200">200 entries</option>
                <option value="500">500 entries</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Logs Timeline */}
      <section className="logs-panel" ref={timelineRef}>
        <div className="logs-panel-header">
          <div>
            <h2>Admin Activity Timeline</h2>
            <p>A chronological view of all administrative actions performed by admin users.</p>
          </div>
          <span className="logs-count">{filteredLogs.length} events</span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-inbox"></i>
            <h4>No Admin Audit Logs Found</h4>
            <div>
              {searchQuery || Object.values(filters).some(v => v && v !== 100 && v !== '')
                ? <p>Try adjusting your filters or search query</p>
                : (
                  <>
                    <p><strong>No admin actions have been logged yet.</strong></p>
                    <p>Admin audit logs will appear here when admins perform actions such as:</p>
                    <ul style={{ textAlign: 'left', display: 'inline-block', marginTop: '1rem', marginBottom: '1rem' }}>
                      <li>Approving or rejecting pending vessels</li>
                      <li>Deleting vessels</li>
                      <li>Granting or revoking vessel access</li>
                      <li>Approving or rejecting documents</li>
                      <li>Managing admin accounts</li>
                      <li>Updating system settings</li>
                    </ul>
                    <p><strong>To test:</strong> Go to the Admin Review page and approve or reject a pending vessel as an admin user (not super_admin).</p>
                  </>
                )}
            </div>
          </div>
        ) : (
          <div className="logs-timeline">
            {filteredLogs.map((log) => (
              <article key={log.id} className="timeline-entry admin-entry">
                <div 
                  className="timeline-dot"
                  style={{ borderColor: getSeverityColor(log.severity) }}
                >
                  <i 
                    className={`fas fa-${getActionIcon(log.action)}`}
                    style={{ color: getSeverityColor(log.severity) }}
                  ></i>
                </div>

                <div className="timeline-content">
                  <div className="timeline-header">
                    <div className="timeline-meta">
                      <span className="timeline-action">{log.action}</span>
                      <span 
                        className="timeline-severity"
                        style={{ backgroundColor: getSeverityColor(log.severity) }}
                      >
                        {log.severity}
                      </span>
                      <span className="admin-badge">
                        <i className="fas fa-user-shield"></i>
                        {log.userRole || 'Admin'}
                      </span>
                    </div>
                    <div className="timeline-date">
                      <span>{formatTimestamp(log.timestamp)}</span>
                      <small>{getTimeAgo(log.timestamp)}</small>
                    </div>
                  </div>

                  <p className="timeline-description">{log.description}</p>

                  <div className="timeline-tags">
                    <span className="admin-tag">
                      <i className="fas fa-user"></i>
                      <strong>{log.userEmail}</strong>
                    </span>
                    <span>
                      <i className="fas fa-tag"></i>
                      {log.category}
                    </span>
                    {log.vesselName && (
                      <span>
                        <i className="fas fa-ship"></i>
                        {log.vesselName}
                      </span>
                    )}
                  </div>

                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <button 
                      className="view-details-btn"
                      onClick={() => setSelectedLog(log)}
                    >
                      <i className="fas fa-eye"></i> View Details
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Details Modal */}
      {selectedLog && (
        <div className="modal-overlay" onClick={() => setSelectedLog(null)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <i className="fas fa-info-circle"></i> 
                Admin Action Details
              </h3>
              <button 
                className="close-btn" 
                onClick={() => setSelectedLog(null)}
                title="Close"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body log-details">
              <div className="detail-grid">
                <div className="detail-item">
                  <label><i className="fas fa-clock"></i> Timestamp</label>
                  <div>{formatTimestamp(selectedLog.timestamp)}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-tasks"></i> Action</label>
                  <div>{selectedLog.action}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-user"></i> Admin Email</label>
                  <div><strong>{selectedLog.userEmail || 'N/A'}</strong></div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-user-tag"></i> Admin Role</label>
                  <div>{selectedLog.userRole || 'N/A'}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-tag"></i> Category</label>
                  <div>{selectedLog.category || 'N/A'}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-exclamation-circle"></i> Severity</label>
                  <div>
                    <span 
                      className="severity-badge"
                      style={{ backgroundColor: getSeverityColor(selectedLog.severity) }}
                    >
                      {selectedLog.severity || 'INFO'}
                    </span>
                  </div>
                </div>
                <div className="detail-item full-width">
                  <label><i className="fas fa-file-alt"></i> Description</label>
                  <div>{selectedLog.description || 'No description'}</div>
                </div>
                {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                  <div className="detail-item full-width">
                    <label><i className="fas fa-code"></i> Metadata</label>
                    <div className="metadata-view">
                      <pre>{JSON.stringify(selectedLog.metadata, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setSelectedLog(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deleted Vessels Modal */}
      {showDeletedVesselsModal && (
        <div className="modal-overlay" onClick={() => setShowDeletedVesselsModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <i className="fas fa-trash-alt"></i> 
                Deleted Vessels
              </h3>
              <button 
                className="close-btn" 
                onClick={() => setShowDeletedVesselsModal(false)}
                title="Close"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {deletedVessels.length === 0 ? (
                <div className="empty-state" style={{ padding: '2rem', textAlign: 'center' }}>
                  <i className="fas fa-inbox" style={{ fontSize: '3rem', color: '#ccc', marginBottom: '1rem' }}></i>
                  <h4>No Deleted Vessels</h4>
                  <p>No vessels have been deleted by admins.</p>
                </div>
              ) : (
                <div className="deleted-vessels-list">
                  <p style={{ marginBottom: '1rem', color: '#666' }}>
                    The following vessels were deleted by admins:
                  </p>
                  <div className="vessels-table">
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Vessel Name</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Official Number</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Company</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Deleted By</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Deleted Date</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Status</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deletedVessels.map((vessel) => (
                          <tr key={vessel.id} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ padding: '0.75rem' }}>
                              <strong>{vessel.vesselName || vessel.entityData?.vesselName || 'Unknown'}</strong>
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.imoNumber || vessel.entityData?.imoNumber || 'N/A'}
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.companyOwner || vessel.entityData?.companyOwner || 'Unknown'}
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.deletedByEmail || 'Unknown'}
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.deletedAt 
                                ? new Date(vessel.deletedAt).toLocaleDateString('en-US', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : 'N/A'}
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.status === 'archived' && vessel.canRestore ? (
                                <span style={{ 
                                  padding: '0.25rem 0.5rem', 
                                  borderRadius: '4px', 
                                  backgroundColor: '#e3f2fd', 
                                  color: '#1976d2',
                                  fontSize: '0.875rem'
                                }}>
                                  Can Restore
                                </span>
                              ) : vessel.status === 'restored' ? (
                                <span style={{ 
                                  padding: '0.25rem 0.5rem', 
                                  borderRadius: '4px', 
                                  backgroundColor: '#e8f5e9', 
                                  color: '#388e3c',
                                  fontSize: '0.875rem'
                                }}>
                                  Restored
                                </span>
                              ) : (
                                <span style={{ 
                                  padding: '0.25rem 0.5rem', 
                                  borderRadius: '4px', 
                                  backgroundColor: '#f5f5f5', 
                                  color: '#666',
                                  fontSize: '0.875rem'
                                }}>
                                  {vessel.status || 'Archived'}
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              {vessel.status === 'archived' && vessel.canRestore ? (
                                <button
                                  className="action-btn primary"
                                  onClick={() => handleRestoreVessel(vessel.id)}
                                  disabled={restoreLoading}
                                  style={{ 
                                    padding: '0.5rem 1rem',
                                    fontSize: '0.875rem',
                                    cursor: restoreLoading ? 'not-allowed' : 'pointer'
                                  }}
                                >
                                  {restoreLoading ? (
                                    <>
                                      <i className="fas fa-spinner fa-spin"></i> Restoring...
                                    </>
                                  ) : (
                                    <>
                                      <i className="fas fa-undo"></i> Restore
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span style={{ color: '#999', fontSize: '0.875rem' }}>—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ padding: '1rem', borderTop: '1px solid #eee', textAlign: 'right' }}>
              <button 
                className="action-btn outline" 
                onClick={() => setShowDeletedVesselsModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Vessels Modal */}
      {showRestoreModal && (
        <div className="modal-overlay" onClick={() => setShowRestoreModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <i className="fas fa-undo"></i> 
                Restored Vessels
              </h3>
              <button 
                className="close-btn" 
                onClick={() => setShowRestoreModal(false)}
                title="Close"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {deletedVessels.filter(v => v.status === 'restored').length === 0 ? (
                <div className="empty-state" style={{ padding: '2rem', textAlign: 'center' }}>
                  <i className="fas fa-inbox" style={{ fontSize: '3rem', color: '#ccc', marginBottom: '1rem' }}></i>
                  <h4>No Restored Vessels</h4>
                  <p>No vessels have been restored yet.</p>
                </div>
              ) : (
                <div className="restore-vessels-list">
                  <p style={{ marginBottom: '1rem', color: '#666' }}>
                    The following vessels were deleted by admins and have been restored:
                  </p>
                  <div className="vessels-table">
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Vessel Name</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Official Number</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Company</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Deleted By</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Deleted Date</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Restored Date</th>
                          <th style={{ padding: '0.75rem', fontWeight: '600' }}>Restored By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deletedVessels
                          .filter(v => v.status === 'restored')
                          .map((vessel) => (
                            <tr key={vessel.id} style={{ borderBottom: '1px solid #eee' }}>
                              <td style={{ padding: '0.75rem' }}>
                                <strong>{vessel.vesselName || vessel.entityData?.vesselName || 'Unknown'}</strong>
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.imoNumber || vessel.entityData?.imoNumber || 'N/A'}
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.companyOwner || vessel.entityData?.companyOwner || 'Unknown'}
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.deletedByEmail || 'Unknown'}
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.deletedAt 
                                  ? new Date(vessel.deletedAt).toLocaleDateString('en-US', {
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric'
                                    })
                                  : 'N/A'}
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.restoredAt 
                                  ? new Date(vessel.restoredAt).toLocaleDateString('en-US', {
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })
                                  : 'N/A'}
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                {vessel.restoredByEmail || vessel.restoredByName || 'Unknown'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ padding: '1rem', borderTop: '1px solid #eee', textAlign: 'right' }}>
              <button 
                className="action-btn outline" 
                onClick={() => setShowRestoreModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default AuditLogs;
