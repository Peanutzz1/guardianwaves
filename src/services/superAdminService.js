import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  addDoc, 
  updateDoc, 
  deleteDoc,
  query, 
  where,
  orderBy,
  limit as firestoreLimit,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';

const SUPER_ADMIN_PERMISSIONS = {
  canManageAdmins: true,
  canManageSettings: true,
  canViewLogs: true,
  canManageSystem: true,
  canManageVessels: true,
  canManageClients: true,
  canManageCertificates: true,
  canViewAnalytics: true,
  canManageVesselAccess: true,
  canCreateClientAccounts: true
};

const superAdminService = {
  async getAllSuperAdmins() {
    try {
      const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
      return superAdminsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      console.error('Error getting super admins:', error);
      throw error;
    }
  },

  async updateSuperAdminStatus(superAdminId, status) {
    try {
      // Get total active super admins
      const superAdmins = await this.getAllSuperAdmins();
      const activeSuperAdmins = superAdmins.filter(admin => admin.status === 'active');

      // Don't allow deactivating the last active super admin
      if (status === 'inactive' && activeSuperAdmins.length === 1 && activeSuperAdmins[0].id === superAdminId) {
        throw new Error('Cannot deactivate the last active Super Admin');
      }

      const superAdminRef = doc(db, 'super_admins', superAdminId);
      await updateDoc(superAdminRef, {
        status,
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (error) {
      console.error('Error updating super admin status:', error);
      throw error;
    }
  },
  async createSuperAdmin(data) {
    try {
      // Check if email already exists
      const emailQuery = query(
        collection(db, 'super_admins'),
        where('email', '==', data.email)
      );
      const emailCheck = await getDocs(emailQuery);
      if (!emailCheck.empty) {
        throw new Error('A Super Admin with this email already exists');
      }

      const superAdminDoc = {
        email: data.email,
        password: data.password,
        username: data.username || data.email,
        status: 'active',
        createdAt: serverTimestamp(),
        permissions: SUPER_ADMIN_PERMISSIONS
      };

      const docRef = await addDoc(collection(db, 'super_admins'), superAdminDoc);
      return { id: docRef.id, ...superAdminDoc };
    } catch (error) {
      console.error('Error creating super admin:', error);
      throw error;
    }
  },

  async updateSuperAdmin(superAdminId, data) {
    try {
      const superAdminRef = doc(db, 'super_admins', superAdminId);
      
      // Don't allow changing permissions
      const { permissions, ...updateData } = data;
      
      await updateDoc(superAdminRef, {
        ...updateData,
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (error) {
      console.error('Error updating super admin:', error);
      throw error;
    }
  },
  async getSystemStatistics() {
    try {
      // Get counts from different collections
      const [usersSnapshot, clientsSnapshot, vesselsSnapshot, logsSnapshot] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'client')),
        getDocs(collection(db, 'vessels')),
        getDocs(collection(db, 'system_logs'))
      ]);

      // Calculate total certificates from vessel subcollections
      let totalCertificates = 0;
      const vesselPromises = vesselsSnapshot.docs.map(async (vesselDoc) => {
        const certSnapshot = await getDocs(collection(db, 'vessels', vesselDoc.id, 'certificates'));
        totalCertificates += certSnapshot.size;
      });
      await Promise.all(vesselPromises);

      // Calculate clients with active vessel access
      let totalClientsWithAccess = 0;
      clientsSnapshot.docs.forEach(doc => {
        const userData = doc.data();
        const vesselAccess = userData.vesselAccess || [];
        const hasActiveAccess = vesselAccess.some(access => {
          if (access.isActive && access.vesselId) {
            // Check if access is still valid
            const validUntil = access.validUntil;
            return !validUntil || new Date(validUntil) > new Date();
          }
          return false;
        });
        if (hasActiveAccess) {
          totalClientsWithAccess++;
        }
      });

      // Calculate statistics
      const stats = {
        byCategory: {
          VESSEL: vesselsSnapshot.size,
          VESSEL_ACCESS: totalClientsWithAccess,
          ADMIN: usersSnapshot.docs.filter(doc => doc.data().role === 'admin').length,
          AUTH: logsSnapshot.docs.filter(doc => doc.data().category === 'AUTH').length,
          ERROR: logsSnapshot.docs.filter(doc => doc.data().severity === 'ERROR').length,
          CERTIFICATE: totalCertificates
        },
        totalClients: clientsSnapshot.size,
        totalClientsWithAccess: totalClientsWithAccess,
        totalCertificates: totalCertificates,
        totalLogs: logsSnapshot.size
      };

      return stats;
    } catch (error) {
      console.error('Error getting system statistics:', error);
      throw error;
    }
  },
  async getAllAdmins() {
    try {
      const adminsSnapshot = await getDocs(collection(db, 'users'));
      const admins = [];
      
      adminsSnapshot.forEach(doc => {
        const data = doc.data();
        if (data.role === 'admin') {
          admins.push({
            id: doc.id,
            ...data
          });
        }
      });
      
      return admins;
    } catch (error) {
      console.error('Error getting admins:', error);
      throw error;
    }
  },

  async createAdmin(adminData) {
    try {
      // Check if email already exists
      const emailQuery = query(
        collection(db, 'users'),
        where('email', '==', adminData.email)
      );
      const emailCheck = await getDocs(emailQuery);
      
      if (!emailCheck.empty) {
        throw new Error('An account with this email already exists');
      }

      // Check if username already exists
      const usernameQuery = query(
        collection(db, 'users'),
        where('username', '==', adminData.username)
      );
      const usernameCheck = await getDocs(usernameQuery);
      
      if (!usernameCheck.empty) {
        throw new Error('Username is already taken');
      }

      const adminDoc = {
        ...adminData,
        role: 'admin',
        status: 'active',
        createdAt: serverTimestamp(),
        lastLogin: null,
        loginAttempts: 0
      };

      const docRef = await addDoc(collection(db, 'users'), adminDoc);
      
      // Log admin creation
      await addDoc(collection(db, 'admin_logs'), {
        action: 'CREATE_ADMIN',
        adminId: docRef.id,
        email: adminData.email,
        timestamp: serverTimestamp(),
        details: 'New administrator account created'
      });

      return {
        id: docRef.id,
        ...adminDoc
      };
    } catch (error) {
      console.error('Error creating admin:', error);
      throw error;
    }
  },

  async updateAdmin(adminId, adminData) {
    try {
      const adminRef = doc(db, 'users', adminId);
      
      // If email is being changed, check if new email exists
      if (adminData.email) {
        const emailQuery = query(
          collection(db, 'users'),
          where('email', '==', adminData.email)
        );
        const emailCheck = await getDocs(emailQuery);
        
        if (!emailCheck.empty && emailCheck.docs[0].id !== adminId) {
          throw new Error('An account with this email already exists');
        }
      }

      // If username is being changed, check if new username exists
      if (adminData.username) {
        const usernameQuery = query(
          collection(db, 'users'),
          where('username', '==', adminData.username)
        );
        const usernameCheck = await getDocs(usernameQuery);
        
        if (!usernameCheck.empty && usernameCheck.docs[0].id !== adminId) {
          throw new Error('Username is already taken');
        }
      }

      const updateData = {
        ...adminData,
        updatedAt: serverTimestamp()
      };

      await updateDoc(adminRef, updateData);
      
      // Log admin update
      await addDoc(collection(db, 'admin_logs'), {
        action: 'UPDATE_ADMIN',
        adminId,
        timestamp: serverTimestamp(),
        details: 'Administrator account updated',
        changes: Object.keys(adminData).join(', ')
      });

      return {
        id: adminId,
        ...updateData
      };
    } catch (error) {
      console.error('Error updating admin:', error);
      throw error;
    }
  },

  async updateAdminStatus(adminId, status) {
    try {
      const adminRef = doc(db, 'users', adminId);
      
      await updateDoc(adminRef, {
        status,
        updatedAt: serverTimestamp()
      });

      // Log status change
      await addDoc(collection(db, 'admin_logs'), {
        action: 'UPDATE_ADMIN_STATUS',
        adminId,
        timestamp: serverTimestamp(),
        details: `Administrator status changed to ${status}`
      });

      return { success: true };
    } catch (error) {
      console.error('Error updating admin status:', error);
      throw error;
    }
  },

  async deleteAdmin(adminId, adminEmail, performedBy) {
    try {
      // Get admin data before deletion for audit log
      const adminRef = doc(db, 'users', adminId);
      const adminDoc = await getDoc(adminRef);
      let adminData = null;
      if (adminDoc.exists()) {
        adminData = adminDoc.data();
      }

      // Delete the admin document
      await deleteDoc(adminRef);

      // Log admin deletion in admin_logs
      await addDoc(collection(db, 'admin_logs'), {
        action: 'DELETE_ADMIN',
        adminId,
        email: adminEmail,
        timestamp: serverTimestamp(),
        details: `Administrator account deleted: ${adminEmail}`,
        deletedBy: performedBy?.email || performedBy,
        deletedByName: performedBy?.username || 'Super Admin'
      });

      // Also create audit log entry in audit_logs/system_logs
      try {
        const auditLogEntry = {
          timestamp: new Date().toISOString(),
          action: 'DELETE_ADMIN',
          userId: performedBy?.uid || 'system',
          userEmail: performedBy?.email || 'superadmin@guardianwaves.com',
          userRole: 'super_admin',
          description: `Administrator account deleted: ${adminEmail}`,
          category: 'ADMIN',
          severity: 'WARNING',
          metadata: {
            deletedAdminId: adminId,
            deletedAdminEmail: adminEmail,
            deletedAdminName: adminData?.fullName || adminData?.username || 'N/A',
            deletedBy: performedBy?.email || 'Super Admin'
          }
        };
        
        // Try audit_logs first, fall back to system_logs
        try {
          await addDoc(collection(db, 'audit_logs'), auditLogEntry);
        } catch (auditError) {
          console.log('⚠️ Could not write to audit_logs, using system_logs');
          await addDoc(collection(db, 'system_logs'), auditLogEntry);
        }
      } catch (auditError) {
        console.warn('⚠️ Failed to create audit log entry (non-critical):', auditError);
      }

      return { success: true };
    } catch (error) {
      console.error('Error deleting admin:', error);
      throw error;
    }
  },

  async getAdminLogs(adminId = null) {
    try {
      let logsQuery;
      
      if (adminId) {
        logsQuery = query(
          collection(db, 'admin_logs'),
          where('adminId', '==', adminId)
        );
      } else {
        logsQuery = collection(db, 'admin_logs');
      }

      const logsSnapshot = await getDocs(logsQuery);
      const logs = [];
      
      logsSnapshot.forEach(doc => {
        logs.push({
          id: doc.id,
          ...doc.data()
        });
      });
      
      return logs;
    } catch (error) {
      console.error('Error getting admin logs:', error);
      throw error;
    }
  },

  async getAuditLogs(filters = {}) {
    try {
      console.log('🔍 Fetching audit logs with filters:', filters);
      
      // Always use system_logs collection since logAdminEvent creates logs there
      // The audit_logs collection might have old data, but new admin logs go to system_logs
      console.log('📋 Fetching from system_logs collection (where admin logs are created)...');
      let q = query(collection(db, 'system_logs'));
      
      // Try to order by timestamp (newest first)
      try {
        q = query(q, orderBy('timestamp', 'desc'));
      } catch (e) {
        console.log('⚠️ Could not order by timestamp, fetching without order');
        // Don't order if it fails
      }
      
      // Increase limit to fetch more logs for filtering
      const limitValue = filters.limit || 1000; // Increased to 1000 to get more logs
      q = query(q, firestoreLimit(limitValue));
      
      const querySnapshot = await getDocs(q);
      let logs = querySnapshot.docs.map(doc => {
        const data = doc.data();
        // Convert timestamp to Date if it's a Firestore timestamp
        if (data.timestamp && typeof data.timestamp.toDate === 'function') {
          data.timestamp = data.timestamp.toDate();
        } else if (data.timestamp && typeof data.timestamp === 'string') {
          data.timestamp = new Date(data.timestamp);
        }
        return {
          id: doc.id,
          ...data
        };
      });
      
      console.log(`📊 Total logs fetched: ${logs.length}`);
      
      // Debug: Show all unique roles and categories
      const uniqueRoles = [...new Set(logs.map(log => log.userRole).filter(Boolean))];
      const uniqueCategories = [...new Set(logs.map(log => log.category).filter(Boolean))];
      const uniqueActions = [...new Set(logs.map(log => log.action).filter(Boolean))];
      console.log(`📊 Unique roles found:`, uniqueRoles);
      console.log(`📊 Unique categories found:`, uniqueCategories);
      console.log(`📊 Unique actions found (first 30):`, uniqueActions.slice(0, 30));
      
      // Show sample logs for debugging
      if (logs.length > 0) {
        console.log(`📊 Sample logs (first 5):`, logs.slice(0, 5).map(log => ({
          id: log.id,
          action: log.action,
          userRole: log.userRole,
          category: log.category,
          userEmail: log.userEmail,
          timestamp: log.timestamp
        })));
      }
      
      // Vessel management actions that admins perform
      const adminVesselActions = [
        'VESSEL_APPROVED', 
        'VESSEL_REJECTED', 
        'VESSEL_STEP_APPROVED',
        'VESSEL_COAST_GUARD_VERIFIED', 
        'VESSEL_AWAITING_FINAL_APPROVAL',
        'VESSEL_APPROVAL_STEP_UPDATED',
        'VESSEL_ACCESS_GRANTED', 
        'VESSEL_ACCESS_REVOKED',
        'VESSEL_DELETED',
        'VESSEL_RESTORED',
        'DOCUMENT_APPROVED',
        'DOCUMENT_REJECTED'
      ];
      
      // Filter for admin actions - be more inclusive to catch all admin-related actions
      // This is for the admin side audit logs - only show actions made by regular admins
      logs = logs.filter(log => {
        const userRole = (log.userRole || '').toLowerCase().trim();
        const category = (log.category || '').toUpperCase();
        const action = (log.action || '').toUpperCase();
        const userEmail = (log.userEmail || '').toLowerCase();
        
        // Exclude super_admin actions
        if (userRole === 'super_admin') {
          return false;
        }
        
        // Include logs that:
        // 1. Have userRole === 'admin' (regular admin)
        // 2. OR have category === 'ADMIN' (admin actions category)
        // 3. OR are specific vessel management actions (approvals, rejections, access grants/revokes)
        // 4. OR have admin-related keywords in email (for debugging - can be removed later)
        const isAdminRole = userRole === 'admin';
        const isAdminCategory = category === 'ADMIN';
        const isAdminVesselAction = adminVesselActions.includes(action);
        
        // Also check if email contains 'admin' (temporary - for debugging)
        // This helps catch logs that might have been created with different role formats
        const hasAdminEmail = userEmail.includes('admin') && !userEmail.includes('super');
        
        const shouldInclude = isAdminRole || isAdminCategory || isAdminVesselAction || hasAdminEmail;
        
        return shouldInclude;
      });
      
      console.log(`📊 Filtered admin logs: ${logs.length}`);
      
      // If still no logs found, try a very permissive fallback
      if (logs.length === 0 && querySnapshot.docs.length > 0) {
        console.warn('⚠️ No admin logs found after filtering.');
        console.warn('📋 Showing ALL logs from database for debugging:');
        querySnapshot.docs.forEach((doc, index) => {
          const data = doc.data();
          const logInfo = {
            id: doc.id,
            action: data.action,
            userRole: data.userRole,
            category: data.category,
            userEmail: data.userEmail,
            userId: data.userId,
            description: data.description,
            timestamp: data.timestamp,
            severity: data.severity,
            metadata: data.metadata,
            allFields: Object.keys(data)
          };
          console.warn(`Log ${index + 1}:`, JSON.stringify(logInfo, null, 2));
          
          // Also log why it's excluded
          if (data.userRole?.toLowerCase() === 'super_admin') {
            console.warn(`   ⚠️ This log is from super_admin (${data.userEmail}) and is correctly excluded from admin audit logs.`);
          }
        });
        
        // Very permissive fallback: show any logs with ADMIN category or admin-related actions
        // This helps when logs exist but role field might be missing or different
        console.warn('🔄 Trying very permissive filter - showing any logs with ADMIN category or vessel management actions...');
        const permissiveLogs = querySnapshot.docs.map(doc => {
          const data = doc.data();
          const logRole = (data.userRole || '').toLowerCase();
          const logCategory = (data.category || '').toUpperCase();
          const logAction = (data.action || '').toUpperCase();
          const logEmail = (data.userEmail || '').toLowerCase();
          
          console.log(`🔍 Checking log:`, {
            action: logAction,
            role: logRole,
            category: logCategory,
            email: logEmail,
            isAdminCategory: logCategory === 'ADMIN',
            isAdminAction: adminVesselActions.includes(logAction),
            hasAdminEmail: logEmail.includes('admin') && !logEmail.includes('super'),
            isAdminRole: logRole === 'admin'
          });
          
          // Exclude super_admin
          if (logRole === 'super_admin') {
            console.log('❌ Excluded: super_admin role');
            return null;
          }
          
          // Very permissive: include if:
          // 1. Category is ADMIN
          // 2. Action is admin-related (vessel approvals, etc.)
          // 3. Email contains 'admin' (but not 'super')
          // 4. Role is admin (even if case is different)
          // 5. OR if role is missing but email has admin (for debugging)
          const shouldInclude = logCategory === 'ADMIN' || 
              adminVesselActions.includes(logAction) ||
              (logEmail.includes('admin') && !logEmail.includes('super')) ||
              logRole === 'admin' ||
              (!logRole && logEmail.includes('admin') && !logEmail.includes('super'));
          
          if (shouldInclude) {
            console.log('✅ Including log with permissive filter');
            // Convert timestamp
            const logData = { id: doc.id, ...data };
            if (logData.timestamp && typeof logData.timestamp.toDate === 'function') {
              logData.timestamp = logData.timestamp.toDate();
            } else if (logData.timestamp && typeof logData.timestamp === 'string') {
              logData.timestamp = new Date(logData.timestamp);
            }
            return logData;
          } else {
            console.log('❌ Log does not match permissive filter criteria');
          }
          return null;
        }).filter(Boolean);
        
        if (permissiveLogs.length > 0) {
          console.warn(`✅ Found ${permissiveLogs.length} logs with permissive filter - using these`);
          logs = permissiveLogs;
        } else {
          console.warn('❌ No logs found even with permissive filter.');
          console.warn('💡 Suggestion: The log might need to be created with proper admin role. Check the log structure above.');
        }
      }
      
      // Apply all filters in memory to avoid index requirements
      if (filters.category) {
        logs = logs.filter(log => log.category === filters.category);
      }
      if (filters.severity) {
        logs = logs.filter(log => log.severity === filters.severity);
      }
      if (filters.action) {
        logs = logs.filter(log => log.action === filters.action);
      }
      if (filters.adminEmail) {
        logs = logs.filter(log => 
          log.userEmail?.toLowerCase() === filters.adminEmail.toLowerCase()
        );
      }
      if (filters.startDate) {
        const startDate = new Date(filters.startDate);
        logs = logs.filter(log => {
          const logDate = new Date(log.timestamp?.toDate?.() || log.timestamp);
          return logDate >= startDate;
        });
      }
      if (filters.endDate) {
        const endDate = new Date(filters.endDate);
        endDate.setHours(23, 59, 59, 999); // Include entire end date
        logs = logs.filter(log => {
          const logDate = new Date(log.timestamp?.toDate?.() || log.timestamp);
          return logDate <= endDate;
        });
      }
      
      console.log(`✅ Found ${logs.length} admin audit logs`);
      return logs;
    } catch (error) {
      console.error('❌ Error getting audit logs:', error);
      throw error;
    }
  },

  async getAllClients() {
    try {
      console.log('🔍 Fetching all client accounts...');
      const snapshot = await getDocs(collection(db, 'client'));
      const clients = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      console.log(`✅ Found ${clients.length} client accounts`);
      return clients;
    } catch (error) {
      console.error('❌ Error getting all clients:', error);
      throw error;
    }
  },

  async updateClientStatus(clientId, status) {
    try {
      console.log(`🔄 Updating client ${clientId} status to ${status}`);
      const clientRef = doc(db, 'client', clientId);
      await updateDoc(clientRef, {
        accountStatus: status,
        updatedAt: serverTimestamp()
      });
      console.log(`✅ Client status updated successfully`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error updating client status:', error);
      throw error;
    }
  },

  // Get all vessels with their details
  async getAllVesselsDetails() {
    try {
      console.log('🔍 Fetching all vessels with details...');
      const snapshot = await getDocs(collection(db, 'vessels'));
      const vessels = snapshot.docs.map(vesselDoc => {
        const data = vesselDoc.data();
        return {
          id: vesselDoc.id,
          vesselName: data.vesselName || 'N/A',
          officialNumber: data.officialNumber || 'N/A',
          imoNumber: data.imoNumber || 'N/A',
          flag: data.flag || 'N/A',
          vesselType: data.vesselType || 'N/A',
          grossTonnage: data.grossTonnage || 'N/A',
          submissionStatus: data.submissionStatus || 'pending',
          createdAt: data.createdAt,
          userId: data.userId || 'N/A',
          clientId: data.clientId || 'N/A'
        };
      });
      console.log(`✅ Found ${vessels.length} vessels`);
      return vessels;
    } catch (error) {
      console.error('❌ Error fetching vessels:', error);
      throw error;
    }
  },

  // Get all clients with their details
  async getAllClientsDetails() {
    try {
      console.log('🔍 Fetching all clients with details...');
      const snapshot = await getDocs(collection(db, 'client'));
      const clients = snapshot.docs.map(clientDoc => {
        const data = clientDoc.data();
        return {
          id: clientDoc.id,
          username: data.username || 'N/A',
          email: data.email || 'N/A',
          companyName: data.companyName || 'N/A',
          accountStatus: data.accountStatus || 'pending',
          vesselAccess: data.vesselAccess || [],
          createdAt: data.createdAt
        };
      });
      console.log(`✅ Found ${clients.length} clients`);
      return clients;
    } catch (error) {
      console.error('❌ Error fetching clients:', error);
      throw error;
    }
  },

  // Get active vessel access with details
  async getActiveVesselAccessDetails() {
    try {
      console.log('🔍 Fetching active vessel access details...');
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      const accessDetails = [];
      
      clientsSnapshot.docs.forEach(clientDoc => {
        const clientData = clientDoc.data();
        const vesselAccess = clientData.vesselAccess || [];
        
        vesselAccess.forEach(access => {
          if (access.isActive && access.vesselId) {
            const validUntil = access.validUntil;
            const isValid = !validUntil || new Date(validUntil) > new Date();
            
            if (isValid) {
              accessDetails.push({
                clientId: clientDoc.id,
                clientUsername: clientData.username || clientData.email || 'N/A',
                clientEmail: clientData.email || 'N/A',
                vesselId: access.vesselId,
                vesselName: access.vesselName || 'N/A',
                accessLevel: access.accessLevel || 'N/A',
                grantedAt: access.grantedAt,
                validUntil: access.validUntil,
                grantedBy: access.grantedBy || 'N/A'
              });
            }
          }
        });
      });
      
      console.log(`✅ Found ${accessDetails.length} active vessel access grants`);
      return accessDetails;
    } catch (error) {
      console.error('❌ Error fetching vessel access details:', error);
      throw error;
    }
  },

  // Get all certificates with details
  async getAllCertificatesDetails() {
    try {
      console.log('🔍 Fetching all certificates with details...');
      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      const certificates = [];
      
      for (const vesselDoc of vesselsSnapshot.docs) {
        const certSnapshot = await getDocs(collection(db, 'vessels', vesselDoc.id, 'certificates'));
        
        certSnapshot.docs.forEach(certDoc => {
          const certData = certDoc.data();
          certificates.push({
            id: certDoc.id,
            vesselId: vesselDoc.id,
            vesselName: vesselDoc.data().vesselName || 'N/A',
            certificateType: certData.certificateType || certData.name || 'N/A',
            certificateNumber: certData.certificateNumber || 'N/A',
            dateIssued: certData.dateIssued,
            dateExpiry: certData.dateExpiry,
            status: certData.status || 'unknown',
            issuingAuthority: certData.issuingAuthority || 'N/A'
          });
        });
      }
      
      console.log(`✅ Found ${certificates.length} certificates`);
      return certificates;
    } catch (error) {
      console.error('❌ Error fetching certificates:', error);
      throw error;
    }
  },

  // Get all admins with details
  async getAllAdminsDetails() {
    try {
      console.log('🔍 Fetching all admins with details...');
      const snapshot = await getDocs(collection(db, 'users'));
      const admins = snapshot.docs
        .filter(doc => doc.data().role === 'admin')
        .map(adminDoc => {
          const data = adminDoc.data();
          return {
            id: adminDoc.id,
            username: data.username || 'N/A',
            email: data.email || 'N/A',
            status: data.status || 'pending',
            createdAt: data.createdAt,
            lastLogin: data.lastLogin
          };
        });
      
      console.log(`✅ Found ${admins.length} admins`);
      return admins;
    } catch (error) {
      console.error('❌ Error fetching admins:', error);
      throw error;
    }
  },

  /**
   * Clear all logs from system_logs and audit_logs collections
   * WARNING: This operation is irreversible!
   * @returns {Promise<Object>} Result object with deletion counts
   */
  async clearAllLogs() {
    try {
      console.log('🚀 Starting log cleanup process...');
      console.log('⚠️  WARNING: This will permanently delete all admin audit logs and system logs!');
      
      const results = {
        system_logs: { success: false, deleted: 0 },
        audit_logs: { success: false, deleted: 0 }
      };

      // Helper function to delete a collection
      const deleteCollection = async (collectionName) => {
        console.log(`\n🗑️  Starting deletion of '${collectionName}' collection...`);
        
        try {
          const collectionRef = collection(db, collectionName);
          let totalDeleted = 0;
          let batchCount = 0;
          
          // Keep fetching and deleting in batches until no more documents
          while (true) {
            // Fetch documents (up to 500 per batch)
            const snapshot = await getDocs(collectionRef);
            
            if (snapshot.empty) {
              console.log(`✅ No more documents in '${collectionName}' collection`);
              break;
            }
            
            console.log(`📊 Found ${snapshot.size} documents in batch ${batchCount + 1}`);
            
            // Create a batch for deletion (max 500 operations per batch)
            const batch = writeBatch(db);
            let batchSize = 0;
            
            snapshot.docs.forEach((docSnapshot) => {
              if (batchSize < 500) {
                batch.delete(doc(db, collectionName, docSnapshot.id));
                batchSize++;
              }
            });
            
            // Commit the batch
            await batch.commit();
            totalDeleted += batchSize;
            batchCount++;
            
            console.log(`✅ Deleted ${batchSize} documents (Total: ${totalDeleted})`);
            
            // If we got less than 500 documents, we're done
            if (snapshot.size < 500) {
              break;
            }
          }
          
          console.log(`\n✅ Successfully deleted ${totalDeleted} documents from '${collectionName}' collection`);
          return { success: true, deleted: totalDeleted };
          
        } catch (error) {
          if (error.code === 'not-found' || error.message?.includes('not found')) {
            console.log(`ℹ️  Collection '${collectionName}' does not exist or is empty`);
            return { success: true, deleted: 0, message: 'Collection does not exist' };
          }
          
          console.error(`❌ Error deleting '${collectionName}' collection:`, error);
          return { success: false, error: error.message };
        }
      };

      // Delete from system_logs collection
      results.system_logs = await deleteCollection('system_logs');
      
      // Delete from audit_logs collection (if it exists)
      results.audit_logs = await deleteCollection('audit_logs');
      
      // Summary
      const totalDeleted = (results.system_logs.deleted || 0) + (results.audit_logs.deleted || 0);
      
      console.log('\n' + '='.repeat(60));
      console.log('📊 CLEANUP SUMMARY');
      console.log('='.repeat(60));
      console.log(`system_logs: ${results.system_logs.success ? '✅' : '❌'} ${results.system_logs.deleted || 0} documents deleted`);
      console.log(`audit_logs: ${results.audit_logs.success ? '✅' : '❌'} ${results.audit_logs.deleted || 0} documents deleted`);
      console.log(`\n🎉 Total documents deleted: ${totalDeleted}`);
      console.log('='.repeat(60));
      
      return {
        success: results.system_logs.success && results.audit_logs.success,
        system_logs: results.system_logs,
        audit_logs: results.audit_logs,
        totalDeleted
      };
      
    } catch (error) {
      console.error('❌ Fatal error clearing logs:', error);
      throw error;
    }
  },

  /**
   * Clear all notifications from the notifications collection
   * WARNING: This operation is irreversible!
   * @returns {Promise<Object>} Result object with deletion count
   */
  async clearAllNotifications() {
    try {
      console.log('🚀 Starting notifications cleanup process...');
      console.log('⚠️  WARNING: This will permanently delete all notifications!');
      
      const collectionName = 'notifications';
      console.log(`\n🗑️  Starting deletion of '${collectionName}' collection...`);
      
      try {
        const collectionRef = collection(db, collectionName);
        let totalDeleted = 0;
        let batchCount = 0;
        
        // Keep fetching and deleting in batches until no more documents
        while (true) {
          // Fetch documents (up to 500 per batch)
          const snapshot = await getDocs(collectionRef);
          
          if (snapshot.empty) {
            console.log(`✅ No more documents in '${collectionName}' collection`);
            break;
          }
          
          console.log(`📊 Found ${snapshot.size} documents in batch ${batchCount + 1}`);
          
          // Create a batch for deletion (max 500 operations per batch)
          const batch = writeBatch(db);
          let batchSize = 0;
          
          snapshot.docs.forEach((docSnapshot) => {
            if (batchSize < 500) {
              batch.delete(doc(db, collectionName, docSnapshot.id));
              batchSize++;
            }
          });
          
          // Commit the batch
          await batch.commit();
          totalDeleted += batchSize;
          batchCount++;
          
          console.log(`✅ Deleted ${batchSize} documents (Total: ${totalDeleted})`);
          
          // If we got less than 500 documents, we're done
          if (snapshot.size < 500) {
            break;
          }
        }
        
        console.log(`\n✅ Successfully deleted ${totalDeleted} documents from '${collectionName}' collection`);
        return { success: true, deleted: totalDeleted };
        
      } catch (error) {
        if (error.code === 'not-found' || error.message?.includes('not found')) {
          console.log(`ℹ️  Collection '${collectionName}' does not exist or is empty`);
          return { success: true, deleted: 0, message: 'Collection does not exist' };
        }
        
        console.error(`❌ Error deleting '${collectionName}' collection:`, error);
        return { success: false, error: error.message };
      }
      
    } catch (error) {
      console.error('❌ Fatal error clearing notifications:', error);
      throw error;
    }
  },

  /**
   * Clear all vessel access requests from the vesselAccessRequests collection
   * WARNING: This operation is irreversible!
   * @returns {Promise<Object>} Result object with deletion count
   */
  async clearAllAccessRequests() {
    try {
      console.log('🚀 Starting access requests cleanup process...');
      console.log('⚠️  WARNING: This will permanently delete all vessel access requests!');
      
      const collectionName = 'vesselAccessRequests';
      console.log(`\n🗑️  Starting deletion of '${collectionName}' collection...`);
      
      try {
        const collectionRef = collection(db, collectionName);
        let totalDeleted = 0;
        let batchCount = 0;
        
        // Keep fetching and deleting in batches until no more documents
        while (true) {
          // Fetch documents (up to 500 per batch)
          const snapshot = await getDocs(collectionRef);
          
          if (snapshot.empty) {
            console.log(`✅ No more documents in '${collectionName}' collection`);
            break;
          }
          
          console.log(`📊 Found ${snapshot.size} documents in batch ${batchCount + 1}`);
          
          // Create a batch for deletion (max 500 operations per batch)
          const batch = writeBatch(db);
          let batchSize = 0;
          
          snapshot.docs.forEach((docSnapshot) => {
            if (batchSize < 500) {
              batch.delete(doc(db, collectionName, docSnapshot.id));
              batchSize++;
            }
          });
          
          // Commit the batch
          await batch.commit();
          totalDeleted += batchSize;
          batchCount++;
          
          console.log(`✅ Deleted ${batchSize} documents (Total: ${totalDeleted})`);
          
          // If we got less than 500 documents, we're done
          if (snapshot.size < 500) {
            break;
          }
        }
        
        console.log(`\n✅ Successfully deleted ${totalDeleted} documents from '${collectionName}' collection`);
        return { success: true, deleted: totalDeleted };
        
      } catch (error) {
        if (error.code === 'not-found' || error.message?.includes('not found')) {
          console.log(`ℹ️  Collection '${collectionName}' does not exist or is empty`);
          return { success: true, deleted: 0, message: 'Collection does not exist' };
        }
        
        console.error(`❌ Error deleting '${collectionName}' collection:`, error);
        return { success: false, error: error.message };
      }
      
    } catch (error) {
      console.error('❌ Fatal error clearing access requests:', error);
      throw error;
    }
  }
};

export default superAdminService;