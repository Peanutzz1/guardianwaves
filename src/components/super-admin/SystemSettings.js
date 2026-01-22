import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import systemSettingsService from '../../services/systemSettingsService';
import superAdminService from '../../services/superAdminService';
import { toast } from 'react-toastify';
import '../../styles/system-settings.css';

const SystemSettings = () => {
  const { user } = useAuth();
  const [settings, setSettings] = useState({
    security: {
      passwordMinLength: 8,
      requireSpecialChar: true,
      requireNumber: true,
      requireUppercase: true,
      maxLoginAttempts: 5,
      lockoutDuration: 30,
      sessionTimeout: 60,
    },
    registration: {
      allowSelfRegistration: false,
      requireEmailVerification: true,
      allowedDomains: [],
      approvalRequired: true,
    },
    notifications: {
      emailNotifications: true,
      systemNotifications: true,
      notifyOnCertificateExpiry: true,
      expiryNotificationDays: 30,
    },
    vessels: {
      requireDocumentation: true,
      allowMultipleOwners: false,
      documentationExpiryCheck: true,
      autoArchiveInactive: true,
      inactivityThreshold: 90,
    },
    maintenance: {
      autoBackup: true,
      backupFrequency: 'daily',
      retentionPeriod: 30,
      logRetention: 90,
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState('security');
  const [clearingNotifications, setClearingNotifications] = useState(false);
  const [clearingAccessRequests, setClearingAccessRequests] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      // Check if user is logged in as super admin
      const customUser = localStorage.getItem('guardianwaves_custom_user');
      const user = customUser ? JSON.parse(customUser) : null;
      
      if (!user || user.role !== 'super_admin') {
        setError('Please log in as a Super Admin to access system settings.');
        return;
      }

      const currentSettings = await systemSettingsService.getSettings();
      if (currentSettings) {
        setSettings(prev => ({
          ...prev,
          ...currentSettings
        }));
      }
      setError(null);
    } catch (err) {
      console.error('Error loading settings:', err);
      if (err.message.includes('permission')) {
        setError('You do not have permission to access system settings. Please ensure you are logged in as a Super Admin.');
      } else {
        setError('Failed to load system settings. Using default values.');
      }
      // Keep using default settings on error
      setSettings(prev => ({
        ...prev,
        security: {
          passwordMinLength: 8,
          requireSpecialChar: true,
          requireNumber: true,
          requireUppercase: true,
          maxLoginAttempts: 5,
          lockoutDuration: 30,
          sessionTimeout: 60,
        },
        registration: {
          allowSelfRegistration: false,
          requireEmailVerification: true,
          allowedDomains: [],
          approvalRequired: true,
        },
        notifications: {
          emailNotifications: true,
          systemNotifications: true,
          notifyOnCertificateExpiry: true,
          expiryNotificationDays: 30,
        },
        vessels: {
          requireDocumentation: true,
          allowMultipleOwners: false,
          documentationExpiryCheck: true,
          autoArchiveInactive: true,
          inactivityThreshold: 90,
        },
        maintenance: {
          autoBackup: true,
          backupFrequency: 'daily',
          retentionPeriod: 30,
          logRetention: 90,
        }
      }));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await systemSettingsService.updateSettings(settings, user.uid);
      setSuccess('Settings updated successfully');
      setError(null);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error updating settings:', err);
      setError(err.message || 'Failed to update settings');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (window.confirm('Are you sure you want to reset all settings to default values?')) {
      try {
        setLoading(true);
        await systemSettingsService.resetToDefaults(user.uid);
        await loadSettings();
        setSuccess('Settings reset to defaults');
        setError(null);
        setTimeout(() => setSuccess(null), 3000);
      } catch (err) {
        console.error('Error resetting settings:', err);
        setError('Failed to reset settings');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleClearNotifications = async () => {
    if (!user) {
      toast.error('You must be logged in to clear notifications');
      return;
    }

    // Confirmation
    const confirmed = window.confirm(
      '⚠️ WARNING: This will permanently delete ALL notifications from the system!\n\n' +
      'This includes all notifications for all users.\n\n' +
      'This action CANNOT be undone!\n\n' +
      'Are you absolutely sure you want to proceed?'
    );

    if (!confirmed) {
      return;
    }

    setClearingNotifications(true);
    
    try {
      console.log('🚀 Starting notifications cleanup...');
      toast.info('Clearing all notifications... This may take a moment.', { autoClose: 3000 });
      
      const result = await superAdminService.clearAllNotifications();
      
      if (result.success) {
        toast.success(
          `Successfully cleared all notifications! Deleted ${result.deleted} documents.`,
          { autoClose: 5000 }
        );
        setSuccess(`Successfully cleared ${result.deleted} notifications`);
        setTimeout(() => setSuccess(null), 5000);
      } else {
        toast.error('Some errors occurred while clearing notifications. Check console for details.');
        setError('Failed to clear notifications: ' + (result.error || 'Unknown error'));
        setTimeout(() => setError(null), 5000);
      }
    } catch (error) {
      console.error('❌ Error clearing notifications:', error);
      toast.error('Failed to clear notifications: ' + error.message);
      setError('Failed to clear notifications: ' + error.message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setClearingNotifications(false);
    }
  };

  const handleClearAccessRequests = async () => {
    if (!user) {
      toast.error('You must be logged in to clear access requests');
      return;
    }

    // Confirmation
    const confirmed = window.confirm(
      '⚠️ WARNING: This will permanently delete ALL vessel access requests from the system!\n\n' +
      'This includes all pending, approved, and rejected access requests.\n\n' +
      'This action CANNOT be undone!\n\n' +
      'Are you absolutely sure you want to proceed?'
    );

    if (!confirmed) {
      return;
    }

    setClearingAccessRequests(true);
    
    try {
      console.log('🚀 Starting access requests cleanup...');
      toast.info('Clearing all access requests... This may take a moment.', { autoClose: 3000 });
      
      const result = await superAdminService.clearAllAccessRequests();
      
      if (result.success) {
        toast.success(
          `Successfully cleared all access requests! Deleted ${result.deleted} documents.`,
          { autoClose: 5000 }
        );
        setSuccess(`Successfully cleared ${result.deleted} access requests`);
        setTimeout(() => setSuccess(null), 5000);
      } else {
        toast.error('Some errors occurred while clearing access requests. Check console for details.');
        setError('Failed to clear access requests: ' + (result.error || 'Unknown error'));
        setTimeout(() => setError(null), 5000);
      }
    } catch (error) {
      console.error('❌ Error clearing access requests:', error);
      toast.error('Failed to clear access requests: ' + error.message);
      setError('Failed to clear access requests: ' + error.message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setClearingAccessRequests(false);
    }
  };

  const handleChange = (section, field, value) => {
    setSettings(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  if (loading && !settings) {
    return (
      <div className="settings-loading">
        <div className="loading-spinner"></div>
        <p>Loading system settings...</p>
      </div>
    );
  }

  return (
    <div className="system-settings">
      <div className="settings-header">
        <h2>System Settings</h2>
        <div className="settings-actions">
          <button 
            className="reset-btn" 
            onClick={handleReset}
            disabled={loading}
          >
            Reset to Defaults
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message">
          <i className="fas fa-exclamation-circle"></i>
          {error}
        </div>
      )}

      {success && (
        <div className="success-message">
          <i className="fas fa-check-circle"></i>
          {success}
        </div>
      )}

      <div className="settings-tabs">
        <button 
          className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          Security
        </button>
        <button 
          className={`tab-btn ${activeTab === 'registration' ? 'active' : ''}`}
          onClick={() => setActiveTab('registration')}
        >
          Registration
        </button>
        <button 
          className={`tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
          onClick={() => setActiveTab('notifications')}
        >
          Notifications
        </button>
        <button 
          className={`tab-btn ${activeTab === 'vessels' ? 'active' : ''}`}
          onClick={() => setActiveTab('vessels')}
        >
          Vessels
        </button>
        <button 
          className={`tab-btn ${activeTab === 'maintenance' ? 'active' : ''}`}
          onClick={() => setActiveTab('maintenance')}
        >
          Maintenance
        </button>
      </div>

      <form onSubmit={handleSubmit} className="settings-form">
        {/* Security Settings */}
        <div className={`settings-section ${activeTab === 'security' ? 'active' : ''}`}>
          <h3>Security Settings</h3>
          <div className="settings-grid">
            <div className="form-group">
              <label>Minimum Password Length</label>
              <input
                type="number"
                min="8"
                value={settings.security.passwordMinLength}
                onChange={(e) => handleChange('security', 'passwordMinLength', parseInt(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Maximum Login Attempts</label>
              <input
                type="number"
                min="3"
                value={settings.security.maxLoginAttempts}
                onChange={(e) => handleChange('security', 'maxLoginAttempts', parseInt(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Lockout Duration (minutes)</label>
              <input
                type="number"
                min="5"
                value={settings.security.lockoutDuration}
                onChange={(e) => handleChange('security', 'lockoutDuration', parseInt(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Session Timeout (minutes)</label>
              <input
                type="number"
                min="15"
                value={settings.security.sessionTimeout}
                onChange={(e) => handleChange('security', 'sessionTimeout', parseInt(e.target.value))}
              />
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.security.requireSpecialChar}
                  onChange={(e) => handleChange('security', 'requireSpecialChar', e.target.checked)}
                />
                Require Special Character
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.security.requireNumber}
                  onChange={(e) => handleChange('security', 'requireNumber', e.target.checked)}
                />
                Require Number
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.security.requireUppercase}
                  onChange={(e) => handleChange('security', 'requireUppercase', e.target.checked)}
                />
                Require Uppercase
              </label>
            </div>
          </div>
        </div>

        {/* Registration Settings */}
        <div className={`settings-section ${activeTab === 'registration' ? 'active' : ''}`}>
          <h3>Registration Settings</h3>
          <div className="settings-grid">
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.registration.allowSelfRegistration}
                  onChange={(e) => handleChange('registration', 'allowSelfRegistration', e.target.checked)}
                />
                Allow Self Registration
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.registration.requireEmailVerification}
                  onChange={(e) => handleChange('registration', 'requireEmailVerification', e.target.checked)}
                />
                Require Email Verification
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.registration.approvalRequired}
                  onChange={(e) => handleChange('registration', 'approvalRequired', e.target.checked)}
                />
                Require Admin Approval
              </label>
            </div>
          </div>
        </div>

        {/* Notification Settings */}
        <div className={`settings-section ${activeTab === 'notifications' ? 'active' : ''}`}>
          <h3>Notification Settings</h3>
          <div className="settings-grid">
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.notifications.emailNotifications}
                  onChange={(e) => handleChange('notifications', 'emailNotifications', e.target.checked)}
                />
                Enable Email Notifications
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.notifications.systemNotifications}
                  onChange={(e) => handleChange('notifications', 'systemNotifications', e.target.checked)}
                />
                Enable System Notifications
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.notifications.notifyOnCertificateExpiry}
                  onChange={(e) => handleChange('notifications', 'notifyOnCertificateExpiry', e.target.checked)}
                />
                Notify on Certificate Expiry
              </label>
            </div>
            <div className="form-group">
              <label>Expiry Notification Days</label>
              <input
                type="number"
                min="1"
                value={settings.notifications.expiryNotificationDays}
                onChange={(e) => handleChange('notifications', 'expiryNotificationDays', parseInt(e.target.value))}
              />
            </div>
          </div>
        </div>

        {/* Vessel Settings */}
        <div className={`settings-section ${activeTab === 'vessels' ? 'active' : ''}`}>
          <h3>Vessel Settings</h3>
          <div className="settings-grid">
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.vessels.requireDocumentation}
                  onChange={(e) => handleChange('vessels', 'requireDocumentation', e.target.checked)}
                />
                Require Documentation
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.vessels.allowMultipleOwners}
                  onChange={(e) => handleChange('vessels', 'allowMultipleOwners', e.target.checked)}
                />
                Allow Multiple Owners
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.vessels.documentationExpiryCheck}
                  onChange={(e) => handleChange('vessels', 'documentationExpiryCheck', e.target.checked)}
                />
                Check Documentation Expiry
              </label>
            </div>
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.vessels.autoArchiveInactive}
                  onChange={(e) => handleChange('vessels', 'autoArchiveInactive', e.target.checked)}
                />
                Auto-Archive Inactive Vessels
              </label>
            </div>
            <div className="form-group">
              <label>Inactivity Threshold (days)</label>
              <input
                type="number"
                min="30"
                value={settings.vessels.inactivityThreshold}
                onChange={(e) => handleChange('vessels', 'inactivityThreshold', parseInt(e.target.value))}
              />
            </div>
          </div>
        </div>

        {/* Maintenance Settings */}
        <div className={`settings-section ${activeTab === 'maintenance' ? 'active' : ''}`}>
          <h3>Maintenance Settings</h3>
          <div className="settings-grid">
            <div className="form-group checkbox">
              <label>
                <input
                  type="checkbox"
                  checked={settings.maintenance.autoBackup}
                  onChange={(e) => handleChange('maintenance', 'autoBackup', e.target.checked)}
                />
                Enable Auto Backup
              </label>
            </div>
            <div className="form-group">
              <label>Backup Frequency</label>
              <select
                value={settings.maintenance.backupFrequency}
                onChange={(e) => handleChange('maintenance', 'backupFrequency', e.target.value)}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div className="form-group">
              <label>Backup Retention (days)</label>
              <input
                type="number"
                min="7"
                value={settings.maintenance.retentionPeriod}
                onChange={(e) => handleChange('maintenance', 'retentionPeriod', parseInt(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Log Retention (days)</label>
              <input
                type="number"
                min="30"
                value={settings.maintenance.logRetention}
                onChange={(e) => handleChange('maintenance', 'logRetention', parseInt(e.target.value))}
              />
            </div>
          </div>
          
          <div className="maintenance-actions" style={{ marginTop: '30px', paddingTop: '30px', borderTop: '2px solid #e0e0e0' }}>
            <h4 style={{ marginBottom: '15px', color: '#333' }}>Data Cleanup</h4>
            <p style={{ marginBottom: '20px', color: '#666', fontSize: '14px' }}>
              Clear old data from the system. These actions are irreversible.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <button
                type="button"
                onClick={handleClearNotifications}
                disabled={clearingNotifications}
                style={{
                  background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
                  color: 'white',
                  border: 'none',
                  padding: '12px 24px',
                  borderRadius: '6px',
                  cursor: clearingNotifications ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: '600',
                  opacity: clearingNotifications ? 0.6 : 1,
                  width: '100%',
                  maxWidth: '300px'
                }}
              >
                <i className="fas fa-bell-slash" style={{ marginRight: '8px' }}></i>
                {clearingNotifications ? 'Clearing...' : 'Clear All Notifications'}
              </button>
              <button
                type="button"
                onClick={handleClearAccessRequests}
                disabled={clearingAccessRequests}
                style={{
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: 'white',
                  border: 'none',
                  padding: '12px 24px',
                  borderRadius: '6px',
                  cursor: clearingAccessRequests ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: '600',
                  opacity: clearingAccessRequests ? 0.6 : 1,
                  width: '100%',
                  maxWidth: '300px'
                }}
              >
                <i className="fas fa-user-times" style={{ marginRight: '8px' }}></i>
                {clearingAccessRequests ? 'Clearing...' : 'Clear All Access Requests'}
              </button>
            </div>
          </div>
        </div>

        <div className="settings-footer">
          <button 
            type="submit" 
            className="save-btn"
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default SystemSettings;