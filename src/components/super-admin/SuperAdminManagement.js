import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import superAdminService from '../../services/superAdminService';
import '../../styles/admin-management.css';

const SuperAdminManagement = () => {
  const { user } = useAuth();
  const [superAdmins, setSuperAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    fullName: '',
    password: ''
  });

  useEffect(() => {
    loadSuperAdmins();
  }, []);

  const loadSuperAdmins = async () => {
    try {
      setLoading(true);
      const admins = await superAdminService.getAllSuperAdmins();
      setSuperAdmins(admins);
      setError(null);
    } catch (err) {
      console.error('Error loading super admins:', err);
      setError('Failed to load super administrators');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSuperAdmin = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await superAdminService.createSuperAdmin(formData);
      await loadSuperAdmins();
      setShowCreateModal(false);
      setFormData({
        email: '',
        username: '',
        fullName: '',
        password: ''
      });
      setError(null);
    } catch (err) {
      console.error('Error creating super admin:', err);
      setError(err.message || 'Failed to create super administrator');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (adminId, currentStatus) => {
    try {
      setLoading(true);
      await superAdminService.updateSuperAdminStatus(adminId, currentStatus === 'active' ? 'inactive' : 'active');
      await loadSuperAdmins();
      setError(null);
    } catch (err) {
      console.error('Error toggling super admin status:', err);
      setError(err.message || 'Failed to update super administrator status');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !superAdmins.length) {
    return (
      <div className="admin-management loading">
        <div className="loading-spinner"></div>
        <p>Loading super administrators...</p>
      </div>
    );
  }

  return (
    <div className="admin-management">
      <div className="admin-header">
        <h2>Super Administrator Management</h2>
        <button 
          className="super-admin-btn super-admin-btn-primary"
          onClick={() => setShowCreateModal(true)}
        >
          <i className="fas fa-plus"></i> Create Super Admin
        </button>
      </div>

      {error && (
        <div className="error-message">
          <i className="fas fa-exclamation-circle"></i>
          {error}
        </div>
      )}

      <div className="admin-list">
        {superAdmins.map(admin => (
          <div key={admin.id} className="admin-card">
            <div className="admin-info">
              <div className="admin-avatar">
                {admin.fullName?.charAt(0) || admin.username?.charAt(0)}
              </div>
              <div className="admin-details">
                <h3>{admin.fullName}</h3>
                <p className="admin-email">{admin.email}</p>
                <p className="admin-username">@{admin.username}</p>
              </div>
            </div>

            <div className="admin-status">
              <span className={`status-badge ${admin.status}`}>
                {admin.status}
              </span>
            </div>

            <div className="admin-permissions">
              <span className="permission-summary">
                <i className="fas fa-crown"></i>
                Full System Access
              </span>
            </div>

            {/* Don't show status toggle for current user */}
            {user.email !== admin.email && (
              <div className="admin-actions">
                <button 
                  className={`action-btn ${admin.status === 'active' ? 'deactivate' : 'activate'}`}
                  onClick={() => handleToggleStatus(admin.id, admin.status)}
                >
                  <i className={`fas fa-${admin.status === 'active' ? 'ban' : 'check-circle'}`}></i>
                  {admin.status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create Super Admin Modal */}
      {showCreateModal && (
        <div className="modal">
          <div className="modal-content">
            <h2>Create Super Administrator</h2>
            <form onSubmit={handleCreateSuperAdmin}>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Username</label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({...formData, username: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                  required
                />
              </div>
              <div className="form-info">
                <p>Super Administrators automatically have full system access and all permissions.</p>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="super-admin-btn super-admin-btn-primary">
                  Create Super Administrator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminManagement;
