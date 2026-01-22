import React, { useEffect, useRef, useState } from 'react';
import VesselAccessRequestManager from '../components/admin/VesselAccessRequestManager';
import VesselAccessManager from '../components/admin/VesselAccessManager';
import '../styles/admin-pages.css';
import AdminMenu from '../components/admin/AdminMenu';

const AdminVesselAccess = () => {
  const [activeTab, setActiveTab] = useState('requests');
  const contentRef = useRef(null);

  useEffect(() => {
    // Ensure the content is visible immediately when the page loads
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (contentRef.current) {
      contentRef.current.scrollIntoView({ block: 'start' });
    }
  }, []);

  return (
    <div className="admin-page">
      {/* Tab Navigation */}
      <div className="admin-tabs">
        <div className="admin-tabs-menu">
          <AdminMenu variant="inline" />
        </div>
        <div className="admin-tabs-buttons">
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
      </div>

      {/* Tab Content */}
      <div className="tab-content" ref={contentRef}>
        {activeTab === 'requests' && <VesselAccessRequestManager />}
        {activeTab === 'crew' && <VesselAccessManager />}
      </div>
    </div>
  );
};

export default AdminVesselAccess;
