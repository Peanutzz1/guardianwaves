import { db } from '../firebase';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';

/**
 * Vessel Service - Handles vessel data operations
 * Provides methods to fetch vessel information by ID, name, or other criteria
 */
class VesselService {
  constructor() {
    this.collectionName = 'vessels';
  }

  /**
   * Fetch a single vessel by its document ID
   * @param {string} vesselId - The Firestore document ID
   * @returns {Promise<Object|null>} - Vessel data or null if not found
   */
  async getVesselById(vesselId) {
    try {
      if (!vesselId) {
        throw new Error('Vessel ID is required');
      }

      const vesselRef = doc(db, this.collectionName, vesselId);
      const vesselSnap = await getDoc(vesselRef);

      if (vesselSnap.exists()) {
        const vesselData = {
          id: vesselSnap.id,
          ...vesselSnap.data()
        };
        
        console.log('✅ Vessel fetched by ID:', vesselData);
        return vesselData;
      } else {
        console.log('❌ No vessel found with ID:', vesselId);
        return null;
      }
    } catch (error) {
      console.error('Error fetching vessel by ID:', error);
      throw error;
    }
  }

  /**
   * Fetch vessel name by document ID
   * @param {string} vesselId - The Firestore document ID
   * @returns {Promise<string|null>} - Vessel name or null if not found
   */
  async getVesselNameById(vesselId) {
    try {
      const vessel = await this.getVesselById(vesselId);
      
      if (vessel) {
        // Handle different possible field names for vessel name
        const vesselName = vessel.vesselName || vessel.name || vessel.vessel_name;
        
        if (vesselName) {
          console.log('✅ Vessel name fetched:', vesselName);
          return vesselName;
        } else {
          console.log('⚠️ Vessel found but no name field available');
          return null;
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error fetching vessel name by ID:', error);
      throw error;
    }
  }

  /**
   * Fetch multiple vessels by their document IDs
   * @param {string[]} vesselIds - Array of Firestore document IDs
   * @returns {Promise<Object[]>} - Array of vessel data objects
   */
  async getVesselsByIds(vesselIds) {
    try {
      if (!Array.isArray(vesselIds) || vesselIds.length === 0) {
        return [];
      }

      const vessels = [];
      
      // Process in batches to avoid overwhelming Firestore
      const batchSize = 10;
      for (let i = 0; i < vesselIds.length; i += batchSize) {
        const batch = vesselIds.slice(i, i + batchSize);
        
        const batchPromises = batch.map(async (vesselId) => {
          try {
            return await this.getVesselById(vesselId);
          } catch (error) {
            console.error(`Error fetching vessel ${vesselId}:`, error);
            return null;
          }
        });
        
        const batchResults = await Promise.all(batchPromises);
        vessels.push(...batchResults.filter(vessel => vessel !== null));
      }
      
      console.log(`✅ Fetched ${vessels.length} vessels out of ${vesselIds.length} requested`);
      return vessels;
    } catch (error) {
      console.error('Error fetching vessels by IDs:', error);
      throw error;
    }
  }

  /**
   * Search vessels by name (partial match)
   * @param {string} searchTerm - Search term for vessel name
   * @param {string} userId - Optional user ID to filter by user's vessels
   * @returns {Promise<Object[]>} - Array of matching vessel data objects
   */
  async searchVesselsByName(searchTerm, userId = null) {
    try {
      if (!searchTerm || searchTerm.trim().length < 2) {
        return [];
      }

      let vesselsQuery = collection(db, this.collectionName);
      
      // If userId is provided, filter by user's vessels
      if (userId) {
        vesselsQuery = query(vesselsQuery, where('userId', '==', userId));
      }
      
      const vesselsSnapshot = await getDocs(vesselsQuery);
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      // Filter by name (case-insensitive partial match)
      const searchLower = searchTerm.toLowerCase();
      const matchingVessels = allVessels.filter(vessel => {
        const vesselName = vessel.vesselName || vessel.name || vessel.vessel_name || '';
        return vesselName.toLowerCase().includes(searchLower);
      });
      
      console.log(`✅ Found ${matchingVessels.length} vessels matching "${searchTerm}"`);
      return matchingVessels;
    } catch (error) {
      console.error('Error searching vessels by name:', error);
      throw error;
    }
  }

  /**
   * Get all vessels for a specific user
   * @param {string} userId - User ID
   * @returns {Promise<Object[]>} - Array of user's vessel data objects
   */
  async getUserVessels(userId) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      const vesselsQuery = query(
        collection(db, this.collectionName),
        where('userId', '==', userId)
      );
      
      const vesselsSnapshot = await getDocs(vesselsQuery);
      const vessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log(`✅ Fetched ${vessels.length} vessels for user ${userId}`);
      return vessels;
    } catch (error) {
      console.error('Error fetching user vessels:', error);
      throw error;
    }
  }

  /**
   * Get vessel name with fallback options
   * @param {Object} vessel - Vessel data object
   * @returns {string} - Vessel name or fallback text
   */
  getVesselDisplayName(vessel) {
    if (!vessel) return 'Unknown Vessel';
    
    const vesselName = vessel.vesselName || vessel.name || vessel.vessel_name;
    
    if (vesselName) {
      return vesselName;
    }
    
    // Fallback to other identifying information
    if (vessel.imoNumber) {
      return `Vessel IMO: ${vessel.imoNumber}`;
    }
    
    if (vessel.callSign) {
      return `Vessel Call Sign: ${vessel.callSign}`;
    }
    
    return 'Unnamed Vessel';
  }

  /**
   * Validate vessel data structure
   * @param {Object} vessel - Vessel data object
   * @returns {Object} - Validation result with isValid and errors
   */
  validateVesselData(vessel) {
    const errors = [];
    
    if (!vessel) {
      errors.push('Vessel data is required');
      return { isValid: false, errors };
    }
    
    if (!vessel.id) {
      errors.push('Vessel ID is required');
    }
    
    const vesselName = vessel.vesselName || vessel.name || vessel.vessel_name;
    if (!vesselName) {
      errors.push('Vessel name is required');
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

// Create and export a singleton instance
const vesselService = new VesselService();
export default vesselService;
