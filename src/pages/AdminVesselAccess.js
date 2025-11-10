import React, { useState } from 'react';
import VesselAccessRequestManager from '../components/admin/VesselAccessRequestManager';
import VesselAccessManager from '../components/admin/VesselAccessManager';
import '../styles/admin-pages.css';

const AdminVesselAccess = () => {
  const [activeTab, setActiveTab] = useState('requests');

  return (
    <div className="admin-page">
      {/* Tab Navigation */}
      <div className="admin-tabs">
        <button 
          className={`tab-button ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => setActiveTab('requests')}
        >
          <i className="fas fa-inbox"></i>
          Access Requests
        </button>
        <button 
          className={`tab-button ${activeTab === 'crew' ? 'active' : ''}`}
          onClick={() => setActiveTab('crew')}
        >
          <i className="fas fa-users"></i>
          Vessel Crew Management
        </button>
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        {activeTab === 'requests' && <VesselAccessRequestManager />}
        {activeTab === 'crew' && <VesselAccessManager />}
      </div>
    </div>
  );
};

export default AdminVesselAccess;
