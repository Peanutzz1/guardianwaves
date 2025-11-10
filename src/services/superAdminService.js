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
  serverTimestamp 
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
      
      // Try to get from audit_logs collection first
      let q = query(collection(db, 'audit_logs'));
      let auditLogsCount = 0;
      
      try {
        const auditQuerySnapshot = await getDocs(q);
        auditLogsCount = auditQuerySnapshot.size;
      } catch (e) {
        console.log('⚠️ No audit_logs collection found, using system_logs');
      }
      
      // If audit_logs is empty, fall back to system_logs
      if (auditLogsCount === 0) {
        console.log('📋 Fetching from system_logs collection instead...');
        q = query(collection(db, 'system_logs'));
      }
      
      // Try to order by timestamp (newest first)
      try {
        q = query(q, orderBy('timestamp', 'desc'));
      } catch (e) {
        console.log('⚠️ Could not order by timestamp, fetching without order');
        // Don't order if it fails
      }
      
      // Limit results
      const limitValue = filters.limit || 100;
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
      
      console.log(`✅ Found ${logs.length} audit logs`);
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
  }
};

export default superAdminService;