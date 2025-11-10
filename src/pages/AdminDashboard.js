import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import VesselAccessRequestManager from '../components/admin/VesselAccessRequestManager';
import VesselAccessManager from '../components/admin/VesselAccessManager';
import '../styles/admin-dashboard.css';

const AdminDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('requests');

  // Check if user is admin
  const isAdmin = user?.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="admin-dashboard">
        <div className="access-denied">
          <h1>Access Denied</h1>
          <p>You don't have permission to access the admin dashboard.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-header">
        <h1>Admin Dashboard</h1>
        <p>Manage vessel access requests and user permissions</p>
      </div>

      <div className="admin-tabs">
        <button
          className={`tab-button ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => setActiveTab('requests')}
        >
          <i className="fas fa-hand-paper"></i>
          Access Requests
        </button>
        <button
          className={`tab-button ${activeTab === 'access' ? 'active' : ''}`}
          onClick={() => setActiveTab('access')}
        >
          <i className="fas fa-users"></i>
          Vessel Access
        </button>
      </div>

      <div className="admin-content">
        {activeTab === 'requests' && (
          <div className="tab-content">
            <VesselAccessRequestManager />
          </div>
        )}
        
        {activeTab === 'access' && (
          <div className="tab-content">
            <VesselAccessManager />
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
