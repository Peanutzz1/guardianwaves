import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import loggingService from '../../services/loggingService';
import ClientLayout from '../ClientLayout';
import '../../styles/vessel-audit-log.css';

const VesselAuditLog = ({ vessel }) => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [userVessels, setUserVessels] = useState([]);
  const [selectedVesselId, setSelectedVesselId] = useState('');
  const [filters, setFilters] = useState({
    category: '',
    action: ''
  });
  const [backfilling, setBackfilling] = useState(false);
  const [expandedItems, setExpandedItems] = useState({});

  console.log('🔍 VesselAuditLog mounted with vessel:', vessel);

  const fetchUserVessels = useCallback(async () => {
    try {
      console.log('🔍 Fetching user vessels for user:', user.uid);
      setLoading(true);
      
      const allVessels = [];
      
      // First, fetch owned vessels from the vessels collection
      const vesselsQuery = query(collection(db, 'vessels'), where('userId', '==', user.uid));
      const vesselsSnapshot = await getDocs(vesselsQuery);
      
      vesselsSnapshot.forEach(doc => {
        const data = doc.data();
        allVessels.push({
          id: doc.id,
          name: data.vesselName,
          isOwned: true
        });
      });
      
      console.log('🚢 Found owned vessels:', allVessels.length);
      
      // Then, fetch accessible vessels from the client document
      const userRef = doc(db, 'client', user.uid);
      const userDoc = await getDoc(userRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        console.log('📋 User data:', userData);
        const vesselAccess = userData.vesselAccess || [];
        
        for (const access of vesselAccess) {
          if (access.isActive && access.vesselId) {
            // Check if vessel already added (avoid duplicates)
            if (!allVessels.find(v => v.id === access.vesselId)) {
              allVessels.push({
                id: access.vesselId,
                name: access.vesselName,
                isOwned: false
              });
            }
          }
        }
      }
      
      console.log('🚢 Total active vessels found:', allVessels.length);
      setUserVessels(allVessels);
      
      if (allVessels.length > 0) {
        console.log('🎯 Setting selected vessel to:', allVessels[0].id);
        setSelectedVesselId(allVessels[0].id);
      }
    } catch (error) {
      console.error('Error fetching user vessels:', error);
      setError('Failed to load vessel information');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const fetchVesselLogs = useCallback(async () => {
    const vesselId = vessel?.id || selectedVesselId;
    
    if (!vesselId) {
      console.error('❌ No vessel ID available');
      setError('No vessel selected');
      return;
    }

    try {
      console.log('🔄 Starting log fetch for vessel:', vesselId);
      setLoading(true);
      setError('');

      // Get logs for the vessel
      const vesselLogs = await loggingService.getLogs({
        vesselId: vesselId,
        category: filters.category || undefined,
        action: filters.action || undefined,
        limit: 100
      });

      console.log('📋 Retrieved logs:', vesselLogs);
      console.log('🔍 Current filters:', filters);
      console.log('🔍 Log details:', vesselLogs.map(log => ({
        id: log.id,
        action: log.action,
        category: log.category,
        vesselId: log.vesselId,
        timestamp: log.timestamp,
        description: log.description
      })));
      console.log('🔍 First few logs:', vesselLogs.slice(0, 3));

      // Filter logs by action if specified
      let filteredLogs = vesselLogs;
      if (filters.action) {
        console.log('🔍 Filtering by action:', filters.action);
        filteredLogs = vesselLogs.filter(log => log.action === filters.action);
        console.log('📋 Filtered logs:', filteredLogs);
      }

      // Sort logs by timestamp (newest first)
      const sortedLogs = filteredLogs.sort((a, b) => 
        new Date(b.timestamp) - new Date(a.timestamp)
      );

      setLogs(sortedLogs);
    } catch (error) {
      console.error('Error fetching vessel logs:', error);
      setError('Failed to load audit logs. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [vessel, selectedVesselId, filters]);

  // Fetch user's vessels when no vessel prop is provided
  useEffect(() => {
    if (!vessel && user) {
      console.log('🔍 No vessel prop provided, fetching user vessels...');
      fetchUserVessels();
    }
  }, [vessel, user, fetchUserVessels]);

  useEffect(() => {
    if (vessel && vessel.id) {
      console.log('🔍 Fetching logs for vessel:', vessel.id, vessel.vesselName);
      fetchVesselLogs();
    } else if (selectedVesselId) {
      console.log('🔍 Fetching logs for selected vessel:', selectedVesselId);
      fetchVesselLogs();
    }
  }, [vessel, selectedVesselId, filters, fetchVesselLogs]);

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
      alert('Audit logs backfilled successfully! Please refresh the page to see the logs.');
      
      // Refresh the logs
      if (selectedVesselId) {
        await fetchVesselLogs();
      }
    } catch (error) {
      console.error('❌ Error during audit log backfill:', error);
      alert('Error during backfill: ' + error.message);
    } finally {
      setBackfilling(false);
    }
  };

  const formatTimestamp = (timestamp) => {
    return new Date(timestamp).toLocaleString();
  };

  const toggleExpanded = (logId, fieldType) => {
    const key = `${logId}-${fieldType}`;
    setExpandedItems(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const renderExpandableList = (items, logId, fieldType, title, maxItems = 3) => {
    if (!items || items.length === 0) return null;
    
    const isExpanded = expandedItems[`${logId}-${fieldType}`];
    const shouldShowToggle = items.length > maxItems;
    const displayItems = shouldShowToggle && !isExpanded ? items.slice(0, maxItems) : items;
    
    return (
      <div>
        <strong>{title}:</strong>
        {displayItems.map((item, index) => (
          <div key={index} style={{ marginLeft: '10px', marginTop: '5px' }}>
            • {item}
          </div>
        ))}
        {shouldShowToggle && (
          <button 
            onClick={() => toggleExpanded(logId, fieldType)}
            style={{
              background: 'none',
              border: 'none',
              color: '#007bff',
              cursor: 'pointer',
              fontSize: '12px',
              marginLeft: '10px',
              marginTop: '5px',
              textDecoration: 'underline'
            }}
          >
            {isExpanded ? 'Show Less' : `Show More (${items.length - maxItems} more)`}
          </button>
        )}
      </div>
    );
  };

  const getActionColor = (action) => {
    switch (action) {
      case 'VESSEL_CREATED':
        return '#28a745'; // green
      case 'VESSEL_UPDATED':
        return '#007bff'; // blue
      case 'VESSEL_SUBMITTED':
        return '#17a2b8'; // cyan
      case 'VESSEL_ACCESS_GRANTED':
        return '#28a745'; // green
      case 'VESSEL_ACCESS_REVOKED':
        return '#dc3545'; // red
      case 'CERTIFICATE_UPDATED':
        return '#fd7e14'; // orange
      case 'LICENSE_UPDATED':
        return '#6f42c1'; // purple
      default:
        return '#6c757d'; // gray
    }
  };

  const renderMetadata = (metadata, logId) => {
    if (!metadata) return null;

    return (
      <div className="metadata-details">
        {metadata.updatedFields && (
          <div>
            <strong>Updated Fields:</strong> {metadata.updatedFields.join(', ')}
          </div>
        )}
        {metadata.accessLevel && (
          <div>
            <strong>Access Level:</strong> {metadata.accessLevel}
          </div>
        )}
        {metadata.validUntil && (
          <div>
            <strong>Valid Until:</strong> {formatTimestamp(metadata.validUntil)}
          </div>
        )}
        {metadata.revocationReason && (
          <div>
            <strong>Reason:</strong> {metadata.revocationReason}
          </div>
        )}
        {renderExpandableList(metadata.updatedCertificates, logId, 'certificates', 'Updated Certificates')}
        {renderExpandableList(metadata.updatedLicenses, logId, 'licenses', 'Updated Licenses')}
        {renderExpandableList(metadata.updatedOfficers, logId, 'officers', 'Updated Officers/Crew')}
        {metadata.certificateUpdates && metadata.certificateUpdates.length > 0 && (
          <div>
            <strong>Certificate Updates:</strong>
            {metadata.certificateUpdates.map((cert, index) => (
              <div key={index} style={{ marginLeft: '10px', marginTop: '5px' }}>
                • {cert.type}
                {cert.expiryDate && ` - Expiry: ${formatTimestamp(cert.expiryDate)}`}
                {cert.issueDate && ` - Issue: ${formatTimestamp(cert.issueDate)}`}
                {cert.certificateNumber && ` - #${cert.certificateNumber}`}
              </div>
            ))}
          </div>
        )}
        {metadata.licenseUpdates && metadata.licenseUpdates.length > 0 && (
          <div>
            <strong>License Updates:</strong>
            {metadata.licenseUpdates.map((license, index) => (
              <div key={index} style={{ marginLeft: '10px', marginTop: '5px' }}>
                • {license.type}
                {license.expiryDate && ` - Expiry: ${formatTimestamp(license.expiryDate)}`}
                {license.issueDate && ` - Issue: ${formatTimestamp(license.issueDate)}`}
                {license.licenseNumber && ` - #${license.licenseNumber}`}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (!vessel && userVessels.length === 0 && !loading) {
    return (
      <ClientLayout>
        <div className="vessel-audit-log">
          <div className="error">No vessels available</div>
        </div>
      </ClientLayout>
    );
  }

  const content = (
    <div className="vessel-audit-log">
      <div className="audit-log-header">
        <h3>Vessel Activity Log</h3>
        {user?.role === 'admin' && (
          <button 
            onClick={backfillAuditLogs}
            disabled={backfilling}
            className="backfill-btn"
            style={{
              padding: '8px 16px',
              backgroundColor: backfilling ? '#ccc' : '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: backfilling ? 'not-allowed' : 'pointer',
              marginRight: '10px'
            }}
          >
            {backfilling ? 'Backfilling...' : 'Backfill Logs'}
          </button>
        )}
        <div className="filters">
          {!vessel && userVessels.length > 0 ? (
            <select
              value={selectedVesselId}
              onChange={(e) => setSelectedVesselId(e.target.value)}
              className="vessel-select"
            >
              <option value="">Select a vessel</option>
              {userVessels.map(v => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="vessel-name">
              {vessel?.vesselName || 'Vessel Activity Log'}
            </div>
          )}
          <select
            value={filters.category}
            onChange={(e) => setFilters(prev => ({ ...prev, category: e.target.value }))}
          >
            <option value="">All Categories</option>
            <option value="VESSEL">Vessel Updates</option>
            <option value="VESSEL_ACCESS">Access Changes</option>
          </select>
          <select
            value={filters.action}
            onChange={(e) => setFilters(prev => ({ ...prev, action: e.target.value }))}
          >
            <option value="">All Actions</option>
            <option value="VESSEL_CREATED">Created</option>
            <option value="VESSEL_SUBMITTED">Submitted</option>
            <option value="VESSEL_UPDATED">Updated</option>
            <option value="VESSEL_ACCESS_GRANTED">Access Granted</option>
            <option value="VESSEL_ACCESS_REVOKED">Access Revoked</option>
            <option value="CERTIFICATE_UPDATED">Certificate Updated</option>
            <option value="LICENSE_UPDATED">License Updated</option>
          </select>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="no-logs">No audit logs found</div>
      ) : (
        <div className="audit-log-list">
          {logs.map((log, index) => (
            <div key={index} className="audit-log-item">
              <div className="log-header">
                <span className="timestamp">{formatTimestamp(log.timestamp)}</span>
                <span 
                  className="action"
                  style={{ color: getActionColor(log.action) }}
                >
                  {log.action}
                </span>
              </div>
              <div className="log-content">
                <div className="description">{log.description}</div>
                <div className="user-info">
                  By: {log.userEmail} ({log.userRole})
                </div>
                {renderMetadata(log.metadata, log.id)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // If vessel prop is provided, render without layout (embedded)
  // Otherwise, wrap with ClientLayout (standalone page)
  if (vessel) {
    if (loading) {
      return <div className="loading">Loading audit logs...</div>;
    }
    if (error) {
      return <div className="error">{error}</div>;
    }
    return content;
  }

  // Standalone page - wrap with layout
  if (loading) {
    return (
      <ClientLayout>
        <div className="loading">Loading audit logs...</div>
      </ClientLayout>
    );
  }

  if (error) {
    return (
      <ClientLayout>
        <div className="error">{error}</div>
      </ClientLayout>
    );
  }

  return <ClientLayout>{content}</ClientLayout>;
};

export default VesselAuditLog;
