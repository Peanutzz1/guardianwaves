import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import AuditLogs from './super-admin/AuditLogs';
import VesselAuditLog from './vessels/VesselAuditLog';

const AuditLogsPage = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="system-logs-container">
        <div className="loading-state">
          <i className="fas fa-spinner fa-spin"></i>
          <p>Loading audit logs...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <VesselAuditLog />;
  }

  const role = (user.role || '').toLowerCase();

  if (role === 'admin' || role === 'super_admin') {
    return <AuditLogs />;
  }

  return <VesselAuditLog />;
};

export default AuditLogsPage;





