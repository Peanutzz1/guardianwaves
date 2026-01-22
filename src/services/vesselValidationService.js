import { db } from '../config/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';

/**
 * Enhanced Vessel Validation Service
 * Handles vessel name uniqueness validation with status-aware blocking
 */
class VesselValidationService {
  /**
   * Validate vessel registration for uniqueness
   * @param {string} vesselName - The vessel name to validate
   * @param {string} imoNumber - The Official Number to validate
   * @param {string} userId - The user ID (optional, for checking user's existing vessels)
   * @returns {Promise<{canRegister: boolean, reason: string, existingVessel: object|null, validationType: string}>}
   */
  async validateVesselRegistration(vesselName, imoNumber, userId = null) {
    try {
      console.log('🔍 Validating vessel registration:', { vesselName, imoNumber, userId });
      
      // Get all vessels from database
      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log('📊 Found vessels in database:', allVessels.length);
      console.log('📋 All vessel names:', allVessels.map(v => ({ name: v.vesselName, status: v.submissionStatus })));

      // Check for duplicate vessel name (case-insensitive)
      const duplicateName = allVessels.find(vessel => {
        if (!vessel.vesselName) return false;
        const existingName = vessel.vesselName.toLowerCase().trim();
        const newName = vesselName.toLowerCase().trim();
        console.log('🔍 Comparing vessel names:', { existingName, newName, match: existingName === newName });
        return existingName === newName;
      });

      // Check for duplicate Official Number (if provided and not "NA")
      // Compare full value including hyphens for exact uniqueness
      const officialUpper = imoNumber?.trim().toUpperCase();
      const isOfficialNA = officialUpper === 'NA' || officialUpper === 'N.A' || officialUpper === 'N.A.';
      
      let duplicateOfficial = null;
      if (imoNumber && !isOfficialNA) {
        // Compare full official number (case-insensitive, trimmed) including hyphens
        const officialNumberNormalized = imoNumber.trim().toUpperCase();
        duplicateOfficial = allVessels.find(vessel => {
          if (!vessel.imoNumber) return false;
          const vesselOfficialNormalized = vessel.imoNumber.trim().toUpperCase();
          return vesselOfficialNormalized === officialNumberNormalized;
        });
      }

      // Check if user already has a vessel (one vessel per account policy)
      let userVessel = null;
      if (userId) {
        userVessel = allVessels.find(vessel => vessel.clientId === userId);
      }

      // Validation Results
      
      // 1. Check if user already has a vessel
      if (userVessel) {
        const status = userVessel.submissionStatus || 'pending';
        return {
          canRegister: false,
          reason: `You can only register one vessel per account. You already have a registered vessel "${userVessel.vesselName}" with status: ${status.toUpperCase()}.`,
          existingVessel: userVessel,
          validationType: 'user_limit'
        };
      }

      // 2. Check for duplicate Official Number
      if (duplicateOfficial) {
        const status = duplicateOfficial.submissionStatus || 'pending';
        return {
          canRegister: false,
          reason: `Official Number ${imoNumber} is already registered for vessel "${duplicateOfficial.vesselName}" (Status: ${status.toUpperCase()}). Each vessel must have a unique official number.`,
          existingVessel: duplicateOfficial,
          validationType: 'imo_duplicate'
        };
      }

      // 3. Check for duplicate vessel name
      if (duplicateName) {
        const status = duplicateName.submissionStatus || 'pending';
        
        switch (status) {
          case 'pending':
            return {
              canRegister: false,
              reason: `Vessel "${vesselName}" is already registered and pending approval. Please wait for admin review or contact support if you believe this is an error.`,
              existingVessel: duplicateName,
              validationType: 'name_duplicate_pending'
            };
            
          case 'approved':
            return {
              canRegister: false,
              reason: `Vessel "${vesselName}" is already registered and approved. If you are a crew member of this vessel, please request access instead of registering a new vessel.`,
              existingVessel: duplicateName,
              validationType: 'name_duplicate_approved'
            };
            
          case 'declined':
            return {
              canRegister: true,
              reason: `Vessel "${vesselName}" was previously declined. You may proceed with registration.`,
              existingVessel: duplicateName,
              validationType: 'name_duplicate_declined'
            };
            
          default:
            return {
              canRegister: false,
              reason: `Vessel "${vesselName}" is already registered with status: ${status.toUpperCase()}. Please contact support for assistance.`,
              existingVessel: duplicateName,
              validationType: 'name_duplicate_unknown'
            };
        }
      }

      // All validations passed
      return {
        canRegister: true,
        reason: '',
        existingVessel: null,
        validationType: 'valid'
      };

    } catch (error) {
      console.error('❌ Error validating vessel registration:', error);
      return {
        canRegister: false,
        reason: 'Unable to verify vessel registration. Please check your connection and try again.',
        existingVessel: null,
        validationType: 'error'
      };
    }
  }

