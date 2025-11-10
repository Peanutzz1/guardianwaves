import React, { useState } from 'react';
import '../../styles/super-admin.css';
import superAdminService from '../../services/superAdminService';

const SystemStatistics = ({ stats, onRefresh }) => {
  // Calculate total active vessel access
  const totalActiveAccess = stats?.totalClientsWithAccess || 0;
  
  // Modal states
  const [showVesselsModal, setShowVesselsModal] = useState(false);
  const [showClientsModal, setShowClientsModal] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [showCertificatesModal, setShowCertificatesModal] = useState(false);
  const [showAdminsModal, setShowAdminsModal] = useState(false);
  
  // Data states
  const [vessels, setVessels] = useState([]);
  const [clients, setClients] = useState([]);
  const [accessDetails, setAccessDetails] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(false);

  // Load and show vessels
  const handleVesselsClick = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getAllVesselsDetails();
      setVessels(data);
      setShowVesselsModal(true);
    } catch (error) {
      console.error('Error loading vessels:', error);
      alert('Failed to load vessels. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Load and show clients
  const handleClientsClick = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getAllClientsDetails();
      setClients(data);
      setShowClientsModal(true);
    } catch (error) {
      console.error('Error loading clients:', error);
      alert('Failed to load clients. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Load and show active vessel access
  const handleAccessClick = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getActiveVesselAccessDetails();
      setAccessDetails(data);
      setShowAccessModal(true);
    } catch (error) {
      console.error('Error loading access details:', error);
      alert('Failed to load access details. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Load and show certificates
  const handleCertificatesClick = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getAllCertificatesDetails();
      setCertificates(data);
      setShowCertificatesModal(true);
    } catch (error) {
      console.error('Error loading certificates:', error);
      alert('Failed to load certificates. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Load and show admins
  const handleAdminsClick = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getAllAdminsDetails();
      setAdmins(data);
      setShowAdminsModal(true);
    } catch (error) {
      console.error('Error loading admins:', error);
      alert('Failed to load admins. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="system-overview-container">
      <div className="overview-header">
        <div className="overview-header-content">
          <h2>System Overview</h2>
          <p className="overview-subtitle">Real-time statistics of your maritime management system</p>
        </div>
        <button className="refresh-btn-modern" onClick={onRefresh}>
          <i className="fas fa-sync-alt"></i>
          <span>Refresh Data</span>
        </button>
      </div>

      <div className="overview-grid">
        {/* Vessel Statistics */}
        <div className="overview-card primary" onClick={handleVesselsClick} style={{ cursor: 'pointer' }}>
          <div className="card-icon">
            <i className="fas fa-ship"></i>
          </div>
          <div className="card-content">
            <div className="card-label">Total Vessels</div>
            <div className="card-value">{stats?.byCategory?.VESSEL || 0}</div>
            <div className="card-description">Click to view vessels →</div>
          </div>
        </div>

        {/* Client Statistics */}
        <div className="overview-card success" onClick={handleClientsClick} style={{ cursor: 'pointer' }}>
          <div className="card-icon">
            <i className="fas fa-users"></i>
          </div>
          <div className="card-content">
            <div className="card-label">Total Clients</div>
            <div className="card-value">{stats?.totalClients || 0}</div>
            <div className="card-description">Click to view clients →</div>
          </div>
        </div>

        {/* Vessel Access Statistics */}
        <div className="overview-card info" onClick={handleAccessClick} style={{ cursor: 'pointer' }}>
          <div className="card-icon">
            <i className="fas fa-key"></i>
          </div>
          <div className="card-content">
            <div className="card-label">Active Vessel Access</div>
            <div className="card-value">{totalActiveAccess}</div>
            <div className="card-description">Click to view access →</div>
          </div>
        </div>

        {/* Admin Statistics */}
        <div className="overview-card warning" onClick={handleAdminsClick} style={{ cursor: 'pointer' }}>
          <div className="card-icon">
            <i className="fas fa-user-shield"></i>
          </div>
          <div className="card-content">
            <div className="card-label">System Admins</div>
            <div className="card-value">{stats?.byCategory?.ADMIN || 0}</div>
            <div className="card-description">Click to view admins →</div>
          </div>
        </div>

        {/* Certificate Statistics */}
        <div className="overview-card secondary" onClick={handleCertificatesClick} style={{ cursor: 'pointer' }}>
          <div className="card-icon">
            <i className="fas fa-certificate"></i>
          </div>
          <div className="card-content">
            <div className="card-label">Total Certificates</div>
            <div className="card-value">{stats?.totalCertificates || 0}</div>
            <div className="card-description">Click to view certificates →</div>
          </div>
        </div>

        {/* System Logs */}
        <div className="overview-card accent">
          <div className="card-icon">
            <i className="fas fa-history"></i>
          </div>
          <div className="card-content">
            <div className="card-label">System Logs</div>
            <div className="card-value">{stats?.totalLogs || 0}</div>
            <div className="card-description">Total logged events</div>
          </div>
        </div>
      </div>

      {/* Activity Summary */}
      <div className="activity-section">
        <h3 className="section-title">
          <i className="fas fa-chart-line"></i>
          Recent Activity
        </h3>
        <div className="activity-grid">
          <div className="activity-item">
            <div className="activity-icon auth">
              <i className="fas fa-sign-in-alt"></i>
            </div>
            <div className="activity-details">
              <div className="activity-label">Authentication Events</div>
              <div className="activity-value">{stats?.byCategory?.AUTH || 0}</div>
            </div>
          </div>
          <div className="activity-item">
            <div className="activity-icon error">
              <i className="fas fa-times-circle"></i>
            </div>
            <div className="activity-details">
              <div className="activity-label">System Errors</div>
              <div className="activity-value">{stats?.byCategory?.ERROR || 0}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Vessels Modal */}
      {showVesselsModal && (
        <div className="modal-overlay" onClick={() => setShowVesselsModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><i className="fas fa-ship"></i> All Vessels</h3>
              <button className="close-btn" onClick={() => setShowVesselsModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {loading ? (
                <div className="loading">Loading vessels...</div>
              ) : vessels.length === 0 ? (
                <div className="no-data">No vessels found</div>
              ) : (
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Vessel Name</th>
                        <th>Official Number</th>
                        <th>IMO Number</th>
                        <th>Flag</th>
                        <th>Type</th>
                        <th>Gross Tonnage</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vessels.map((vessel, index) => (
                        <tr key={vessel.id || index}>
                          <td>{vessel.vesselName}</td>
                          <td>{vessel.officialNumber}</td>
                          <td>{vessel.imoNumber}</td>
                          <td>{vessel.flag}</td>
                          <td>{vessel.vesselType}</td>
                          <td>{vessel.grossTonnage}</td>
                          <td>
                            <span className={`status-badge ${vessel.submissionStatus}`}>
                              {vessel.submissionStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clients Modal */}
      {showClientsModal && (
        <div className="modal-overlay" onClick={() => setShowClientsModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><i className="fas fa-users"></i> All Clients</h3>
              <button className="close-btn" onClick={() => setShowClientsModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {loading ? (
                <div className="loading">Loading clients...</div>
              ) : clients.length === 0 ? (
                <div className="no-data">No clients found</div>
              ) : (
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Email</th>
                        <th>Company</th>
                        <th>Access Count</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clients.map((client, index) => (
                        <tr key={client.id || index}>
                          <td>{client.username}</td>
                          <td>{client.email}</td>
                          <td>{client.companyName}</td>
                          <td>{client.vesselAccess?.length || 0}</td>
                          <td>
                            <span className={`status-badge ${client.accountStatus}`}>
                              {client.accountStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Vessel Access Modal */}
      {showAccessModal && (
        <div className="modal-overlay" onClick={() => setShowAccessModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><i className="fas fa-key"></i> Active Vessel Access</h3>
              <button className="close-btn" onClick={() => setShowAccessModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {loading ? (
                <div className="loading">Loading access details...</div>
              ) : accessDetails.length === 0 ? (
                <div className="no-data">No active vessel access found</div>
              ) : (
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Vessel</th>
                        <th>Access Level</th>
                        <th>Granted At</th>
                        <th>Valid Until</th>
                        <th>Granted By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accessDetails.map((access, index) => (
                        <tr key={index}>
                          <td>
                            <div>
                              <div><strong>{access.clientUsername}</strong></div>
                              <div className="text-muted">{access.clientEmail}</div>
                            </div>
                          </td>
                          <td>{access.vesselName}</td>
                          <td><span className="status-badge">{access.accessLevel}</span></td>
                          <td>{access.grantedAt ? new Date(access.grantedAt).toLocaleDateString() : 'N/A'}</td>
                          <td>{access.validUntil ? new Date(access.validUntil).toLocaleDateString() : 'No expiry'}</td>
                          <td>{access.grantedBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Certificates Modal */}
      {showCertificatesModal && (
        <div className="modal-overlay" onClick={() => setShowCertificatesModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><i className="fas fa-certificate"></i> All Certificates</h3>
              <button className="close-btn" onClick={() => setShowCertificatesModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {loading ? (
                <div className="loading">Loading certificates...</div>
              ) : certificates.length === 0 ? (
                <div className="no-data">No certificates found</div>
              ) : (
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Vessel</th>
                        <th>Certificate Type</th>
                        <th>Certificate Number</th>
                        <th>Issued Date</th>
                        <th>Expiry Date</th>
                        <th>Issuing Authority</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {certificates.map((cert, index) => (
                        <tr key={cert.id || index}>
                          <td>{cert.vesselName}</td>
                          <td>{cert.certificateType}</td>
                          <td>{cert.certificateNumber}</td>
                          <td>{cert.dateIssued ? new Date(cert.dateIssued).toLocaleDateString() : 'N/A'}</td>
                          <td>{cert.dateExpiry ? new Date(cert.dateExpiry).toLocaleDateString() : 'N/A'}</td>
                          <td>{cert.issuingAuthority}</td>
                          <td>
                            <span className={`status-badge ${cert.status}`}>
                              {cert.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admins Modal */}
      {showAdminsModal && (
        <div className="modal-overlay" onClick={() => setShowAdminsModal(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><i className="fas fa-user-shield"></i> All Admins</h3>
              <button className="close-btn" onClick={() => setShowAdminsModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              {loading ? (
                <div className="loading">Loading admins...</div>
              ) : admins.length === 0 ? (
                <div className="no-data">No admins found</div>
              ) : (
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Email</th>
                        <th>Status</th>
                        <th>Last Login</th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map((admin, index) => (
                        <tr key={admin.id || index}>
                          <td>{admin.username}</td>
                          <td>{admin.email}</td>
                          <td>
                            <span className={`status-badge ${admin.status}`}>
                              {admin.status}
                            </span>
                          </td>
                          <td>{admin.lastLogin ? new Date(admin.lastLogin).toLocaleString() : 'Never'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemStatistics;