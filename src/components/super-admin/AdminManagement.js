import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import superAdminService from '../../services/superAdminService';
import '../../styles/admin-management.css';

const AdminManagement = () => {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    fullName: '',
    password: '',
    permissions: {
      canManageVessels: true,
      canManageClients: true,
      canManageVesselAccess: true,
      canViewReports: true,
      canManageCertificates: true,
      canCreateClientAccounts: true
    }
  });

  useEffect(() => {
    loadAdmins();
  }, []);

  useEffect(() => {
    console.log('📊 showCreateModal state changed:', showCreateModal);
    if (showCreateModal) {
      console.log('✅ Modal should be visible now!');
    }
  }, [showCreateModal]);

  const loadAdmins = async () => {
    try {
      setLoading(true);
      const adminList = await superAdminService.getAllAdmins();
      setAdmins(adminList);
      setError(null);
    } catch (err) {
      console.error('Error loading admins:', err);
      setError('Failed to load administrators');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    console.log('🔵 openCreateModal called');
    setError(null);
    setFormData({
      email: '',
      username: '',
      fullName: '',
      password: '',
      permissions: {
        canManageVessels: true,
        canManageClients: true,
        canManageVesselAccess: true,
        canViewReports: true,
        canManageCertificates: true,
        canCreateClientAccounts: true
      }
    });
    console.log('🟢 Setting showCreateModal to true...');
    setShowCreateModal(true);
    console.log('✅ Modal state should now be true. showCreateModal:', true);
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    console.log('Form submitted with data:', { ...formData, password: '***' });
    try {
      setError(null);
      setLoading(true);
      console.log('Calling superAdminService.createAdmin...');
      const result = await superAdminService.createAdmin(formData);
      console.log('Admin created successfully:', result);
      await loadAdmins();
      setShowCreateModal(false);
      setFormData({
        email: '',
        username: '',
        fullName: '',
        password: '',
        permissions: {
          canManageVessels: true,
          canManageClients: true,
          canManageVesselAccess: true,
          canViewReports: true,
          canManageCertificates: true,
          canCreateClientAccounts: true
        }
      });
      alert('Administrator account created successfully!');
    } catch (err) {
      console.error('Error creating admin:', err);
      const errorMessage = err.message || 'Failed to create administrator. Please check the console for details.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAdmin = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await superAdminService.updateAdmin(selectedAdmin.id, formData);
      await loadAdmins();
      setShowEditModal(false);
      setSelectedAdmin(null);
    } catch (err) {
      console.error('Error updating admin:', err);
      setError('Failed to update administrator');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (adminId, currentStatus) => {
    try {
      setLoading(true);
      await superAdminService.updateAdminStatus(adminId, currentStatus === 'active' ? 'inactive' : 'active');
      await loadAdmins();
    } catch (err) {
      console.error('Error toggling admin status:', err);
      setError('Failed to update administrator status');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAdmin = async (adminId, adminEmail) => {
    // Confirm deletion
    const confirmDelete = window.confirm(
      `Are you sure you want to delete the administrator account "${adminEmail}"?\n\n` +
      `This action cannot be undone. The account will be permanently removed from the system.`
    );

    if (!confirmDelete) {
      return;
    }

    try {
      setLoading(true);
      await superAdminService.deleteAdmin(adminId, adminEmail, user);
      await loadAdmins();
      setError(null);
      // Show success message
      alert(`Administrator account "${adminEmail}" has been successfully deleted.`);
    } catch (err) {
      console.error('Error deleting admin:', err);
      setError('Failed to delete administrator. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (admin) => {
    setSelectedAdmin(admin);
    setFormData({
      email: admin.email,
      username: admin.username,
      fullName: admin.fullName,
      permissions: admin.permissions
    });
    setShowEditModal(true);
  };

  if (loading && !admins.length) {
    return (
      <div className="admin-management loading">
        <div className="loading-spinner"></div>
        <p>Loading administrators...</p>
      </div>
    );
  }

  return (
    <div className="admin-management">
      <div className="admin-header">
        <h2>Administrator Management</h2>
        <button 
          className="super-admin-btn super-admin-btn-primary"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('🔵 Button clicked!');
            openCreateModal();
          }}
          type="button"
          style={{ cursor: 'pointer', zIndex: 10, position: 'relative' }}
        >
          <i className="fas fa-plus"></i> Create Admin
        </button>
      </div>

      {error && (
        <div className="error-message">
          <i className="fas fa-exclamation-circle"></i>
          {error}
        </div>
      )}

      <div className="admin-list">
        {admins.map(admin => (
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
              {admin.permissions && (() => {
                const permissions = Object.entries(admin.permissions);
                const activePermissions = permissions.filter(([_, value]) => value);
                const totalPermissions = permissions.length;
                
                // Show summary if more than 3 permissions, otherwise show individually
                if (totalPermissions > 3) {
                  return (
                    <span className="permission-summary" title={`${activePermissions.length} of ${totalPermissions} permissions active`}>
                      <i className="fas fa-shield-alt"></i>
                      {activePermissions.length} Permissions
                    </span>
                  );
                } else {
                  return permissions.map(([key, value]) => (
                    <span 
                      key={key} 
                      className={`permission-badge ${value ? 'granted' : 'denied'}`}
                      title={key.replace(/([A-Z])/g, ' $1').trim()}
                    >
                      {key.replace(/([A-Z])/g, ' $1').replace('can ', '').trim()}
                    </span>
                  ));
                }
              })()}
              {!admin.permissions && (
                <span className="permission-badge denied">No permissions set</span>
              )}
            </div>

            <div className="admin-actions">
              <button 
                className="action-btn edit"
                onClick={() => openEditModal(admin)}
              >
                <i className="fas fa-edit"></i>
                Edit
              </button>
              <button 
                className={`action-btn ${admin.status === 'active' ? 'deactivate' : 'activate'}`}
                onClick={() => handleToggleStatus(admin.id, admin.status)}
              >
                <i className={`fas fa-${admin.status === 'active' ? 'ban' : 'check-circle'}`}></i>
                {admin.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
              <button 
                className="action-btn delete"
                onClick={() => handleDeleteAdmin(admin.id, admin.email)}
                title="Permanently delete this administrator account"
              >
                <i className="fas fa-trash-alt"></i>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create Admin Modal */}
      {showCreateModal && (
        <div 
          className="modal"
          style={{ 
            display: 'flex',
            zIndex: 10000,
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0
          }}
          onClick={(e) => {
            // Close modal when clicking on backdrop
            if (e.target === e.currentTarget) {
              console.log('🔴 Backdrop clicked - closing modal');
              setShowCreateModal(false);
              setError(null);
            }
          }}
        >
          <div 
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '20px',
              padding: '2rem',
              width: '100%',
              maxWidth: '500px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              position: 'relative',
              zIndex: 10001
            }}
          >
            <button
              type="button"
              onClick={() => {
                setShowCreateModal(false);
                setError(null);
              }}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                fontSize: '1.5rem',
                cursor: 'pointer',
                color: '#64748b',
                padding: '0.5rem',
                lineHeight: 1
              }}
              title="Close"
            >
              ×
            </button>
            <h2>Create Administrator</h2>
            {error && (
              <div className="error-message" style={{ marginTop: '1rem', marginBottom: '1rem' }}>
                <i className="fas fa-exclamation-circle"></i>
                {error}
              </div>
            )}
            <form onSubmit={handleCreateAdmin}>
              {/* Form fields */}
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
              <div className="form-group permissions">
                <label>Permissions</label>
                {Object.entries(formData.permissions).map(([key, value]) => (
                  <label key={key} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(e) => setFormData({
                        ...formData,
                        permissions: {
                          ...formData.permissions,
                          [key]: e.target.checked
                        }
                      })}
                    />
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </label>
                ))}
              </div>
              <div className="modal-actions">
                <button 
                  type="button" 
                  onClick={() => {
                    setShowCreateModal(false);
                    setError(null);
                  }}
                  disabled={loading}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="super-admin-btn super-admin-btn-primary"
                  disabled={loading}
                >
                  {loading ? 'Creating...' : 'Create Administrator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Admin Modal */}
      {showEditModal && (
        <div className="modal">
          <div className="modal-content">
            <h2>Edit Administrator</h2>
            <form onSubmit={handleUpdateAdmin}>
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
              <div className="form-group permissions">
                <label>Permissions</label>
                {Object.entries(formData.permissions).map(([key, value]) => (
                  <label key={key} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(e) => setFormData({
                        ...formData,
                        permissions: {
                          ...formData.permissions,
                          [key]: e.target.checked
                        }
                      })}
                    />
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </label>
                ))}
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setShowEditModal(false)}>Cancel</button>
                <button type="submit" className="super-admin-btn super-admin-btn-primary">
                  Update Administrator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminManagement;