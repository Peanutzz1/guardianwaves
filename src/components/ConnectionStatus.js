  /**
 * Connection Status Component
 * Shows real-time connection status and notification system health
 */

import React, { useState, useEffect } from 'react';
import { realtimeNotificationService } from '../services/realtimeNotificationService';
import '../styles/connection-status.css';

const ConnectionStatus = ({ className = '' }) => {
  const [connectionStatus, setConnectionStatus] = useState({
    isOnline: navigator.onLine,
    isConnected: true,
    lastUpdate: Date.now(),
    status: 'connected' // 'connected', 'connecting', 'disconnected', 'error'
  });

  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    // Update connection status every 5 seconds
    const statusInterval = setInterval(() => {
      const serviceStatus = realtimeNotificationService.getConnectionStatus();
      const isOnline = navigator.onLine;
      
      let status = 'connected';
      if (!isOnline) {
        status = 'disconnected';
      } else if (serviceStatus.retryAttempts > 0) {
        status = 'connecting';
      } else if (serviceStatus.retryAttempts >= 3) {
        status = 'error';
      }

      setConnectionStatus({
        isOnline,
        isConnected: isOnline && serviceStatus.retryAttempts < 3,
        lastUpdate: Date.now(),
        status,
        serviceStatus
      });
    }, 5000);

    // Listen for online/offline events
    const handleOnline = () => {
      setConnectionStatus(prev => ({
        ...prev,
        isOnline: true,
        status: 'connecting'
      }));
    };

    const handleOffline = () => {
      setConnectionStatus(prev => ({
        ...prev,
        isOnline: false,
        isConnected: false,
        status: 'disconnected'
      }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(statusInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const getStatusIcon = () => {
    switch (connectionStatus.status) {
      case 'connected':
        return 'fas fa-wifi';
      case 'connecting':
        return 'fas fa-wifi fa-pulse';
      case 'disconnected':
        return 'fas fa-wifi-slash';
      case 'error':
        return 'fas fa-exclamation-triangle';
      default:
        return 'fas fa-question';
    }
  };

  const getStatusColor = () => {
    switch (connectionStatus.status) {
      case 'connected':
        return '#28a745';
      case 'connecting':
        return '#ffc107';
      case 'disconnected':
        return '#6c757d';
      case 'error':
        return '#dc3545';
      default:
        return '#6c757d';
    }
  };

  const getStatusText = () => {
    switch (connectionStatus.status) {
      case 'connected':
        return 'Live Updates';
      case 'connecting':
        return 'Connecting...';
      case 'disconnected':
        return 'Offline';
      case 'error':
        return 'Connection Error';
      default:
        return 'Unknown';
    }
  };

  const formatLastUpdate = () => {
    const now = Date.now();
    const diff = now - connectionStatus.lastUpdate;
    const seconds = Math.floor(diff / 1000);
    
    if (seconds < 5) {
      return 'Just now';
    } else if (seconds < 60) {
      return `${seconds}s ago`;
    } else {
      const minutes = Math.floor(seconds / 60);
      return `${minutes}m ago`;
    }
  };

  return (
    <div className={`connection-status ${className}`}>
      <div 
        className="connection-indicator"
        onClick={() => setShowDetails(!showDetails)}
        title="Click for connection details"
        style={{ cursor: 'pointer' }}
      >
        <i 
          className={getStatusIcon()}
          style={{ color: getStatusColor() }}
        ></i>
        <span 
          className="status-text"
          style={{ color: getStatusColor() }}
        >
          {getStatusText()}
        </span>
        
        {connectionStatus.isConnected && (
          <span className="last-update">
            {formatLastUpdate()}
          </span>
        )}
      </div>

      {showDetails && (
        <div className="connection-details">
          <div className="details-header">
            <h4>Connection Status</h4>
            <button 
              className="close-details"
              onClick={() => setShowDetails(false)}
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
          
          <div className="details-content">
            <div className="status-item">
              <span className="label">Network:</span>
              <span className={`value ${connectionStatus.isOnline ? 'online' : 'offline'}`}>
                {connectionStatus.isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            
            <div className="status-item">
              <span className="label">Real-time Updates:</span>
              <span className={`value ${connectionStatus.isConnected ? 'connected' : 'disconnected'}`}>
                {connectionStatus.isConnected ? 'Active' : 'Inactive'}
              </span>
            </div>
            
            {connectionStatus.serviceStatus && (
              <>
                <div className="status-item">
                  <span className="label">Active Listeners:</span>
                  <span className="value">
                    {connectionStatus.serviceStatus.activeListeners.length} / 3
                  </span>
                </div>
                
                {connectionStatus.serviceStatus.retryAttempts > 0 && (
                  <div className="status-item warning">
                    <span className="label">Retry Attempts:</span>
                    <span className="value">
                      {connectionStatus.serviceStatus.retryAttempts} / 3
                    </span>
                  </div>
                )}
                
                <div className="status-item">
                  <span className="label">Last Success:</span>
                  <span className="value">
                    {new Date(connectionStatus.serviceStatus.lastSuccessfulConnection).toLocaleTimeString()}
                  </span>
                </div>
              </>
            )}
            
            {!connectionStatus.isConnected && (
              <div className="status-help">
                <i className="fas fa-info-circle"></i>
                <span>
                  {!connectionStatus.isOnline 
                    ? 'Check your internet connection to restore real-time updates.'
                    : 'Real-time updates are temporarily unavailable. They will resume automatically.'
                  }
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ConnectionStatus;
