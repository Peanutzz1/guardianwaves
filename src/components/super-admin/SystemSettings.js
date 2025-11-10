import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import systemSettingsService from '../../services/systemSettingsService';
import superAdminService from '../../services/superAdminService';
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