  /**
   * Check if a vessel name exists in the database
   * @param {string} vesselName - The vessel name to check
   * @returns {Promise<{exists: boolean, vessel: object|null}>}
   */
  async checkVesselNameExists(vesselName) {
    try {
      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      const existingVessel = allVessels.find(vessel => 
        vessel.vesselName?.toLowerCase().trim() === vesselName.toLowerCase().trim()
      );

      return {
        exists: !!existingVessel,
        vessel: existingVessel
      };
    } catch (error) {
      console.error('❌ Error checking vessel name existence:', error);
      return {
        exists: false,
        vessel: null
      };
    }
  }

  /**
   * Check if an Official Number exists in the database
   * @param {string} imoNumber - The Official Number to check
   * @returns {Promise<{exists: boolean, vessel: object|null}>}
   */
  async checkIMONumberExists(imoNumber) {
    try {
      const officialUpper = imoNumber?.trim().toUpperCase();
      const isOfficialNA = officialUpper === 'NA' || officialUpper === 'N.A' || officialUpper === 'N.A.';
      
      if (isOfficialNA) {
        return { exists: false, vessel: null };
      }

      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Compare full official number (case-insensitive, trimmed) including hyphens
      const officialNumberNormalized = imoNumber.trim().toUpperCase();
      const existingVessel = allVessels.find(vessel => {
        if (!vessel.imoNumber) return false;
        const vesselOfficialNormalized = vessel.imoNumber.trim().toUpperCase();
        return vesselOfficialNormalized === officialNumberNormalized;
      });

      return {
        exists: !!existingVessel,
        vessel: existingVessel
      };
    } catch (error) {
      console.error('❌ Error checking Official Number existence:', error);
      return {
        exists: false,
        vessel: null
      };
    }
  }

  /**
   * Get validation suggestions for duplicate vessels
   * @param {string} vesselName - The vessel name
   * @param {string} imoNumber - The IMO number
   * @returns {Promise<{suggestions: Array, alternatives: Array}>}
   */
  async getValidationSuggestions(vesselName, imoNumber) {
    try {
      const vesselsSnapshot = await getDocs(collection(db, 'vessels'));
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      const suggestions = [];
      const alternatives = [];

      // Find similar vessel names
      const similarNames = allVessels.filter(vessel => {
        if (!vessel.vesselName) return false;
        const name1 = vessel.vesselName.toLowerCase();
        const name2 = vesselName.toLowerCase();
        
        // Check for partial matches or similar names
        return name1.includes(name2) || name2.includes(name1) || 
               this.calculateSimilarity(name1, name2) > 0.7;
      });

      similarNames.forEach(vessel => {
        suggestions.push({
          type: 'similar_name',
          vessel: vessel,
          similarity: this.calculateSimilarity(vessel.vesselName.toLowerCase(), vesselName.toLowerCase())
        });
      });

      // Find vessels with similar Official Number patterns
      if (imoNumber && !['NA', 'N.A', 'N.A.'].includes(imoNumber.toUpperCase())) {
        const officialNormalized = imoNumber.trim().toUpperCase();
        const similarOfficials = allVessels.filter(vessel => {
          if (!vessel.imoNumber) return false;
          const vesselOfficialNormalized = vessel.imoNumber.trim().toUpperCase();
          return vesselOfficialNormalized.length === officialNormalized.length && 
                 this.calculateSimilarity(vesselOfficialNormalized, officialNormalized) > 0.8;
        });

        similarOfficials.forEach(vessel => {
          alternatives.push({
            type: 'similar_imo',
            vessel: vessel,
            similarity: this.calculateSimilarity(vessel.imoNumber.trim().toUpperCase(), officialNormalized)
          });
        });
      }

      return {
        suggestions: suggestions.sort((a, b) => b.similarity - a.similarity),
        alternatives: alternatives.sort((a, b) => b.similarity - a.similarity)
      };
    } catch (error) {
      console.error('❌ Error getting validation suggestions:', error);
      return { suggestions: [], alternatives: [] };
    }
  }

  /**
   * Calculate string similarity using Levenshtein distance
   * @param {string} str1 - First string
   * @param {string} str2 - Second string
   * @returns {number} Similarity score (0-1)
   */
  calculateSimilarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 1.0;
    
    const distance = this.levenshteinDistance(longer, shorter);
    return (longer.length - distance) / longer.length;
  }

  /**
   * Calculate Levenshtein distance between two strings
   * @param {string} str1 - First string
   * @param {string} str2 - Second string
   * @returns {number} Distance
   */
  levenshteinDistance(str1, str2) {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }
}

// Create and export singleton instance
const vesselValidationService = new VesselValidationService();
export default vesselValidationService;
