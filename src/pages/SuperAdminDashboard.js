import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import superAdminService from '../services/superAdminService';
import AdminManagement from '../components/super-admin/AdminManagement';
import SuperAdminManagement from '../components/super-admin/SuperAdminManagement';
import SystemSettings from '../components/super-admin/SystemSettings';
import AuditLogs from '../components/super-admin/AuditLogs';
import SystemStatistics from '../components/super-admin/SystemStatistics';
import UserManagement from '../components/super-admin/UserManagement';
import '../styles/super-admin.css';

const SuperAdminDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('statistics');
  const [loading, setLoading] = useState(true);
  const [systemStats, setSystemStats] = useState(null);

  // Check if user is super admin
  const isSuperAdmin = user?.role === 'super_admin';

  useEffect(() => {
    if (!isSuperAdmin) {
      navigate('/dashboard');
      return;
    }

    loadSystemStatistics();
  }, [isSuperAdmin, navigate]);

  const loadSystemStatistics = useCallback(async () => {
    try {
      setLoading(true);
      const stats = await superAdminService.getSystemStatistics();
      setSystemStats(stats);
    } catch (error) {
      console.error('Error loading system statistics:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  if (!isSuperAdmin) {
    return (
      <div className="super-admin-container">
        <div className="super-admin-content">
          <div className="super-admin-card">
            <h1>Access Denied</h1>
            <p>You don't have permission to access the Super Admin dashboard.</p>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="super-admin-container">
        <div className="super-admin-content">
          <div className="super-admin-card" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '300px' }}>
            <div style={{ textAlign: 'center' }}>
              <div className="loading-spinner"></div>
              <p>Loading Super Admin Dashboard...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="super-admin-container">
      <div className="super-admin-sidebar">
        <div className="super-admin-logo">
          <img src="/waveslogo.png" alt="Guardian Waves Logo" />
          <div>
            <div className="super-admin-logo-text">Guardian Waves</div>
            <div className="super-admin-badge">SUPER ADMIN</div>
          </div>
        </div>
        
          <nav className="super-admin-nav">
            <div className="nav-main">
              <a 
                href="#statistics"
                className={`super-admin-nav-item ${activeTab === 'statistics' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('statistics'); }}
              >
                <i className="fas fa-chart-bar"></i>
                <span>System Statistics</span>
              </a>
              <a 
                href="#admins"
                className={`super-admin-nav-item ${activeTab === 'admins' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('admins'); }}
              >
                <i className="fas fa-users-cog"></i>
                <span>Admin Management</span>
              </a>
              <a 
                href="#users"
                className={`super-admin-nav-item ${activeTab === 'users' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('users'); }}
              >
                <i className="fas fa-users"></i>
                <span>User Management</span>
              </a>
              <a 
                href="#settings"
                className={`super-admin-nav-item ${activeTab === 'settings' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('settings'); }}
              >
                <i className="fas fa-cogs"></i>
                <span>System Settings</span>
              </a>
              <a 
                href="#audit"
                className={`super-admin-nav-item ${activeTab === 'audit' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('audit'); }}
              >
                <i className="fas fa-history"></i>
                <span>Audit Logs</span>
              </a>
              <a 
                href="/dashboard"
                className="super-admin-nav-item"
                onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }}
              >
                <i className="fas fa-arrow-left"></i>
                <span>Back to Dashboard</span>
              </a>
            </div>
            
            <div className="nav-footer">
              <div className="user-info">
                <div className="user-avatar">{user.username?.charAt(0).toUpperCase()}</div>
                <div className="user-details">
                  <div className="user-name">{user.username}</div>
                  <div className="user-role">Super Admin</div>
                </div>
              </div>
              <a 
                href="/logout"
                className="super-admin-nav-item logout-btn"
                onClick={(e) => { 
                  e.preventDefault(); 
                  logout();
                  navigate('/login');
                }}
              >
                <i className="fas fa-sign-out-alt"></i>
                <span>Logout</span>
              </a>
            </div>
          </nav>
      </div>

      <div className="super-admin-content">
        <div className="super-admin-header">
          <h1 className="super-admin-title">Super Admin Dashboard</h1>
          <p className="super-admin-subtitle">Manage system administrators, settings, and monitor system activity</p>
        </div>

        <div className="super-admin-card">
          {activeTab === 'statistics' && (
            <SystemStatistics stats={systemStats} onRefresh={loadSystemStatistics} />
          )}
          
              {activeTab === 'admins' && (
                <>
                  <SuperAdminManagement />
                  <AdminManagement />
                </>
              )}
          
          {activeTab === 'users' && (
            <UserManagement />
          )}
          
          {activeTab === 'settings' && (
            <SystemSettings />
          )}
          
          {activeTab === 'audit' && (
            <AuditLogs />
          )}
        </div>
      </div>
    </div>
  );
};

export default SuperAdminDashboard;