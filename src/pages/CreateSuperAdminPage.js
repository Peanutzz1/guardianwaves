import React, { useState } from 'react';
import { createInitialSuperAdmin } from '../utils/createInitialSuperAdmin';
import '../styles/super-admin-components.css';

const CreateSuperAdminPage = () => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleCreateSuperAdmin = async () => {
    setLoading(true);
    setResult(null);
    
    try {
      const response = await createInitialSuperAdmin();
      setResult(response);
    } catch (error) {
      setResult({ success: false, error: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="create-super-admin-page">
      <div className="container">
        <h1>🔐 Create Initial Super Admin Account</h1>
        
        <div className="warning">
          <strong>⚠️ Important:</strong> This will create the first Super Admin account for your Guardian Waves system. 
          Only run this once during initial setup.
        </div>

        {result && (
          <div className={result.success ? 'success' : 'error'}>
            {result.success ? (
              <div>
                <h3>✅ Super Admin Account Created Successfully!</h3>
                <div className="credentials">
                  <p><strong>Email:</strong> superadmin@guardianwaves.com</p>
                  <p><strong>Password:</strong> SuperAdmin123!</p>
                  <p><strong>Role:</strong> Super Admin</p>
                  <p><strong>ID:</strong> {result.superAdminId}</p>
                </div>
                <div className="warning">
                  <strong>🔒 Security Notice:</strong> Please change the password immediately after your first login!
                </div>
              </div>
            ) : (
              <div>
                <h3>❌ Error Creating Super Admin Account</h3>
                <p>{result.error}</p>
              </div>
            )}
          </div>
        )}

        <button 
          className="btn btn-primary"
          onClick={handleCreateSuperAdmin}
          disabled={loading}
        >
          {loading ? 'Creating Super Admin...' : 'Create Initial Super Admin Account'}
        </button>

        <div className="info">
          <h3>What this creates:</h3>
          <ul>
            <li>Super Admin account with full system permissions</li>
            <li>Access to create and manage other admin accounts</li>
            <li>System settings and security controls</li>
            <li>Audit logs and system monitoring</li>
            <li>Database management capabilities</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default CreateSuperAdminPage;
