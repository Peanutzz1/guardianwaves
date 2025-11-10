import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, doc, updateDoc, deleteDoc, getDoc, setDoc, query, where } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { customAuthService } from '../services/customAuthService';
import archiveService from '../services/archiveService';
import { toast } from 'react-toastify';
import '../styles/client-accounts.css';

function ClientAccounts() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [filteredClients, setFilteredClients] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedClient, setSelectedClient] = useState(null);
  const [showAccountDetails, setShowAccountDetails] = useState(false);
  const [accountStatus, setAccountStatus] = useState('all'); // 'all', 'active', 'inactive', 'suspended'
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newClient, setNewClient] = useState({
    name: '',
    email: '',
    role: 'client',
    vesselName: '',
    password: ''
  });

  useEffect(() => {
    const checkUserRoleAndFetchClients = async () => {
      if (user) {
        try {
          // Check if user is admin using custom auth
          if (user.role !== 'admin') {
            toast.error('Access denied. Admin privileges required.');
            navigate('/dashboard');
            return;
          }
          
          // If admin, fetch clients
          fetchClients();
        } catch (error) {
          console.error('Error checking user role:', error);
          toast.error('Error verifying permissions. Please try again.');
          navigate('/dashboard');
        }
      }
    };

    checkUserRoleAndFetchClients();
  }, [user, navigate]);

  useEffect(() => {
    let filtered = clients;

    // Apply search filter
    if (searchTerm.trim() !== '') {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(client => {
        return (
          client.name?.toLowerCase().includes(searchLower) ||
          client.email?.toLowerCase().includes(searchLower) ||
          client.vesselName?.toLowerCase().includes(searchLower) ||
          client.role?.toLowerCase().includes(searchLower) ||
          client.password?.toLowerCase().includes(searchLower)
        );
      });
    }

    // Apply account status filter
    if (accountStatus !== 'all') {
      filtered = filtered.filter(client => {
        const status = client.accountStatus || 'active';
        return status === accountStatus;
      });
    }

    setFilteredClients(filtered);
  }, [searchTerm, accountStatus, clients]);

  // Function to fetch vessel names for a specific client
  const fetchVesselNamesForClient = async (clientId) => {
    try {
      // Get the client document to check vessel access
      const clientDoc = await getDoc(doc(db, 'client', clientId));
      if (!clientDoc.exists()) {
        return 'N/A';
      }

      const clientData = clientDoc.data();
      const vesselAccess = clientData.vesselAccess || [];
      
      // Filter for active access and get vessel names
      const activeVesselNames = vesselAccess
        .filter(access => access.isActive)
        .map(access => access.vesselName)
        .filter(name => name && name !== 'N/A');

      return activeVesselNames.length > 0 ? activeVesselNames.join(', ') : 'N/A';
    } catch (error) {
      console.error('Error fetching vessel names for client:', clientId, error);
      return 'N/A';
    }
  };

  const fetchClients = async () => {
    try {
      setLoading(true);
      
      console.log('🔍 Attempting to fetch from client collection...');
      
      // Try to fetch all client documents from the 'client' collection
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      
      const allClients = await Promise.all(
        clientsSnapshot.docs
          .filter(doc => !doc.data().isSoftDeleted) // Filter out soft-deleted clients
          .map(async (doc) => {
            const clientData = doc.data();
            const vesselNames = await fetchVesselNamesForClient(doc.id);
            
            return {
              id: doc.id,
              name: clientData.email || clientData.username || 'N/A', // Use email as display name
              email: clientData.email || 'N/A',
              role: clientData.role || 'client',
              vesselAccess: clientData.vesselAccess || [], // Include vessel access array
              password: clientData.password || 'N/A',
              accountStatus: clientData.accountStatus || 'active',
              createdAt: clientData.createdAt || new Date().toISOString(),
              lastUpdated: clientData.lastUpdated || new Date().toISOString(),
              // Additional fields for future use
              firstName: clientData.firstName || '',
              lastName: clientData.lastName || '',
              company: clientData.company || '',
              vesselIMO: clientData.vesselIMO || '',
              phoneNumber: clientData.phoneNumber || '',
              isEmailVerified: clientData.isEmailVerified || false
            };
          })
      );
      
      console.log('🔍 DEBUG: All client users:', allClients.length);
      console.log('🔍 DEBUG: Client data:', allClients);
      console.log('🔍 DEBUG: Account statuses:', allClients.map(c => ({ id: c.id, name: c.name, status: c.accountStatus })));
      
      setClients(allClients);
      setFilteredClients(allClients);
    } catch (error) {
      console.error('Error fetching clients:', error);
      
      // Check if it's a permissions error
      if (error.code === 'permission-denied' || error.message.includes('permissions')) {
        toast.error('Permission denied. Please update Firestore security rules to allow access to the "client" collection.');
        console.log('🔧 SOLUTION: Update Firestore security rules. See firestore-security-rules.txt for the required rules.');
      } else {
        toast.error('Failed to fetch client accounts: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    
    if (!newClient.name || !newClient.email || !newClient.password) {
      toast.error('Please fill in username, email, and password fields');
      return;
    }

    if (newClient.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    // Add email validation
    if (!newClient.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      toast.error('Please enter a valid email address');
      return;
    }

    try {
      setLoading(true);
      
      // Use custom auth service to create client account
      const result = await customAuthService.createClientAccount({
        username: newClient.email, // Use email as username
        email: newClient.email,
        password: newClient.password,
        vesselName: newClient.vesselName || '',
        role: newClient.role,
        createdBy: user.uid,
        accountStatus: 'active',
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      });
      
      if (result.success) {
        toast.success('Client account created successfully');
        setShowCreateModal(false);
        setNewClient({
          name: '',
          email: '',
          role: 'client',
          vesselName: '',
          password: ''
        });
        
        // Refresh the list
        fetchClients();
      } else {
        toast.error('Failed to create client account: ' + result.error);
      }
    } catch (error) {
      console.error('Error creating client:', error);
      toast.error('Failed to create client account: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleViewAccount = (client) => {
    setSelectedClient(client);
    setShowAccountDetails(true);
  };

  const handleUpdateAccountStatus = async (clientId, newStatus) => {
    try {
      console.log(`🔄 Updating client ${clientId} status to ${newStatus}`);
      
      await updateDoc(doc(db, 'client', clientId), {
        accountStatus: newStatus,
        lastUpdated: new Date().toISOString()
      });
      
      console.log(`✅ Successfully updated client ${clientId} status to ${newStatus}`);
      toast.success(`Account status updated to ${newStatus}`);
      fetchClients(); // Refresh the list
    } catch (error) {
      console.error('❌ Error updating account status:', error);
      toast.error('Failed to update account status: ' + error.message);
    }
  };

  const handleDeleteClient = async (clientId) => {
    if (!user) {
      toast.error('You must be logged in to delete client accounts');
      return;
    }

    const client = clients.find(c => c.id === clientId);
    if (!client) {
      toast.error('Client not found');
      return;
    }

    const deletionReason = prompt(
      'Please provide a reason for deleting this client account (optional):\n\n' +
      `Company: ${client.companyName || 'Unknown'}\n` +
      `Contact: ${client.contactPerson || 'Unknown'}\n` +
      `Email: ${client.email || 'Unknown'}`
    );

    if (!window.confirm('Are you sure you want to delete this client account?\n\nThis will archive the client account and it can be recovered anytime.')) {
      return;
    }

    try {
      console.log(`🗑️ Soft deleting client: ${clientId}`);

      // Archive the client (soft delete)
      const adminInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };

      await archiveService.archiveEntity(
        'clients',
        clientId,
        client,
        deletionReason || 'Deleted by admin',
        adminInfo,
        {
          companyName: client.companyName || 'Unknown',
          contactPerson: client.contactPerson || 'Unknown',
          email: client.email || 'Unknown',
          phoneNumber: client.phoneNumber || 'Unknown'
        }
      );

      toast.success('Client account archived successfully. Can be recovered anytime.');
      fetchClients(); // Refresh the list
    } catch (error) {
      console.error('Error archiving client:', error);
      toast.error('Failed to archive client account: ' + error.message);
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      active: { class: 'status-active', text: 'Active' },
      inactive: { class: 'status-inactive', text: 'Inactive' },
      suspended: { class: 'status-suspended', text: 'Suspended' }
    };
    
    const config = statusConfig[status] || statusConfig.active;
    return <span className={`status-badge ${config.class}`}>{config.text}</span>;
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    
    try {
      let dateObj;
      if (date.seconds) {
        dateObj = new Date(date.seconds * 1000);
      } else if (date.toDate) {
        dateObj = date.toDate();
      } else {
        dateObj = new Date(date);
      }
      
      return dateObj.toLocaleDateString();
    } catch (error) {
      return 'Invalid Date';
    }
  };

  if (loading) {
    return (
      <div className="client-accounts-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading client accounts...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="client-accounts-container">
      {/* Header */}
      <div className="page-header">
        <div className="header-content">
          <h1>Client Accounts</h1>
          <p>Manage client user accounts and login credentials</p>
        </div>
        <div className="header-actions">
          <button 
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            <i className="fas fa-plus"></i>
            Create New Client
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <div className="search-filter">
          <div className="search-input">
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search clients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        
        <div className="status-filter">
          <select
            value={accountStatus}
            onChange={(e) => setAccountStatus(e.target.value)}
            className="status-select"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      {/* Clients Table */}
      <div className="clients-table-container">
        <div className="table-header">
          <h3>Client Accounts ({filteredClients.length})</h3>
        </div>
        
        {filteredClients.length === 0 ? (
          <div className="no-data">
            <i className="fas fa-users"></i>
            <p>No client accounts found</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Vessel Name</th>
                  <th>Account Status</th>
                  <th>Created Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => (
                  <tr key={client.id}>
                    <td>
                      <div className="client-info">
                        <strong>{client.name || 'N/A'}</strong>
                        <span className="client-role">{client.role || 'client'}</span>
                      </div>
                    </td>
                    <td>{client.email || 'N/A'}</td>
                    <td>
                      <span className="role-badge">{client.role || 'client'}</span>
                    </td>
                    <td>
                      {client.vesselAccess && client.vesselAccess.length > 0 
                        ? client.vesselAccess
                            .filter(access => access.isActive)
                            .map(access => access.vesselName)
                            .join(', ') 
                        : 'N/A'}
                    </td>
                    <td>{getStatusBadge(client.accountStatus || 'active')}</td>
                    <td>{formatDate(client.createdAt)}</td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn btn-sm btn-info"
                          onClick={() => handleViewAccount(client)}
                          title="View Account Details"
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                        <button
                          className="btn btn-sm btn-warning"
                          onClick={() => handleUpdateAccountStatus(client.id, 'inactive')}
                          title="Deactivate Account"
                          disabled={client.accountStatus === 'inactive'}
                        >
                          <i className="fas fa-pause"></i>
                        </button>
                        <button
                          className="btn btn-sm btn-success"
                          onClick={() => handleUpdateAccountStatus(client.id, 'active')}
                          title="Activate Account"
                          disabled={client.accountStatus === 'active'}
                        >
                          <i className="fas fa-play"></i>
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDeleteClient(client.id)}
                          title="Delete Account"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Client Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Client Account</h3>
              <button 
                className="modal-close"
                onClick={() => setShowCreateModal(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-body">
              <form onSubmit={handleCreateClient}>
                <div className="form-group">
                  <label>Username *</label>
                  <input
                    type="text"
                    value={newClient.name}
                    onChange={(e) => setNewClient({...newClient, name: e.target.value})}
                    placeholder="Enter username"
                    required
                  />
                </div>
                
                <div className="form-group">
                  <label>Email Address *</label>
                  <input
                    type="email"
                    value={newClient.email}
                    onChange={(e) => setNewClient({...newClient, email: e.target.value})}
                    placeholder="Enter email address"
                    required
                  />
                </div>
                
                <div className="form-group">
                  <label>Role</label>
                  <select
                    value={newClient.role}
                    onChange={(e) => setNewClient({...newClient, role: e.target.value})}
                  >
                    <option value="client">Client</option>
                    <option value="officer">Officer</option>
                  </select>
                </div>
                
                <div className="form-group">
                  <label>Vessel Name</label>
                  <input
                    type="text"
                    value={newClient.vesselName}
                    onChange={(e) => setNewClient({...newClient, vesselName: e.target.value})}
                    placeholder="Enter vessel name"
                  />
                </div>
                
                <div className="form-group">
                  <label>Password *</label>
                  <input
                    type="password"
                    value={newClient.password}
                    onChange={(e) => setNewClient({...newClient, password: e.target.value})}
                    placeholder="Minimum 6 characters"
                    required
                  />
                </div>
                
                <div className="modal-footer">
                  <button 
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                  >
                    Create Account
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Account Details Modal */}
      {showAccountDetails && selectedClient && (
        <div className="modal-overlay" onClick={() => setShowAccountDetails(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Account Details - {selectedClient.name}</h3>
              <button 
                className="modal-close"
                onClick={() => setShowAccountDetails(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-body">
              <div className="account-details-grid">
                <div className="detail-group">
                  <label>Personal Information</label>
                  <div className="detail-content">
                    <p><strong>Name:</strong> {selectedClient.name || 'N/A'}</p>
                    <p><strong>Email:</strong> {selectedClient.email || 'N/A'}</p>
                    <p><strong>Vessel Name:</strong> {selectedClient.vesselName || 'N/A'}</p>
                    <p><strong>Role:</strong> {selectedClient.role || 'N/A'}</p>
                  </div>
                </div>
                
                <div className="detail-group">
                  <label>Account Information</label>
                  <div className="detail-content">
                    <p><strong>Status:</strong> {getStatusBadge(selectedClient.accountStatus || 'active')}</p>
                    <p><strong>Created:</strong> {formatDate(selectedClient.createdAt)}</p>
                    <p><strong>Last Updated:</strong> {formatDate(selectedClient.lastUpdated)}</p>
                    <p><strong>Created By:</strong> {selectedClient.createdBy || 'System'}</p>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button 
                className="btn btn-secondary"
                onClick={() => setShowAccountDetails(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ClientAccounts;
