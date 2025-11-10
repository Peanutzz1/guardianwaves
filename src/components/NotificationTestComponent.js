import React, { useState } from 'react';
import { vesselNotificationService } from '../services/vesselNotificationService';

const NotificationTestComponent = () => {
  const [testResult, setTestResult] = useState('');
  const [loading, setLoading] = useState(false);

  const testNotificationCreation = async () => {
    setLoading(true);
    setTestResult('Testing notification creation...');
    
    try {
      // Test data
      const testVessel = {
        id: 'test-vessel-123',
        userId: 'client_001', // Use the same user ID from your logs
        vesselName: 'MV TEST VESSEL',
        submittedAt: new Date().toISOString()
      };

      // Create test notification
      const notification = await vesselNotificationService.createVesselStatusNotification(
        testVessel,
        'approved',
        'Test notification - vessel approved successfully!',
        'Test Admin'
      );

      setTestResult(`✅ Test notification created successfully!\nID: ${notification.id}\nTitle: ${notification.title}\nMessage: ${notification.message}`);
      
      // Try to fetch notifications
      setTimeout(async () => {
        try {
          const notifications = await vesselNotificationService.getUserNotifications('client_001', 10);
          setTestResult(prev => prev + `\n\n📬 Fetched ${notifications.length} notifications:`);
          notifications.forEach((notif, index) => {
            setTestResult(prev => prev + `\n${index + 1}. ${notif.title} - ${notif.message}`);
          });
        } catch (fetchError) {
          setTestResult(prev => prev + `\n\n❌ Error fetching notifications: ${fetchError.message}`);
        }
      }, 1000);

    } catch (error) {
      setTestResult(`❌ Error creating test notification: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const testNotificationFetch = async () => {
    setLoading(true);
    setTestResult('Testing notification fetch...');
    
    try {
      const notifications = await vesselNotificationService.getUserNotifications('client_001', 10);
      setTestResult(`📬 Successfully fetched ${notifications.length} notifications:`);
      
      if (notifications.length === 0) {
        setTestResult(prev => prev + '\n\nNo notifications found. Try creating a test notification first.');
      } else {
        notifications.forEach((notif, index) => {
          setTestResult(prev => prev + `\n${index + 1}. ${notif.title} - ${notif.message} (${notif.timestamp})`);
        });
      }
    } catch (error) {
      setTestResult(`❌ Error fetching notifications: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ 
      padding: '20px', 
      border: '1px solid #ccc', 
      borderRadius: '8px', 
      margin: '20px',
      backgroundColor: '#f9f9f9'
    }}>
      <h3>🔔 Notification System Test</h3>
      
      <div style={{ marginBottom: '20px' }}>
        <button 
          onClick={testNotificationCreation}
          disabled={loading}
          style={{
            padding: '10px 20px',
            marginRight: '10px',
            backgroundColor: '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: loading ? 'not-allowed' : 'pointer'
          }}
        >
          {loading ? 'Testing...' : 'Create Test Notification'}
        </button>
        
        <button 
          onClick={testNotificationFetch}
          disabled={loading}
          style={{
            padding: '10px 20px',
            backgroundColor: '#10b981',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: loading ? 'not-allowed' : 'pointer'
          }}
        >
          {loading ? 'Testing...' : 'Fetch Notifications'}
        </button>
      </div>

      <div style={{
        backgroundColor: 'white',
        padding: '15px',
        borderRadius: '4px',
        border: '1px solid #ddd',
        minHeight: '100px',
        whiteSpace: 'pre-wrap',
        fontFamily: 'monospace',
        fontSize: '14px'
      }}>
        {testResult || 'Click a button to test the notification system...'}
      </div>

      <div style={{ marginTop: '15px', fontSize: '12px', color: '#666' }}>
        <strong>Instructions:</strong><br/>
        1. Click "Create Test Notification" to create a test notification<br/>
        2. Click "Fetch Notifications" to retrieve notifications<br/>
        3. Check the browser console for detailed logs<br/>
        4. Make sure Firestore security rules allow notifications collection access
      </div>
    </div>
  );
};

export default NotificationTestComponent;