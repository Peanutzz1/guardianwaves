import React, { useState } from 'react';
import { backfillVesselAccessLogs } from '../../utils/backfillAuditLogs';

const BackfillAuditLogs = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleBackfill = async () => {
    try {
      setLoading(true);
      setError(null);
      setSuccess(false);

      await backfillVesselAccessLogs();
      
      setSuccess(true);
    } catch (error) {
      console.error('Error during backfill:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="backfill-container" style={{ padding: '20px' }}>
      <h2>Backfill Vessel Access Audit Logs</h2>
      <p>This will create audit logs for all existing vessel access grants and revocations.</p>
      
      <button 
        onClick={handleBackfill}
        disabled={loading}
        style={{
          padding: '10px 20px',
          backgroundColor: loading ? '#ccc' : '#007bff',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: loading ? 'not-allowed' : 'pointer'
        }}
      >
        {loading ? 'Processing...' : 'Start Backfill'}
      </button>

      {error && (
        <div style={{ color: 'red', marginTop: '10px' }}>
          Error: {error}
        </div>
      )}

      {success && (
        <div style={{ color: 'green', marginTop: '10px' }}>
          ✅ Audit logs backfilled successfully!
        </div>
      )}
    </div>
  );
};

export default BackfillAuditLogs;








