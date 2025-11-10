import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  serverTimestamp 
} from 'firebase/firestore';

const SETTINGS_DOC_ID = 'global_settings';

class SystemSettingsService {
  constructor() {
    this.settingsRef = doc(db, 'system_settings', SETTINGS_DOC_ID);
  }

  async getSettings() {
    try {
      // Get custom auth user from localStorage
      const customUser = localStorage.getItem('guardianwaves_custom_user');
      const user = customUser ? JSON.parse(customUser) : null;
      
      if (!user || user.role !== 'super_admin') {
        throw new Error('No user authenticated or not a super admin');
      }

      // Get system settings document
      const docSnap = await getDoc(this.settingsRef);
      const existingSettings = docSnap.exists() ? docSnap.data() : {};
      
      // Default settings
      const defaultSettings = {
        security: {
          passwordMinLength: 8,
          requireSpecialChar: true,
          requireNumber: true,
          requireUppercase: true,
          maxLoginAttempts: 5,
          lockoutDuration: 30, // minutes
          sessionTimeout: 60, // minutes
        },
        registration: {
          allowSelfRegistration: false,
          requireEmailVerification: true,
          allowedDomains: [], // Empty means all domains allowed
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
          inactivityThreshold: 90, // days
        },
        maintenance: {
          autoBackup: true,
          backupFrequency: 'daily', // daily, weekly, monthly
          retentionPeriod: 30, // days
          logRetention: 90, // days
        },
        updatedAt: serverTimestamp(),
        updatedBy: null
      };

      // Merge existing settings with defaults
      const mergedSettings = {
        ...defaultSettings,
        ...existingSettings,
        // Ensure nested objects are also merged properly
        security: { ...defaultSettings.security, ...existingSettings.security },
        registration: { ...defaultSettings.registration, ...existingSettings.registration },
        notifications: { ...defaultSettings.notifications, ...existingSettings.notifications },
        vessels: { ...defaultSettings.vessels, ...existingSettings.vessels },
        maintenance: { ...defaultSettings.maintenance, ...existingSettings.maintenance }
      };

      // If no document exists, create it with merged settings
      if (!docSnap.exists()) {
        await setDoc(this.settingsRef, mergedSettings);
      }

      return mergedSettings;
    } catch (error) {
      console.error('Error getting system settings:', error);
      throw error;
    }
  }

  async updateSettings(settings, userId) {
    try {
      // Validate settings before updating
      this.validateSettings(settings);

      const updateData = {
        ...settings,
        updatedAt: serverTimestamp(),
        updatedBy: userId
      };

      await updateDoc(this.settingsRef, updateData);
      return { success: true };
    } catch (error) {
      console.error('Error updating system settings:', error);
      throw error;
    }
  }

  validateSettings(settings) {
    // Security validations
    if (settings.security) {
      const { passwordMinLength, maxLoginAttempts, lockoutDuration, sessionTimeout } = settings.security;
      if (passwordMinLength < 8) throw new Error('Password minimum length must be at least 8 characters');
      if (maxLoginAttempts < 3) throw new Error('Maximum login attempts must be at least 3');
      if (lockoutDuration < 5) throw new Error('Lockout duration must be at least 5 minutes');
      if (sessionTimeout < 15) throw new Error('Session timeout must be at least 15 minutes');
    }

    // Vessel settings validations
    if (settings.vessels) {
      const { inactivityThreshold } = settings.vessels;
      if (inactivityThreshold < 30) throw new Error('Inactivity threshold must be at least 30 days');
    }

    // Maintenance settings validations
    if (settings.maintenance) {
      const { retentionPeriod, logRetention } = settings.maintenance;
      if (retentionPeriod < 7) throw new Error('Backup retention period must be at least 7 days');
      if (logRetention < 30) throw new Error('Log retention period must be at least 30 days');
    }

    return true;
  }

  async resetToDefaults(userId) {
    try {
      const defaultSettings = await this.getSettings(); // This will create defaults if none exist
      defaultSettings.updatedAt = serverTimestamp();
      defaultSettings.updatedBy = userId;
      await setDoc(this.settingsRef, defaultSettings);
      return { success: true };
    } catch (error) {
      console.error('Error resetting system settings:', error);
      throw error;
    }
  }
}

const systemSettingsService = new SystemSettingsService();
export default systemSettingsService;