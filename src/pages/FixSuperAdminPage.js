import React, { useState } from 'react';
import { fixSuperAdminPassword } from '../utils/fixSuperAdminPassword';
import { fixSuperAdminPassword2 } from '../utils/fixSuperAdminPassword2';

const FixSuperAdminPage = () => {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleFix = async () => {
    try {
      setStatus('Fixing Super Admin password...');
      const result = await fixSuperAdminPassword();
      
      if (result.success) {
        setStatus('Super Admin password fixed successfully!');
        setError('');
      } else {
        setError(result.error || 'Failed to fix Super Admin password');
        setStatus('');
      }
    } catch (error) {
      setError(error.message);
      setStatus('');
    }
  };

  const handleFixGwapoko = async () => {
    try {
      setStatus('Fixing Super Admin password to Gwapoko123...');
      const result = await fixSuperAdminPassword2();
      
      if (result.success) {
        setStatus('Super Admin password fixed to Gwapoko123 successfully!');
        setError('');
      } else {
        setError(result.error || 'Failed to fix Super Admin password');
        setStatus('');
      }
    } catch (error) {
      setError(error.message);
      setStatus('');
    }
  };

  return (
    <div style={{ padding: '20px' }}>
      <h1>Fix Super Admin Password</h1>
      <button onClick={handleFix} style={{ marginRight: '10px' }}>Fix to SuperAdmin123!</button>
      <button onClick={handleFixGwapoko}>Fix to Gwapoko123</button>
      {status && <p style={{ color: 'green' }}>{status}</p>}
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  );
};

export default FixSuperAdminPage;
