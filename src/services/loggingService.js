import { db } from '../firebase';
import { collection, addDoc, query, orderBy, limit, getDocs, where } from 'firebase/firestore';

/**
 * System Logging Service
 * Captures and retrieves system events for auditing and troubleshooting
 */
class LoggingService {
  constructor() {
    this.collectionName = 'system_logs';
  }

  /**
   * Log a system event
   * @param {Object} logData - The log data object
   * @param {string} logData.action - The action performed (e.g., 'LOGIN', 'VESSEL_SUBMIT', 'CERTIFICATE_UPLOAD')
   * @param {string} logData.userId - ID of the user performing the action
   * @param {string} logData.userEmail - Email of the user
   * @param {string} logData.userRole - Role of the user (Admin, Client, Officer)
   * @param {string} logData.description - Human-readable description of the action
   * @param {string} logData.category - Category of the log (AUTH, VESSEL, CERTIFICATE, ADMIN, FILE, ERROR)
   * @param {Object} logData.metadata - Additional metadata about the action
   * @param {string} logData.severity - Severity level (INFO, WARNING, ERROR)
   * @param {string} logData.ipAddress - IP address of the user (optional)
   * @param {string} logData.userAgent - User agent string (optional)
   */
  async logEvent(logData) {
    try {
      const logEntry = {
        timestamp: new Date().toISOString(),
        action: logData.action,
        userId: logData.userId || 'system',
        userEmail: logData.userEmail || 'system@guardianwaves.com',
        userRole: logData.userRole || 'System',
        description: logData.description,
        category: logData.category,
        metadata: logData.metadata || {},
        severity: logData.severity || 'INFO',
        ipAddress: logData.ipAddress || null,
        userAgent: logData.userAgent || null,
        sessionId: logData.sessionId || null,
        // Add vessel-specific fields if provided
        vesselId: logData.vesselId || null,
        vesselName: logData.vesselName || null
      };

      // Validate and clean the log entry before sending to Firestore
      const cleanedLogEntry = this.cleanLogEntry(logEntry);
      console.log('🔍 Log entry to be created:', JSON.stringify(cleanedLogEntry, null, 2));
      await addDoc(collection(db, this.collectionName), cleanedLogEntry);
      console.log(`✅ System log created: ${logData.action} - ${logData.description}`);
    } catch (error) {
      console.error('❌ Failed to create system log:', error);
      console.error('❌ Error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack
      });
      // Don't throw error to avoid breaking the main application flow
    }
  }

  cleanLogEntry(logEntry) {
    // Clean the log entry to ensure all values are Firestore-compatible
    const cleaned = { ...logEntry };
    
    // Ensure metadata is properly formatted
    if (cleaned.metadata) {
      cleaned.metadata = this.cleanMetadata(cleaned.metadata);
    }
    
    // Ensure arrays are not too large
    if (cleaned.metadata && cleaned.metadata.updatedFields && cleaned.metadata.updatedFields.length > 20) {
      cleaned.metadata.updatedFields = cleaned.metadata.updatedFields.slice(0, 20);
      cleaned.metadata.updatedFields.push('... (truncated)');
    }
    
    return cleaned;
  }

  cleanMetadata(metadata) {
    const cleaned = {};
    
    for (const [key, value] of Object.entries(metadata)) {
      if (value === undefined) {
        cleaned[key] = null;
      } else if (typeof value === 'string' && value.length > 1000) {
        cleaned[key] = value.substring(0, 1000) + '... (truncated)';
      } else if (Array.isArray(value) && value.length > 100) {
        cleaned[key] = value.slice(0, 100);
      } else {
        cleaned[key] = value;
      }
    }
    
    return cleaned;
  }

  /**
   * Get system logs with optional filtering
   * 
   * REQUIRED FIRESTORE INDEXES:
   * 
   * To create these indexes, go to: Firebase Console → Firestore → Indexes
   * 
   * 1. Collection: system_logs
   *    Fields:
   *      - vesselId: Ascending
   *      - category: Ascending  
   *      - action: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 2. Collection: system_logs
   *    Fields:
   *      - vesselId: Ascending
   *      - category: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 3. Collection: system_logs
   *    Fields:
   *      - vesselId: Ascending
   *      - action: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 4. Collection: system_logs
   *    Fields:
   *      - vesselId: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 5. Collection: system_logs
   *    Fields:
   *      - category: Ascending
   *      - action: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 6. Collection: system_logs
   *    Fields:
   *      - category: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 7. Collection: system_logs
   *    Fields:
   *      - action: Ascending
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * 8. Collection: system_logs
   *    Fields:
   *      - timestamp: Descending
   *    Query scope: Collection
   * 
   * @param {Object} filters - Filter options
   * @param {string} filters.vesselId - Filter by vessel ID
   * @param {string} filters.category - Filter by category
   * @param {string} filters.severity - Filter by severity
   * @param {string} filters.userId - Filter by user ID
   * @param {string} filters.action - Filter by action
   * @param {number} filters.limit - Limit number of results (default: 100)
   * @param {string} filters.startDate - Start date for filtering (ISO string)
   * @param {string} filters.endDate - End date for filtering (ISO string)
   */
  async getLogs(filters = {}) {
    try {
      let finalQuery;
      const logsQuery = collection(db, this.collectionName);

      // Priority: vesselId -> category -> action
      if (filters.vesselId) {
        if (filters.category && filters.action) {
          finalQuery = query(
            logsQuery,
            where('vesselId', '==', filters.vesselId),
            where('category', '==', filters.category),
            where('action', '==', filters.action),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else if (filters.category) {
          finalQuery = query(
            logsQuery,
            where('vesselId', '==', filters.vesselId),
            where('category', '==', filters.category),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else if (filters.action) {
          finalQuery = query(
            logsQuery,
            where('vesselId', '==', filters.vesselId),
            where('action', '==', filters.action),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else {
          finalQuery = query(
            logsQuery,
            where('vesselId', '==', filters.vesselId),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        }
      } else {
        if (filters.category && filters.action) {
          finalQuery = query(
            logsQuery,
            where('category', '==', filters.category),
            where('action', '==', filters.action),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else if (filters.category) {
          finalQuery = query(
            logsQuery,
            where('category', '==', filters.category),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else if (filters.action) {
          finalQuery = query(
            logsQuery,
            where('action', '==', filters.action),
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        } else {
          finalQuery = query(
            logsQuery,
            orderBy('timestamp', 'desc'),
            limit(filters.limit || 100)
          );
        }
      }

      const snapshot = await getDocs(finalQuery);
      const logs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log('🔍 getLogs query result:', {
        filters,
        logsCount: logs.length,
        logs: logs.map(log => ({
          id: log.id,
          action: log.action,
          category: log.category,
          vesselId: log.vesselId,
          timestamp: log.timestamp
        }))
      });
      
      return logs;
    } catch (error) {
      console.error('Failed to fetch system logs:', error);
      if (error.code === 'failed-precondition') {
        console.log('⚠️ INDEX CREATION LINK ⚠️');
        console.log(error.message);
        console.log('👆 Click the link above to create the required index 👆');
      }
      return [];
    }
  }

  /**
   * Get log statistics
   */
  async getLogStatistics() {
    try {
      const logs = await this.getLogs({ limit: 1000 }); // Get more logs for stats
      
      const stats = {
        total: logs.length,
        byCategory: {},
        bySeverity: {},
        byUser: {},
        recentActivity: logs.slice(0, 10)
      };

      logs.forEach(log => {
        // Count by category
        stats.byCategory[log.category] = (stats.byCategory[log.category] || 0) + 1;
        
        // Count by severity
        stats.bySeverity[log.severity] = (stats.bySeverity[log.severity] || 0) + 1;
        
        // Count by user
        stats.byUser[log.userEmail] = (stats.byUser[log.userEmail] || 0) + 1;
      });

      return stats;
    } catch (error) {
      console.error('Failed to get log statistics:', error);
      return {
        total: 0,
        byCategory: {},
        bySeverity: {},
        byUser: {},
        recentActivity: []
      };
    }
  }

  // Convenience methods for common log types
  async logAuthEvent(action, userId, userEmail, userRole, description, metadata = {}) {
    await this.logEvent({
      action,
      userId,
      userEmail,
      userRole,
      description,
      category: 'AUTH',
      severity: 'INFO',
      metadata
    });
  }

  async logVesselEvent(action, vesselId, vesselName, userId, userEmail, userRole, description, metadata = {}, category = 'VESSEL') {
    console.log('🔍 logVesselEvent called with:', {
      action,
      vesselId,
      vesselName,
      userId,
      userEmail,
      userRole,
      description: description.substring(0, 50) + '...',
      metadataKeys: Object.keys(metadata),
      category
    });
    
    await this.logEvent({
      action,
      vesselId,
      vesselName,
      userId,
      userEmail,
      userRole,
      description,
      category,
      severity: 'INFO',
      metadata
    });
  }

  async logCertificateEvent(action, userId, userEmail, userRole, description, metadata = {}) {
    await this.logEvent({
      action,
      userId,
      userEmail,
      userRole,
      description,
      category: 'CERTIFICATE',
      severity: 'INFO',
      metadata
    });
  }

  async logAdminEvent(action, userId, userEmail, userRole, description, metadata = {}) {
    await this.logEvent({
      action,
      userId,
      userEmail,
      userRole,
      description,
      category: 'ADMIN',
      severity: 'INFO',
      metadata
    });
  }

  async logFileEvent(action, userId, userEmail, userRole, description, metadata = {}) {
    await this.logEvent({
      action,
      userId,
      userEmail,
      userRole,
      description,
      category: 'FILE',
      severity: 'INFO',
      metadata
    });
  }

  async logError(action, userId, userEmail, userRole, description, metadata = {}) {
    await this.logEvent({
      action,
      userId,
      userEmail,
      userRole,
      description,
      category: 'ERROR',
      severity: 'ERROR',
      metadata
    });
  }
}

// Export singleton instance
const loggingService = new LoggingService();
export default loggingService;
