import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import loggingService from '../services/loggingService';
import '../styles/system-logs.css';
import AdminMenu from './admin/AdminMenu';

const SystemLogs = () => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({
    category: '',
    severity: '',
    action: '',
    limit: 50
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [backfilling, setBackfilling] = useState(false);

  useEffect(() => {
    if (user) {
      fetchLogs();
      fetchStats();
    }
  }, [user]); // Removed filters dependency since we filter client-side

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // Fetch all logs without filters (we'll filter client-side)
      const logsData = await loggingService.getLogs({ limit: 200 });
      setLogs(logsData);
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const statsData = await loggingService.getLogStatistics();
      setStats(statsData);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  const clearFilters = () => {
    setFilters({
      category: '',
      severity: '',
      action: '',
      limit: 50
    });
    setSearchQuery('');
  };

  const backfillAuditLogs = async () => {
    if (!user || user.role !== 'admin') return;
    
    try {
      setBackfilling(true);
      console.log('🔄 Starting audit log backfill...');
      
      // Get all client users
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      
      for (const clientDoc of clientsSnapshot.docs) {
        const userData = clientDoc.data();
        
        // Process each vessel access entry
        if (userData.vesselAccess && Array.isArray(userData.vesselAccess)) {
          for (const access of userData.vesselAccess) {
            if (access.isActive) {
              // Create audit log for active access
              await loggingService.logVesselEvent(
                'VESSEL_ACCESS_GRANTED',
                access.vesselId,
                access.vesselName,
                clientDoc.id,
                userData.email,
                'crew',
                `Access granted to vessel "${access.vesselName}" for ${userData.email}`,
                {
                  accessLevel: access.accessLevel,
                  validUntil: access.validUntil,
                  grantedBy: access.grantedBy,
                  grantedAt: access.grantedAt,
                  backfilled: true
                },
                'VESSEL_ACCESS'
              );
              console.log(`✅ Backfilled access grant log for ${userData.email} - ${access.vesselName}`);
            } else if (access.revokedAt) {
              // Create audit log for revoked access
              await loggingService.logVesselEvent(
                'VESSEL_ACCESS_REVOKED',
                access.vesselId,
                access.vesselName,
                clientDoc.id,
                userData.email,
                'crew',
                `Access revoked from vessel "${access.vesselName}" for user ${userData.email}`,
                {
                  accessLevel: access.accessLevel,
                  revokedBy: access.revokedBy,
                  revokedAt: access.revokedAt,
                  revocationReason: access.revocationReason || 'Access revoked',
                  backfilled: true
                },
                'VESSEL_ACCESS'
              );
              console.log(`✅ Backfilled access revocation log for ${userData.email} - ${access.vesselName}`);
            }
          }
        }
      }
      
      console.log('✅ Audit log backfill completed successfully');
      alert('Audit logs backfilled successfully! Refreshing logs...');
      
      // Refresh the logs
      await fetchLogs();
      await fetchStats();
    } catch (error) {
      console.error('❌ Error during audit log backfill:', error);
      alert('Error during backfill: ' + error.message);
    } finally {
      setBackfilling(false);
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'ERROR': return '#dc3545';
      case 'WARNING': return '#ffc107';
      case 'INFO': return '#17a2b8';
      default: return '#6c757d';
    }
  };

  const getCategoryIcon = (category) => {
    switch (category) {
      case 'AUTH': return 'fas fa-sign-in-alt';
      case 'VESSEL': return 'fas fa-ship';
      case 'CERTIFICATE': return 'fas fa-certificate';
      case 'ADMIN': return 'fas fa-user-shield';
      case 'FILE': return 'fas fa-file-upload';
      case 'ERROR': return 'fas fa-exclamation-triangle';
      default: return 'fas fa-info-circle';
    }
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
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
    const date = new Date(timestamp);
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

  const filteredLogs = logs.filter(log => {
    // Apply search filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch = (
        log.description.toLowerCase().includes(searchLower) ||
        log.action.toLowerCase().includes(searchLower) ||
        log.userEmail.toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }
    
    // Apply category filter
    if (filters.category && log.category !== filters.category) {
      return false;
    }
    
    // Apply severity filter
    if (filters.severity && log.severity !== filters.severity) {
      return false;
    }
    
    return true;
  });

  // Debug logging
  console.log('Filtering logs:', {
    totalLogs: logs.length,
    filteredLogs: filteredLogs.length,
    filters: filters,
    searchQuery: searchQuery
  });

  if (!user) {
    return (
      <div className="system-logs-container">
        <div className="error-message">
          <i className="fas fa-exclamation-triangle"></i>
          <p>Please log in to view system logs.</p>
        </div>
      </div>
    );
  }

  const totalEvents = stats?.total || 0;
  const errorCount = stats?.bySeverity.ERROR || 0;
  const warningCount = stats?.bySeverity.WARNING || 0;
  const infoCount = stats?.bySeverity.INFO || 0;
  const errorRate = totalEvents ? Math.round((errorCount / totalEvents) * 100) : 0;
  const infoCoverage = totalEvents ? Math.round((infoCount / totalEvents) * 100) : 0;

  return (
    <div className="system-logs-page-wrapper">
      <div className="system-logs-container">
        <AdminMenu />
        <header className="system-logs-header">
        <div className="system-logs-title">
          <span className="section-eyebrow">Security &amp; Compliance</span>
          <div className="title-row">
            <h1>
              <i className="fas fa-history"></i>
              System Logs
            </h1>
            <span className="records-badge">{filteredLogs.length} Records</span>
          </div>
          <p>Monitor operational events, review administrative actions, and keep an auditable trail of every critical change.</p>
        </div>
        <div className="header-actions">
          {user?.role === 'admin' && (
            <button 
              onClick={backfillAuditLogs}
              disabled={backfilling}
              className="action-btn primary"
            >
              <i className="fas fa-database"></i>
              {backfilling ? 'Backfilling...' : 'Backfill Vessel Logs'}
            </button>
          )}
        </div>
      </header>

      {stats && (
        <section className="stats-overview">
          <article className="stat-card">
            <div className="stat-card-header">
              <div className="stat-icon default">
                <i className="fas fa-list"></i>
              </div>
              <span className="stat-label">Total Events</span>
            </div>
            <div className="stat-value">{totalEvents}</div>
            <span className="stat-footnote">Across all categories</span>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <div className="stat-icon danger">
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <span className="stat-label">Errors</span>
            </div>
            <div className="stat-value">{errorCount}</div>
            <span className="stat-footnote">{errorRate}% of total events</span>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <div className="stat-icon warning">
                <i className="fas fa-exclamation-circle"></i>
              </div>
              <span className="stat-label">Warnings</span>
            </div>
            <div className="stat-value">{warningCount}</div>
            <span className="stat-footnote">Action required soon</span>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <div className="stat-icon info">
                <i className="fas fa-info-circle"></i>
              </div>
              <span className="stat-label">Info Events</span>
            </div>
            <div className="stat-value">{infoCount}</div>
            <span className="stat-footnote">{infoCoverage}% informational coverage</span>
          </article>
        </section>
      )}

      <section className="filters-panel">
        <div className="filters-header">
          <div>
            <h2>Filters</h2>
            <p>Refine the audit trail by category, severity, and time window.</p>
          </div>
          <div className="filter-actions">
            <button onClick={clearFilters} className="action-btn subtle">
              <i className="fas fa-times"></i>
              Clear
            </button>
            <button onClick={fetchLogs} className="action-btn outline">
              <i className="fas fa-sync-alt"></i>
              Refresh
            </button>
          </div>
        </div>

        <div className="filters-grid">
          <div className="filter-group">
            <label>Category</label>
            <div className="input-wrapper">
              <i className="fas fa-layer-group"></i>
              <select
                value={filters.category}
                onChange={(e) => handleFilterChange('category', e.target.value)}
              >
                <option value="">All Categories</option>
                <option value="AUTH">Authentication</option>
                <option value="VESSEL">Vessel Management</option>
                <option value="CERTIFICATE">Certificate Operations</option>
                <option value="ADMIN">Administrative</option>
                <option value="FILE">File Operations</option>
                <option value="ERROR">Errors</option>
              </select>
            </div>
          </div>

          <div className="filter-group">
            <label>Severity</label>
            <div className="input-wrapper">
              <i className="fas fa-signal"></i>
              <select
                value={filters.severity}
                onChange={(e) => handleFilterChange('severity', e.target.value)}
              >
                <option value="">All Severities</option>
                <option value="ERROR">Error</option>
                <option value="WARNING">Warning</option>
                <option value="INFO">Info</option>
              </select>
            </div>
          </div>

          <div className="filter-group">
            <label>Result Limit</label>
            <div className="input-wrapper">
              <i className="fas fa-list-ol"></i>
              <select
                value={filters.limit}
                onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
              >
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="200">200</option>
              </select>
            </div>
          </div>

          <div className="filter-group stretch">
            <label>Search</label>
            <div className="input-wrapper">
              <i className="fas fa-search"></i>
              <input
                type="text"
                placeholder="Search by action, user, or description"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="logs-panel">
        <div className="logs-panel-header">
          <div>
            <h2>Activity Timeline</h2>
            <p>A chronological view of noteworthy application events.</p>
          </div>
          <span className="logs-count">{filteredLogs.length} events</span>
        </div>

        {loading ? (
          <div className="loading-state">
            <i className="fas fa-spinner fa-spin"></i>
            <p>Loading system logs...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-inbox"></i>
            <p>No logs found matching your criteria</p>
          </div>
        ) : (
          <div className="logs-timeline">
            {filteredLogs.map((log) => (
              <article key={log.id} className="timeline-entry">
                <div 
                  className="timeline-dot"
                  style={{ borderColor: getSeverityColor(log.severity) }}
                >
                  <i 
                    className={getCategoryIcon(log.category)}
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
                    </div>
                    <div className="timeline-date">
                      <span>{formatTimestamp(log.timestamp)}</span>
                      <small>{getTimeAgo(log.timestamp)}</small>
                    </div>
                  </div>

                  <p className="timeline-description">{log.description}</p>

                  <div className="timeline-tags">
                    <span>
                      <i className="fas fa-user"></i>
                      {log.userEmail} ({log.userRole})
                    </span>
                    <span>
                      <i className="fas fa-tag"></i>
                      {log.category}
                    </span>
                  </div>

                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  );
};

export default SystemLogs;
