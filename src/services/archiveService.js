import { db } from '../firebase';
import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  doc, 
  updateDoc,
  getDoc,
  Timestamp 
} from 'firebase/firestore';

/**
 * Enhanced Archive Service - Manages all types of archives
 * Handles: vessels, clients, certificates, shipping companies
 * No CSS dependencies - pure service layer
 */
class ArchiveService {
  constructor() {
    this.archiveCollection = 'archivedVessels';
    this.recoveryDays = 30; // Note: This is stored for reference, but restoration is allowed anytime
  }

  /**
   * Helper function to safely convert Firestore timestamps to JavaScript Date objects
   * Handles Firestore Timestamps, Date objects, strings, and null/undefined values
   */
  safeToDate(timestamp) {
    if (!timestamp) return null;
    if (timestamp instanceof Date) return timestamp;
    if (typeof timestamp.toDate === 'function') return timestamp.toDate();
    if (typeof timestamp === 'string') return new Date(timestamp);
    return null;
  }

  /**
   * Archive a declined vessel with full history
   */
  async archiveDeclinedVessel(vesselId, vesselData, declineReason, adminInfo) {
    try {
      console.log('📦 Archiving declined vessel:', vesselId);

      const archiveData = {
        originalVesselId: vesselId,
        vesselData: vesselData,
        archiveReason: 'declined',
        declineReason: declineReason || 'No reason provided',
        declinedBy: adminInfo.uid,
        declinedByEmail: adminInfo.email,
        declinedByName: adminInfo.displayName || adminInfo.email,
        archivedAt: Timestamp.now(),
        originalSubmittedAt: vesselData.submittedAt || null,
        originalReviewedAt: vesselData.reviewedAt || null,
        canRestore: true,
        restoreUntil: this.calculateRestoreDeadline(90),
        requiresApproval: false,
        status: 'archived',
        restoredAt: null,
        restoredBy: null,
        permanentlyDeletedAt: null,
        vesselName: vesselData.vesselName || 'Unknown',
        imoNumber: vesselData.imoNumber || 'N/A',
        companyOwner: vesselData.companyOwner || 'Unknown',
        vesselType: vesselData.vesselType || 'Unknown',
        submittedByEmail: vesselData.submittedByEmail || vesselData.userEmail || 'Unknown',
        archiveVersion: '1.0'
      };

      const archiveRef = await addDoc(collection(db, this.archiveCollection), archiveData);
      console.log('✅ Vessel archived successfully:', archiveRef.id);
      return archiveRef.id;
    } catch (error) {
      console.error('❌ Error archiving vessel:', error);
      throw error;
    }
  }

  /**
   * Get all archived vessels with filters
   */
  async getArchivedVessels(filters = {}) {
    try {
      console.log('📥 Fetching archived vessels with filters:', filters);

      // Build query based on filters
      let q;
      
      // Always get all records and filter client-side to avoid index issues
      console.log('🔍 Getting all records for client-side filtering');
      q = query(
        collection(db, this.archiveCollection),
        orderBy('archivedAt', 'desc')
      );

      const querySnapshot = await getDocs(q);
      console.log('📊 Query returned', querySnapshot.size, 'documents');
      
      const archives = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        console.log('📄 Document ID:', doc.id, 'Status:', data.status);
        let includeRecord = true;

        // Apply status filter (client-side)
        if (filters.status && filters.status !== 'all') {
          console.log('🔍 Filtering by status:', filters.status, 'vs document status:', data.status);
          if (data.status !== filters.status) {
            includeRecord = false;
            console.log('❌ Status mismatch - excluding document');
          } else {
            console.log('✅ Status match - including document');
          }
        }

        // Search filter
        if (filters.searchQuery && includeRecord) {
          const searchLower = filters.searchQuery.toLowerCase();
          const matchesSearch = (
            data.vesselName?.toLowerCase().includes(searchLower) ||
            data.imoNumber?.toLowerCase().includes(searchLower) ||
            data.companyOwner?.toLowerCase().includes(searchLower) ||
            data.declineReason?.toLowerCase().includes(searchLower)
          );
          if (!matchesSearch) includeRecord = false;
        }

        // Date range filter
        if (filters.startDate && filters.endDate && includeRecord) {
          const archivedDate = this.safeToDate(data.archivedAt);
          const start = new Date(filters.startDate);
          const end = new Date(filters.endDate);
          end.setHours(23, 59, 59, 999);
          if (archivedDate < start || archivedDate > end) includeRecord = false;
        }

        if (includeRecord) {
          archives.push({
            id: doc.id,
            ...data,
            archivedAt: this.safeToDate(data.archivedAt),
            originalSubmittedAt: data.originalSubmittedAt || null,
            restoreUntil: this.safeToDate(data.restoreUntil),
            restoredAt: this.safeToDate(data.restoredAt),
            permanentlyDeletedAt: this.safeToDate(data.permanentlyDeletedAt)
          });
        }
      });

