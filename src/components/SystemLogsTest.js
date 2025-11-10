import React, { useState } from 'react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth } from '../firebase';
import loggingService from '../services/loggingService';

const SystemLogsTest = () => {
  const [user] = useAuthState(auth);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const generateTestLogs = async () => {
    if (!user) {
      setMessage('Please log in to generate test logs');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      // Generate various types of test logs
      const testLogs = [
        {
          action: 'USER_LOGIN',
          userId: user.uid,
          userEmail: user.email,
          userRole: 'Client',
          description: 'Test: User logged in successfully',
          category: 'AUTH',
          metadata: { loginMethod: 'email', testData: true },
          severity: 'INFO'
        },
        {
          action: 'VESSEL_SUBMITTED',
          userId: user.uid,
          userEmail: user.email,
          userRole: 'Client',
          description: 'Test: Submitted new vessel - MV Test Explorer',
          category: 'VESSEL',
          metadata: { 
            vesselId: 'test-vessel-123', 
            vesselName: 'MV Test Explorer',
            vesselType: 'Cargo Ship',
            testData: true
          },
          severity: 'INFO'
        },
        {
          action: 'CERTIFICATE_UPLOAD',
          userId: user.uid,
          userEmail: user.email,
          userRole: 'Client',
          description: 'Test: Uploaded certificate - Safety Management Certificate',
          category: 'CERTIFICATE',
          metadata: { 
            certificateType: 'Safety Management Certificate',
            vesselId: 'test-vessel-123',
            testData: true
          },
          severity: 'INFO'
        },
        {
          action: 'VESSEL_APPROVED',
          userId: user.uid,
          userEmail: user.email,
          userRole: 'Admin',
          description: 'Test: Approved vessel submission - MV Test Explorer',
          category: 'ADMIN',
          metadata: { 
            submissionId: 'test-vessel-123',
            vesselName: 'MV Test Explorer',
            testData: true
          },
          severity: 'INFO'
        },
        {
          action: 'LOGIN_FAILED',
          userId: null,
          userEmail: 'test@example.com',
          userRole: 'Unknown',
          description: 'Test: Failed login attempt',
          category: 'ERROR',
          metadata: { 
            errorCode: 'auth/wrong-password',
            testData: true
          },
          severity: 'ERROR'
        },
        {
          action: 'CERTIFICATE_REJECTED',
          userId: user.uid,
          userEmail: user.email,
          userRole: 'Admin',
          description: 'Test: Rejected certificate - Load Line Certificate',
          category: 'ADMIN',
          metadata: { 
            certificateId: 'test-cert-456',
            certificateType: 'Load Line Certificate',
            reason: 'Test rejection reason',
            testData: true
          },
          severity: 'WARNING'
        }
      ];

      // Log each test entry
      for (const logData of testLogs) {
        await loggingService.logEvent(logData);
        console.log(`✅ Generated test log: ${logData.action}`);
      }

      setMessage(`✅ Successfully generated ${testLogs.length} test log entries! Check the System Logs page to see them.`);
      
    } catch (error) {
      console.error('Error generating test logs:', error);
      setMessage(`❌ Error generating test logs: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const clearTestLogs = async () => {
    if (!user) {
      setMessage('Please log in to clear test logs');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      // Note: In a real app, you'd want to implement a proper delete function
      // For now, we'll just show a message
      setMessage('ℹ️ Test logs will remain in the database. In a production app, you would implement a proper delete function.');
    } catch (error) {
      setMessage(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <h2>System Logs Test</h2>
        <p>Please log in to test the System Logs functionality.</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h2>🧪 System Logs Test</h2>
      <p>This component helps you test the System Logs functionality by generating sample log entries.</p>
      
      <div style={{ 
        background: '#f8f9fa', 
        padding: '1.5rem', 
        borderRadius: '8px', 
        marginBottom: '2rem',
        border: '1px solid #e9ecef'
      }}>
        <h3>Test Actions:</h3>
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <button
            onClick={generateTestLogs}
            disabled={loading}
            style={{
              padding: '0.75rem 1.5rem',
              backgroundColor: '#3f51b5',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1
            }}
          >
            {loading ? '⏳ Generating...' : '🚀 Generate Test Logs'}
          </button>
          
          <button
            onClick={clearTestLogs}
            disabled={loading}
            style={{
              padding: '0.75rem 1.5rem',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1
            }}
          >
            🗑️ Clear Test Logs
          </button>
        </div>
        
        {message && (
          <div style={{
            padding: '1rem',
            backgroundColor: message.includes('✅') ? '#d4edda' : message.includes('❌') ? '#f8d7da' : '#d1ecf1',
            color: message.includes('✅') ? '#155724' : message.includes('❌') ? '#721c24' : '#0c5460',
            borderRadius: '4px',
            border: `1px solid ${message.includes('✅') ? '#c3e6cb' : message.includes('❌') ? '#f5c6cb' : '#bee5eb'}`,
            marginTop: '1rem'
          }}>
            {message}
          </div>
        )}
      </div>

      <div style={{ 
        background: '#fff3cd', 
        padding: '1rem', 
        borderRadius: '6px', 
        border: '1px solid #ffeaa7',
        marginBottom: '1rem'
      }}>
        <h4>📋 What This Test Does:</h4>
        <ul style={{ margin: '0.5rem 0', paddingLeft: '1.5rem' }}>
          <li>Generates sample authentication events (login)</li>
          <li>Creates test vessel submission logs</li>
          <li>Adds certificate upload/approval/rejection events</li>
          <li>Includes admin actions and error events</li>
          <li>Uses your current user information for realistic data</li>
        </ul>
      </div>

      <div style={{ 
        background: '#d1ecf1', 
        padding: '1rem', 
        borderRadius: '6px', 
        border: '1px solid #bee5eb'
      }}>
        <h4>🔍 How to Test:</h4>
        <ol style={{ margin: '0.5rem 0', paddingLeft: '1.5rem' }}>
          <li>Click "Generate Test Logs" to create sample entries</li>
          <li>Navigate to the System Logs page from the sidebar</li>
          <li>Test the filtering by category (AUTH, VESSEL, CERTIFICATE, ADMIN, ERROR)</li>
          <li>Try filtering by severity (INFO, WARNING, ERROR)</li>
          <li>Use the search function to find specific events</li>
          <li>Check the statistics dashboard at the top</li>
          <li>Click on log entries to see detailed metadata</li>
        </ol>
      </div>

      <div style={{ 
        background: '#f8d7da', 
        padding: '1rem', 
        borderRadius: '6px', 
        border: '1px solid #f5c6cb',
        marginTop: '1rem'
      }}>
        <h4>⚠️ Important Notes:</h4>
        <ul style={{ margin: '0.5rem 0', paddingLeft: '1.5rem' }}>
          <li>Test logs are marked with <code>testData: true</code> in metadata</li>
          <li>These are sample entries for testing purposes only</li>
          <li>Real system logs will be generated automatically when users perform actions</li>
          <li>Test logs will remain in the database until manually cleaned up</li>
        </ul>
      </div>
    </div>
  );
};

export default SystemLogsTest;
