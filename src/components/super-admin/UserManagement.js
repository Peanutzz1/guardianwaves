import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import superAdminService from '../../services/superAdminService';
import { toast } from 'react-toastify';
import '../../styles/super-admin-components.css';

const UserManagement = () => {
  const { user } = useAuth();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [filteredClients, setFilteredClients] = useState([]);

  useEffect(() => {
    loadClients();
  }, []);

  useEffect(() => {
    filterClients();
  }, [clients, searchTerm, statusFilter]);

  const loadClients = async () => {
    try {
      setLoading(true);
      const clientsData = await superAdminService.getAllClients();
      setClients(clientsData);
    } catch (error) {
      console.error('Error loading clients:', error);
      toast.error('Failed to load client accounts');
    } finally {
      setLoading(false);
    }
  };

  const filterClients = () => {
    let filtered = clients;

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(client => 
        client.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        client.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        client.fullName?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(client => client.accountStatus === statusFilter);
    }

    setFilteredClients(filtered);
  };

  const handleStatusChange = async (clientId, newStatus) => {
    try {
      console.log('🔄 Attempting to update client status:', { clientId, newStatus });
      
      // Update client status in Firestore
      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('../../config/firebase');
      
      console.log('📝 Updating document in Firestore...');
      await updateDoc(doc(db, 'client', clientId), {
        accountStatus: newStatus,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.uid || 'super_admin'
      });

      console.log('✅ Successfully updated client status in Firestore');

      // Show appropriate success message based on status
      let statusMessage = '';
      if (newStatus === 'active') {
        statusMessage = 'activated';
      } else if (newStatus === 'inactive') {
        statusMessage = 'deactivated';
      } else if (newStatus === 'suspended') {
        statusMessage = 'suspended';
      } else {
        statusMessage = 'updated to ' + newStatus;
      }

      toast.success(`Client account has been ${statusMessage}. User will be logged out if they are currently logged in.`);
      loadClients();
    } catch (error) {
      console.error('❌ Error updating client status:', error);
      console.error('❌ Error code:', error.code);
      console.error('❌ Error message:', error.message);
      toast.error('Failed to update client status: ' + error.message);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return '#28a745';
      case 'inactive': return '#dc3545';
      case 'suspended': return '#ffc107';
      case 'pending': return '#17a2b8';
      default: return '#6c757d';
    }
  };

  if (loading) {
    return <div className="loading">Loading client accounts...</div>;
  }

  return (
    <div className="user-management super-admin-components">
      <div className="section-header">
        <h2>User Management</h2>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={loadClients}>
            <i className="fas fa-sync-alt"></i>
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <div className="filters-grid">
          <div className="filter-item">
            <label>Search Users</label>
            <input
              type="text"
              placeholder="Search by email, username, or name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="filter-item">
            <label>Status Filter</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="users-section">
        <h3>Client Accounts ({filteredClients.length} of {clients.length})</h3>
        <div className="users-table">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Username</th>
                <th>Status</th>
                <th>Email Verified</th>
                <th>Created</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.map(client => (
                <tr key={client.id}>
                  <td>{client.fullName || 'N/A'}</td>
                  <td>{client.email}</td>
                  <td>{client.username}</td>
                  <td>
                    <span 
                      className="status-badge"
                      style={{ backgroundColor: getStatusColor(client.accountStatus) }}
                    >
                      {client.accountStatus || 'unknown'}
                    </span>
                  </td>
                  <td>
                    <span className={`verification-badge ${client.emailVerified ? 'verified' : 'unverified'}`}>
                      {client.emailVerified ? 'Verified' : 'Unverified'}
                    </span>
                  </td>
                  <td>{client.createdAt ? new Date(client.createdAt).toLocaleDateString() : 'N/A'}</td>
                  <td>{client.lastLogin ? new Date(client.lastLogin).toLocaleDateString() : 'Never'}</td>
                  <td>
                    <div className="action-buttons">
                      {client.accountStatus === 'active' ? (
                        <>
                          <button 
                            className="btn btn-warning btn-sm"
                            onClick={() => handleStatusChange(client.id, 'inactive')}
                          >
                            Deactivate
                          </button>
                          <button 
                            className="btn btn-danger btn-sm"
                            onClick={() => handleStatusChange(client.id, 'suspended')}
                          >
                            Suspend
                          </button>
                        </>
                      ) : client.accountStatus === 'suspended' ? (
                        <button 
                          className="btn btn-success btn-sm"
                          onClick={() => handleStatusChange(client.id, 'active')}
                        >
                          Unsuspend
                        </button>
                      ) : (
                        <button 
                          className="btn btn-success btn-sm"
                          onClick={() => handleStatusChange(client.id, 'active')}
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredClients.length === 0 && (
          <div className="no-users">
            <i className="fas fa-users"></i>
            <p>No users found matching your criteria</p>
          </div>
        )}
      </div>

      {/* User Statistics */}
      <div className="user-statistics">
        <h3>User Statistics</h3>
        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-label">Total Users</span>
            <span className="stat-value">{clients.length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Active Users</span>
            <span className="stat-value">{clients.filter(c => c.accountStatus === 'active').length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Inactive Users</span>
            <span className="stat-value">{clients.filter(c => c.accountStatus === 'inactive').length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Suspended Users</span>
            <span className="stat-value">{clients.filter(c => c.accountStatus === 'suspended').length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Verified Users</span>
            <span className="stat-value">{clients.filter(c => c.emailVerified).length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Unverified Users</span>
            <span className="stat-value">{clients.filter(c => !c.emailVerified).length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserManagement;