      console.log(`✅ Found ${archives.length} archived vessels (filtered from ${querySnapshot.size} total)`);
      return archives;
    } catch (error) {
      console.error('❌ Error fetching archived vessels:', error);
      throw error;
    }
  }

  /**
   * Get single archived vessel
   */
  async getArchivedVessel(archiveId) {
    try {
      const archiveRef = doc(db, this.archiveCollection, archiveId);
      const archiveSnap = await getDoc(archiveRef);

      if (!archiveSnap.exists()) {
        throw new Error('Archive record not found');
      }

      const data = archiveSnap.data();
      
      return {
        id: archiveSnap.id,
        ...data,
        archivedAt: this.safeToDate(data.archivedAt),
        restoreUntil: this.safeToDate(data.restoreUntil),
        restoredAt: this.safeToDate(data.restoredAt)
      };
    } catch (error) {
      console.error('❌ Error fetching archived vessel:', error);
      throw error;
    }
  }

  /**
   * Restore archived vessel
   */
  async restoreArchivedVessel(archiveId, adminInfo) {
    try {
      console.log('♻️ Restoring archived vessel:', archiveId);

      const archivedVessel = await this.getArchivedVessel(archiveId);

      if (!archivedVessel.canRestore) {
        throw new Error('This vessel cannot be restored');
      }

      // No deadline check - archives can be restored anytime
      
      if (archivedVessel.status !== 'archived') {
        throw new Error('Vessel has already been restored or permanently deleted');
      }

      const restoredVesselData = {
        ...archivedVessel.vesselData,
        submissionStatus: 'pending',
        reviewComments: `Restored from archive on ${new Date().toLocaleDateString()}. Previous decline reason: ${archivedVessel.declineReason}`,
        restoredFromArchive: true,
        restoredAt: new Date().toISOString(),
        restoredBy: adminInfo.uid,
        restoredByName: adminInfo.displayName || adminInfo.email,
        lastUpdated: new Date().toISOString()
      };

      const originalVesselRef = doc(db, 'vessels', archivedVessel.originalVesselId);
      const originalVesselSnap = await getDoc(originalVesselRef);

      let restoredVesselId;

      if (originalVesselSnap.exists()) {
        await updateDoc(originalVesselRef, restoredVesselData);
        restoredVesselId = archivedVessel.originalVesselId;
        console.log('✅ Updated existing vessel document');
      } else {
        const vesselRef = await addDoc(collection(db, 'vessels'), restoredVesselData);
        restoredVesselId = vesselRef.id;
        console.log('✅ Created new vessel document');
      }

      const archiveRef = doc(db, this.archiveCollection, archiveId);
      await updateDoc(archiveRef, {
        status: 'restored',
        restoredAt: Timestamp.now(),
        restoredBy: adminInfo.uid,
        restoredByEmail: adminInfo.email,
        restoredByName: adminInfo.displayName || adminInfo.email,
        restoredVesselId: restoredVesselId
      });

      console.log('✅ Vessel restored successfully');
      return restoredVesselId;
    } catch (error) {
      console.error('❌ Error restoring vessel:', error);
      throw error;
    }
  }

  /**
   * Get archive statistics
   */
  async getArchiveStatistics() {
    try {
      const archives = await this.getArchivedVessels();
      
      const stats = {
        total: archives.length,
        byStatus: {
          archived: archives.filter(a => a.status === 'archived').length,
          restored: archives.filter(a => a.status === 'restored').length,
          permanently_deleted: archives.filter(a => a.status === 'permanently_deleted').length
        },
        canRestore: archives.filter(a => a.canRestore && a.status === 'archived').length,
        expiringSoon: archives.filter(a => {
          if (!a.restoreUntil || a.status !== 'archived') return false;
          const daysUntilExpiry = Math.ceil((a.restoreUntil - new Date()) / (1000 * 60 * 60 * 24));
          return daysUntilExpiry <= 7 && daysUntilExpiry > 0;
        }).length,
        thisMonth: archives.filter(a => {
          const archivedDate = a.archivedAt;
          const now = new Date();
          return archivedDate.getMonth() === now.getMonth() && 
                 archivedDate.getFullYear() === now.getFullYear();
        }).length
      };

      return stats;
    } catch (error) {
      console.error('❌ Error getting archive statistics:', error);
      throw error;
    }
  }

  /**
   * Calculate restore deadline
   */
  calculateRestoreDeadline(days) {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + days);
    return Timestamp.fromDate(deadline);
  }

  /**
   * Permanently delete archive (soft delete - marks as deleted)
   */
  async permanentlyDeleteArchive(archiveId, adminInfo) {
    try {
      console.log('🗑️ Permanently deleting archived vessel:', archiveId);

      const archiveRef = doc(db, this.archiveCollection, archiveId);
      await updateDoc(archiveRef, {
        status: 'permanently_deleted',
        permanentlyDeletedAt: Timestamp.now(),
        permanentlyDeletedBy: adminInfo.uid,
        permanentlyDeletedByEmail: adminInfo.email
      });

      console.log('✅ Archive marked as permanently deleted');
    } catch (error) {
      console.error('❌ Error permanently deleting archive:', error);
      throw error;
    }
  }

  // ==================== NEW METHODS FOR ALL ENTITY TYPES ====================

  /**
   * Archive any entity (soft delete) - Universal method
   * @param {string} entityType - 'vessels', 'clients', 'certificates', 'shippingCompanies'
   * @param {string} entityId - ID of the entity to archive
   * @param {Object} entityData - Full entity data
   * @param {string} deletionReason - Reason for deletion
   * @param {Object} adminInfo - Admin who performed the deletion
   * @param {Object} additionalData - Any additional data to store
   */
  async archiveEntity(entityType, entityId, entityData, deletionReason, adminInfo, additionalData = {}) {
    try {
      console.log(`📦 Archiving ${entityType}:`, entityId);

      // Map entity types to their archive data structure
      const archiveData = this.createArchiveData(entityType, entityId, entityData, deletionReason, adminInfo, additionalData);

      const archiveRef = await addDoc(collection(db, this.archiveCollection), archiveData);
      console.log(`✅ ${entityType} archived successfully:`, archiveRef.id);

      // Mark the original document as soft-deleted
      const originalCollection = this.getOriginalCollection(entityType);
      const originalEntityRef = doc(db, originalCollection, entityId);
      
      await updateDoc(originalEntityRef, {
        isSoftDeleted: true,
        softDeletedAt: Timestamp.now(),
        softDeletedBy: adminInfo.uid,
        softDeletedByEmail: adminInfo.email,
        softDeletedByName: adminInfo.displayName || adminInfo.email,
        archiveRecordId: archiveRef.id,
        archiveCollection: this.archiveCollection
      });
      
      console.log(`✅ Original ${entityType} document marked as soft-deleted: ${entityId}`);
      return archiveRef.id;
    } catch (error) {
      console.error(`❌ Error archiving ${entityType}:`, error);
      throw error;
    }
  }

  /**
   * Archive an embedded entity (like certificates in vessel document)
   * This method only creates the archive record without trying to update a non-existent document
   */
  async archiveEmbeddedEntity(entityType, entityId, entityData, deletionReason, adminInfo, additionalData = {}) {
    try {
      console.log(`📦 Archiving embedded ${entityType}:`, entityId);

      // Map entity types to their archive data structure
      const archiveData = this.createArchiveData(entityType, entityId, entityData, deletionReason, adminInfo, additionalData);

      const archiveRef = await addDoc(collection(db, this.archiveCollection), archiveData);
      console.log(`✅ Embedded ${entityType} archived successfully:`, archiveRef.id);

      // Note: We don't try to update the original document because it doesn't exist as a separate document
      // The parent document (e.g., vessel) should be updated separately by the caller
      
      return archiveRef.id;
    } catch (error) {
      console.error(`❌ Error archiving embedded ${entityType}:`, error);
      throw error;
    }
  }

  /**
   * Create archive data structure based on entity type
   */
  createArchiveData(entityType, entityId, entityData, deletionReason, adminInfo, additionalData) {
    const baseArchiveData = {
      originalEntityId: entityId,
      entityType: entityType,
      entityData: entityData,
      deletionReason: deletionReason || 'No reason provided',
      deletedBy: adminInfo.uid,
      deletedByEmail: adminInfo.email,
      deletedByName: adminInfo.displayName || adminInfo.email,
      deletedAt: Timestamp.now(),
      canRestore: true,
      restoreUntil: this.calculateRestoreDeadline(this.recoveryDays),
      status: 'archived',
      restoredAt: null,
      restoredBy: null,
      permanentlyDeletedAt: null,
      permanentlyDeletedBy: null,
      archiveVersion: '2.0' // Updated version for enhanced system
    };

    // Add entity-specific data
    switch (entityType) {
      case 'vessels':
        return {
          ...baseArchiveData,
          archiveReason: 'deleted', // Different from 'declined'
          vesselName: entityData.vesselName || 'Unknown',
          imoNumber: entityData.imoNumber || 'N/A',
          companyOwner: entityData.companyOwner || 'Unknown',
          vesselType: entityData.vesselType || 'Unknown',
          ...additionalData
        };
      
      case 'clients':
        return {
          ...baseArchiveData,
          archiveReason: 'deleted',
          companyName: entityData.companyName || 'Unknown',
          contactPerson: entityData.contactPerson || 'Unknown',
          email: entityData.email || 'Unknown',
          phoneNumber: entityData.phoneNumber || 'Unknown',
          ...additionalData
        };
      
      case 'certificates':
        return {
          ...baseArchiveData,
          archiveReason: 'deleted',
          certificateType: entityData.certificateType || 'Unknown',
          certificateNumber: entityData.certificateNumber || 'N/A',
          issuingAuthority: entityData.issuingAuthority || 'Unknown',
          vesselName: entityData.vesselName || 'Unknown',
          ...additionalData
        };
      
      case 'shippingCompanies':
        return {
          ...baseArchiveData,
          archiveReason: 'deleted',
          companyName: entityData.companyName || 'Unknown',
          registrationNumber: entityData.registrationNumber || 'N/A',
          contactPerson: entityData.contactPerson || 'Unknown',
          email: entityData.email || 'Unknown',
          ...additionalData
        };
      
      default:
        return {
          ...baseArchiveData,
          archiveReason: 'deleted',
          ...additionalData
        };
    }
  }

  /**
   * Get all archived entities with filters (enhanced to handle all types)
   */
  async getAllArchivedEntities(filters = {}) {
    try {
      console.log('📥 Fetching all archived entities with filters:', filters);

      let q = query(
        collection(db, this.archiveCollection),
        orderBy('deletedAt', 'desc')
      );

      const querySnapshot = await getDocs(q);
      const archives = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let includeRecord = true;

        // Apply entity type filter
        if (filters.entityType && filters.entityType !== 'all') {
          if (data.entityType !== filters.entityType) {
            includeRecord = false;
          }
        }

        // Apply status filter
        if (filters.status && filters.status !== 'all') {
          if (data.status !== filters.status) {
            includeRecord = false;
          }
        }

        // Apply search filter
        if (filters.searchQuery && includeRecord) {
          const searchLower = filters.searchQuery.toLowerCase();
          const searchableFields = this.getSearchableFields(data);
          const matchesSearch = searchableFields.some(field => 
            field && field.toLowerCase().includes(searchLower)
          );
          if (!matchesSearch) includeRecord = false;
        }

        // Apply date range filter
        if (filters.startDate && filters.endDate && includeRecord) {
          const deletedDate = this.safeToDate(data.deletedAt);
          const start = new Date(filters.startDate);
          const end = new Date(filters.endDate);
          end.setHours(23, 59, 59, 999);
          if (deletedDate < start || deletedDate > end) includeRecord = false;
        }

        if (includeRecord) {
          archives.push({
            id: doc.id,
            ...data,
            deletedAt: this.safeToDate(data.deletedAt),
            restoreUntil: this.safeToDate(data.restoreUntil),
            restoredAt: this.safeToDate(data.restoredAt),
            permanentlyDeletedAt: this.safeToDate(data.permanentlyDeletedAt)
          });
        }
      });

      console.log(`✅ Found ${archives.length} archived entities`);
      return archives;
    } catch (error) {
      console.error('❌ Error fetching archived entities:', error);
      throw error;
    }
  }

  /**
   * Get searchable fields for different entity types
   */
  getSearchableFields(data) {
    switch (data.entityType) {
      case 'vessels':
        return [
          data.entityData?.vesselName,
          data.entityData?.imoNumber,
          data.entityData?.companyOwner,
          data.entityData?.vesselType,
          data.vesselName,
          data.imoNumber,
          data.companyOwner
        ];
      case 'clients':
        return [
          data.entityData?.companyName,
          data.entityData?.contactPerson,
          data.entityData?.email,
          data.entityData?.phoneNumber,
          data.companyName,
          data.contactPerson,
          data.email
        ];
      case 'certificates':
        return [
          data.entityData?.certificateType,
          data.entityData?.certificateNumber,
          data.entityData?.issuingAuthority,
          data.entityData?.vesselName,
          data.certificateType,
          data.certificateNumber,
          data.issuingAuthority
        ];
      case 'shippingCompanies':
        return [
          data.entityData?.companyName,
          data.entityData?.registrationNumber,
          data.entityData?.contactPerson,
          data.entityData?.email,
          data.companyName,
          data.registrationNumber,
          data.contactPerson
        ];
      default:
        return [];
    }
  }

  /**
   * Restore archived entity (enhanced to handle all types)
   */
  async restoreArchivedEntity(archiveId, adminInfo) {
    try {
      console.log('♻️ Restoring archived entity:', archiveId);

      const archiveRef = doc(db, this.archiveCollection, archiveId);
      const archiveSnap = await getDoc(archiveRef);
      
      if (!archiveSnap.exists()) {
        throw new Error('Archive record not found');
      }

      const archivedEntity = archiveSnap.data();

      if (!archivedEntity.canRestore) {
        throw new Error('This entity cannot be restored');
      }

      // No deadline check - archives can be restored anytime
      
      if (archivedEntity.status !== 'archived') {
        throw new Error('Entity has already been restored or permanently deleted');
      }

      // Restore the entity to its original collection
      const restoredEntityData = {
        ...archivedEntity.entityData,
        restoredFromArchive: true,
        restoredAt: new Date().toISOString(),
        restoredBy: adminInfo.uid,
        restoredByName: adminInfo.displayName || adminInfo.email,
        lastUpdated: new Date().toISOString(),
        // Remove soft-delete flags to make it visible again
        isSoftDeleted: false,
        softDeletedAt: null,
        softDeletedBy: null,
        softDeletedByEmail: null,
        softDeletedByName: null,
        archiveRecordId: null,
        archiveCollection: null
      };

      const originalCollection = this.getOriginalCollection(archivedEntity.entityType);
      const originalEntityRef = doc(db, originalCollection, archivedEntity.originalEntityId);
      const originalEntitySnap = await getDoc(originalEntityRef);

      let restoredEntityId;

      if (originalEntitySnap.exists()) {
        await updateDoc(originalEntityRef, restoredEntityData);
        restoredEntityId = archivedEntity.originalEntityId;
        console.log('✅ Updated existing entity document');
      } else {
        // Create new document if original was deleted
        const entityRef = await addDoc(collection(db, originalCollection), restoredEntityData);
        restoredEntityId = entityRef.id;
        console.log('✅ Created new entity document');
      }

      // Update archive record
      await updateDoc(archiveRef, {
        status: 'restored',
        restoredAt: Timestamp.now(),
        restoredBy: adminInfo.uid,
        restoredByEmail: adminInfo.email,
        restoredByName: adminInfo.displayName || adminInfo.email,
        restoredEntityId: restoredEntityId
      });

      console.log(`✅ ${archivedEntity.entityType} restored successfully`);
      return restoredEntityId;
    } catch (error) {
      console.error('❌ Error restoring archived entity:', error);
      throw error;
    }
  }

  /**
   * Get original collection name for entity type
   */
  getOriginalCollection(entityType) {
    const collectionMap = {
      'vessels': 'vessels',
      'clients': 'client',
      'certificates': 'certificates',
      'shippingCompanies': 'shippingCompanies'
    };
    return collectionMap[entityType] || entityType;
  }

  /**
   * Get enhanced archive statistics
   */
  async getEnhancedArchiveStatistics() {
    try {
      const archives = await this.getAllArchivedEntities();
      
      const stats = {
        total: archives.length,
        byEntityType: {
          vessels: archives.filter(a => a.entityType === 'vessels').length,
          clients: archives.filter(a => a.entityType === 'clients').length,
          certificates: archives.filter(a => a.entityType === 'certificates').length,
          shippingCompanies: archives.filter(a => a.entityType === 'shippingCompanies').length
        },
        byStatus: {
          archived: archives.filter(a => a.status === 'archived').length,
          restored: archives.filter(a => a.status === 'restored').length,
          permanently_deleted: archives.filter(a => a.status === 'permanently_deleted').length
        },
        byArchiveReason: {
          declined: archives.filter(a => a.archiveReason === 'declined').length,
          deleted: archives.filter(a => a.archiveReason === 'deleted').length
        },
        recentlyDeleted: archives.filter(a => {
          const deletedDate = new Date(a.deletedAt);
          const weekAgo = new Date();
          weekAgo.setDate(weekAgo.getDate() - 7);
          return deletedDate > weekAgo;
        }).length
      };

      return stats;
    } catch (error) {
      console.error('❌ Error getting enhanced archive statistics:', error);
      throw error;
    }
  }

  // ==================== CLIENT-SIDE OFFICER/CREW ARCHIVE METHODS ====================

  /**
   * Archive officer/crew member (for client-side deletion)
   * @param {Object} officerData - The officer/crew data
   * @param {string} vesselId - ID of the vessel they belong to
   * @param {string} vesselName - Name of the vessel
   * @param {Object} clientInfo - Client who deleted the officer/crew
   * @param {string} deletionReason - Reason for deletion
   */
  async archiveOfficerCrew(officerData, vesselId, vesselName, clientInfo, deletionReason = '') {
    try {
      console.log('📦 Archiving officer/crew:', officerData.name);

      const archiveData = {
        entityType: 'officersCrew',
        originalEntityId: `${vesselId}_${officerData.name}_${Date.now()}`, // Unique ID
        entityData: officerData,
        vesselId: vesselId,
        vesselName: vesselName,
        deletionReason: deletionReason || 'Deleted by client',
        deletedBy: clientInfo.uid,
        deletedByEmail: clientInfo.email,
        deletedByName: clientInfo.displayName || clientInfo.email,
        deletedAt: Timestamp.now(),
        canRestore: true,
        restoreUntil: this.calculateRestoreDeadline(this.recoveryDays),
        status: 'archived',
        restoredAt: null,
        restoredBy: null,
        permanentlyDeletedAt: null,
        archiveVersion: '2.0',
        archiveReason: 'deleted',
        // Officer/Crew specific fields for easy searching
        officerName: officerData.name || 'Unknown',
        officerPosition: officerData.position || 'Unknown',
        officerRank: officerData.rank || 'N/A',
      };

      const archiveRef = await addDoc(collection(db, this.archiveCollection), archiveData);
      console.log('✅ Officer/Crew archived successfully:', archiveRef.id);
      return archiveRef.id;
    } catch (error) {
      console.error('❌ Error archiving officer/crew:', error);
      throw error;
    }
  }

  /**
   * Get archived officers/crew for a specific user (client-side)
   * @param {string} userId - User ID to filter by
   * @param {Object} filters - Additional filters
   */
  async getArchivedOfficersCrew(userId, filters = {}) {
    try {
      console.log('📥 Fetching archived officers/crew and certificates for user:', userId);

      // Get all archived officers/crew and certificates - filter client-side to avoid index issues
      // Note: Without ordering to avoid index requirements, we'll sort client-side
      const q = collection(db, this.archiveCollection);

      const querySnapshot = await getDocs(q);
      const archives = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let includeRecord = true;

        // Include both officers/crew and certificates records for this user
        if ((data.entityType !== 'officersCrew' && data.entityType !== 'certificates') || data.deletedBy !== userId) {
          includeRecord = false;
        }

        // Apply status filter
        if (filters.status && filters.status !== 'all' && includeRecord) {
          if (data.status !== filters.status) {
            includeRecord = false;
          }
        }

        // Apply search filter
        if (filters.searchQuery && includeRecord) {
          const searchLower = filters.searchQuery.toLowerCase();
          const matchesSearch = (
            data.officerName?.toLowerCase().includes(searchLower) ||
            data.officerPosition?.toLowerCase().includes(searchLower) ||
            data.officerRank?.toLowerCase().includes(searchLower) ||
            data.vesselName?.toLowerCase().includes(searchLower) ||
            data.certificateType?.toLowerCase().includes(searchLower) ||
            data.certificateNumber?.toLowerCase().includes(searchLower)
          );
          if (!matchesSearch) includeRecord = false;
        }

        // Apply date range filter
        if (filters.startDate && filters.endDate && includeRecord) {
          const deletedDate = this.safeToDate(data.deletedAt);
          const start = new Date(filters.startDate);
          const end = new Date(filters.endDate);
          end.setHours(23, 59, 59, 999);
          if (deletedDate < start || deletedDate > end) includeRecord = false;
        }

        if (includeRecord) {
          archives.push({
            id: doc.id,
            ...data,
            deletedAt: this.safeToDate(data.deletedAt),
            restoreUntil: this.safeToDate(data.restoreUntil),
            restoredAt: this.safeToDate(data.restoredAt),
            permanentlyDeletedAt: this.safeToDate(data.permanentlyDeletedAt)
          });
        }
      });

      // Sort by deletedAt in descending order (most recent first)
      archives.sort((a, b) => {
        const dateA = a.deletedAt || new Date(0);
        const dateB = b.deletedAt || new Date(0);
        return dateB - dateA;
      });

      console.log(`✅ Found ${archives.length} archived items (officers/crew and certificates) for user`);
      return archives;
    } catch (error) {
      console.error('❌ Error fetching archived officers/crew and certificates:', error);
      console.error('Error details:', {
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      throw error;
    }
  }

  /**
   * Restore archived officer/crew member
   * @param {string} archiveId - Archive record ID
   * @param {Object} clientInfo - Client restoring the officer
   */
  async restoreArchivedOfficerCrew(archiveId, clientInfo) {
    try {
      console.log('♻️ Restoring archived officer/crew:', archiveId);

      const archiveRef = doc(db, this.archiveCollection, archiveId);
      const archiveSnap = await getDoc(archiveRef);
      
      if (!archiveSnap.exists()) {
        throw new Error('Archive record not found');
      }

      const archivedOfficer = archiveSnap.data();

      if (!archivedOfficer.canRestore) {
        throw new Error('This officer/crew cannot be restored');
      }

      // No deadline check - archives can be restored anytime
      
      if (archivedOfficer.status !== 'archived') {
        throw new Error('Officer/Crew has already been restored or permanently deleted');
      }

      // Restore the officer/crew to the vessel's officersCrew array
      const vesselRef = doc(db, 'vessels', archivedOfficer.vesselId);
      const vesselSnap = await getDoc(vesselRef);

      if (!vesselSnap.exists()) {
        throw new Error('Original vessel not found');
      }

      const vesselData = vesselSnap.data();
      const currentOfficersCrew = vesselData.officersCrew || [];

      // Add the restored officer back to the array
      const restoredOfficerData = {
        ...archivedOfficer.entityData,
        restoredFromArchive: true,
        restoredAt: new Date().toISOString(),
        restoredBy: clientInfo.uid
      };

      await updateDoc(vesselRef, {
        officersCrew: [...currentOfficersCrew, restoredOfficerData],
        lastUpdated: new Date().toISOString()
      });

      // Update archive record
      await updateDoc(archiveRef, {
        status: 'restored',
        restoredAt: Timestamp.now(),
        restoredBy: clientInfo.uid,
        restoredByEmail: clientInfo.email,
        restoredByName: clientInfo.displayName || clientInfo.email
      });

      console.log('✅ Officer/Crew restored successfully');
      return archivedOfficer.vesselId;
    } catch (error) {
      console.error('❌ Error restoring officer/crew:', error);
      throw error;
    }
  }
}

const archiveService = new ArchiveService();
export default archiveService;

