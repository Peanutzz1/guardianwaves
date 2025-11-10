import React, { useState, useEffect } from 'react';
import superAdminService from '../../services/superAdminService';
import { toast } from 'react-toastify';
import '../../styles/super-admin-components.css';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [filters, setFilters] = useState({
    category: '',
    severity: '',
    action: '',
    startDate: '',
    endDate: '',
    limit: 100
  });

  useEffect(() => {
    loadAuditLogs();
  }, [filters]);

  const loadAuditLogs = async () => {
    try {
      setLoading(true);
      const auditLogs = await superAdminService.getAuditLogs(filters);
      setLogs(auditLogs);
    } catch (error) {
      console.error('Error loading audit logs:', error);
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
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
      startDate: '',
      endDate: '',
      limit: 100
    });
  };

  const exportLogs = () => {
    const csvContent = [
      ['Timestamp', 'Action', 'User Email', 'User Role', 'Description', 'Category', 'Severity'],
      ...logs.map(log => [
        log.timestamp,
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
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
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
      'LICENSE_UPDATED': 'id-card',
      'ERROR': 'exclamation-triangle'
    };
    return iconMap[action] || 'circle';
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
      <div className="audit-logs super-admin-components">
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Loading audit logs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="audit-logs super-admin-components">
      <div className="section-header">
        <div className="header-title">
          <h2><i className="fas fa-history"></i> Audit Logs</h2>
          <p className="subtitle">Monitor all system activities and user actions</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-ghost" onClick={loadAuditLogs} title="Refresh logs">
            <i className="fas fa-sync-alt"></i>
            Refresh
          </button>
          <button className="btn btn-primary" onClick={exportLogs} disabled={filteredLogs.length === 0}>
            <i className="fas fa-download"></i>
            Export CSV
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="search-section">
        <div className="search-box">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search logs by action, description, user, or category..."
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
      <div className="filters-section">
        <div className="filters-header">
          <h3 onClick={() => setFiltersExpanded(!filtersExpanded)} style={{cursor: 'pointer'}}>
            <i className={`fas fa-filter`}></i> Filter Logs
            <i className={`fas fa-chevron-${filtersExpanded ? 'up' : 'down'}`} style={{marginLeft: '0.5rem', fontSize: '0.875rem'}}></i>
          </h3>
          <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
            {Object.entries(filters).some(([key, value]) => key !== 'limit' && value) && (
              <span className="active-filters-badge">
                {Object.entries(filters).filter(([key, value]) => key !== 'limit' && value).length} active
              </span>
            )}
            <button 
              className="btn btn-link" 
              onClick={() => {
                const filtersActive = Object.entries(filters).some(([key, value]) => key !== 'limit' && value);
                if (filtersActive) {
                  clearFilters();
                }
              }}
            >
              <i className="fas fa-redo"></i> Reset
            </button>
          </div>
        </div>
        {filtersExpanded && (
          <div className="filters-grid">
          <div className="filter-item">
            <label><i className="fas fa-tag"></i> Category</label>
            <select
              value={filters.category}
              onChange={(e) => handleFilterChange('category', e.target.value)}
            >
              <option value="">All Categories</option>
              <option value="AUTH">Authentication</option>
              <option value="ADMIN">Admin Actions</option>
              <option value="VESSEL">Vessel Management</option>
              <option value="CERTIFICATE">Certificates</option>
              <option value="FILE">File Operations</option>
              <option value="ERROR">Errors</option>
            </select>
          </div>

          <div className="filter-item">
            <label><i className="fas fa-exclamation-circle"></i> Severity</label>
            <select
              value={filters.severity}
              onChange={(e) => handleFilterChange('severity', e.target.value)}
            >
              <option value="">All Severities</option>
              <option value="INFO">Info</option>
              <option value="WARNING">Warning</option>
              <option value="ERROR">Error</option>
            </select>
          </div>

          <div className="filter-item">
            <label><i className="fas fa-tasks"></i> Action</label>
            <select
              value={filters.action}
              onChange={(e) => handleFilterChange('action', e.target.value)}
            >
              <option value="">All Actions</option>
              <option value="LOGIN">Login</option>
              <option value="LOGOUT">Logout</option>
              <option value="VESSEL_CREATED">Vessel Created</option>
              <option value="VESSEL_UPDATED">Vessel Updated</option>
              <option value="VESSEL_SUBMITTED">Vessel Submitted</option>
              <option value="VESSEL_APPROVED">Vessel Approved</option>
              <option value="VESSEL_REJECTED">Vessel Rejected</option>
              <option value="VESSEL_ACCESS_GRANTED">Access Granted</option>
              <option value="VESSEL_ACCESS_REVOKED">Access Revoked</option>
              <option value="ADMIN_CREATED">Admin Created</option>
              <option value="ADMIN_UPDATED">Admin Updated</option>
              <option value="ADMIN_DEACTIVATED">Admin Deactivated</option>
              <option value="SUPER_ADMIN_CREATED">Super Admin Created</option>
              <option value="SYSTEM_SETTINGS_UPDATED">Settings Updated</option>
            </select>
          </div>

          <div className="filter-item">
            <label><i className="fas fa-calendar-alt"></i> Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
            />
          </div>

          <div className="filter-item">
            <label><i className="fas fa-calendar-alt"></i> End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
            />
          </div>

          <div className="filter-item">
            <label><i className="fas fa-list-ol"></i> Results</label>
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
        )}
      </div>

      {/* Logs Table */}
      <div className="logs-section">
        <div className="logs-header">
          <h3>
            <i className="fas fa-list"></i> 
            Audit Logs <span className="count-badge">{filteredLogs.length}</span>
          </h3>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="no-logs">
            <div className="no-logs-icon">
              <i className="fas fa-search"></i>
            </div>
            <h4>No logs found</h4>
            <p>
              {searchQuery || Object.values(filters).some(v => v && v !== 100)
                ? 'Try adjusting your filters or search query'
                : 'Audit logs will appear here as system activities occur'}
            </p>
          </div>
        ) : (
          <div className="logs-table-container">
            <div className="logs-table">
              <table>
                <thead>
                  <tr>
                    <th className="col-timestamp"><i className="fas fa-clock"></i> Timestamp</th>
                    <th className="col-action"><i className="fas fa-tasks"></i> Action</th>
                    <th className="col-user"><i className="fas fa-user"></i> User</th>
                    <th className="col-description"><i className="fas fa-file-alt"></i> Description</th>
                    <th className="col-category"><i className="fas fa-tag"></i> Category</th>
                    <th className="col-severity"><i className="fas fa-exclamation-circle"></i> Severity</th>
                    <th className="col-actions"><i className="fas fa-cog"></i> Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log, index) => (
                    <tr key={log.id || index} className="log-row">
                      <td className="timestamp">
                        <div className="timestamp-group">
                          <div className="timestamp-primary">
                            {new Date(log.timestamp?.toDate?.() || log.timestamp).toLocaleDateString()}
                          </div>
                          <div className="timestamp-secondary">
                            {new Date(log.timestamp?.toDate?.() || log.timestamp).toLocaleTimeString()}
                          </div>
                        </div>
                      </td>
                      <td className="action">
                        <div className="action-group">
                          <i className={`fas fa-${getActionIcon(log.action)}`}></i>
                          <span>{log.action}</span>
                        </div>
                      </td>
                      <td className="user">
                        <div className="user-info">
                          <div className="user-email">{log.userEmail || 'N/A'}</div>
                          <div className="user-role">{log.userRole || 'N/A'}</div>
                        </div>
                      </td>
                      <td className="description">
                        <div className="description-text" title={log.description}>
                          {log.description || 'No description'}
                        </div>
                      </td>
                      <td className="category">
                        <span className="category-badge">{log.category || 'N/A'}</span>
                      </td>
                      <td className="severity">
                        <span 
                          className="severity-badge"
                          style={{ backgroundColor: getSeverityColor(log.severity) }}
                        >
                          {log.severity || 'INFO'}
                        </span>
                      </td>
                      <td className="actions">
                        {log.metadata && Object.keys(log.metadata).length > 0 ? (
                          <button 
                            className="btn-icon"
                            onClick={() => setSelectedLog(log)}
                            title="View full details"
                          >
                            <i className="fas fa-eye"></i>
                          </button>
                        ) : (
                          <span className="no-details" title="No additional details">
                            <i className="fas fa-minus"></i>
                          </span>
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

      {/* Details Modal */}
      {selectedLog && (
        <div className="modal-overlay" onClick={() => setSelectedLog(null)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <i className="fas fa-info-circle"></i> 
                Log Details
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
                  <div>{new Date(selectedLog.timestamp?.toDate?.() || selectedLog.timestamp).toLocaleString()}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-tasks"></i> Action</label>
                  <div>{selectedLog.action}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-user"></i> User Email</label>
                  <div>{selectedLog.userEmail || 'N/A'}</div>
                </div>
                <div className="detail-item">
                  <label><i className="fas fa-user-tag"></i> User Role</label>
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
    </div>
  );
};

export default AuditLogs;
