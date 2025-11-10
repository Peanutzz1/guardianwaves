/**
 * Vessel Deletion Script for Guardian Waves
 * 
 * This script provides multiple options for deleting vessel documents:
 * 1. Delete all documents in the vessels collection
 * 2. Delete only pending submissions
 * 3. Delete only approved vessels
 * 4. Delete only declined vessels
 * 5. Delete vessels by specific criteria
 * 
 * IMPORTANT: This action is irreversible. Make sure to backup your data if needed.
 */

import { db } from './src/firebase.js';
import { collection, getDocs, doc, deleteDoc, query, where, orderBy } from 'firebase/firestore';

class VesselDeletionScript {
  constructor() {
    this.vesselsRef = collection(db, 'vessels');
  }

  /**
   * Get all vessels with their details
   */
  async getAllVessels() {
    try {
      console.log('🔍 Fetching all vessels...');
      const snapshot = await getDocs(this.vesselsRef);
      const vessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log(`📊 Found ${vessels.length} total vessels`);
      return vessels;
    } catch (error) {
      console.error('❌ Error fetching vessels:', error);
      throw error;
    }
  }

  /**
   * Get vessels by status
   */
  async getVesselsByStatus(status) {
    try {
      console.log(`🔍 Fetching vessels with status: ${status}`);
      const statusQuery = query(this.vesselsRef, where('submissionStatus', '==', status));
      const snapshot = await getDocs(statusQuery);
      const vessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log(`📊 Found ${vessels.length} vessels with status: ${status}`);
      return vessels;
    } catch (error) {
      console.error(`❌ Error fetching vessels with status ${status}:`, error);
      throw error;
    }
  }

  /**
   * Get vessels by account status
   */
  async getVesselsByAccountStatus(accountStatus) {
    try {
      console.log(`🔍 Fetching vessels with account status: ${accountStatus}`);
      const statusQuery = query(this.vesselsRef, where('accountStatus', '==', accountStatus));
      const snapshot = await getDocs(statusQuery);
      const vessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log(`📊 Found ${vessels.length} vessels with account status: ${accountStatus}`);
      return vessels;
    } catch (error) {
      console.error(`❌ Error fetching vessels with account status ${accountStatus}:`, error);
      throw error;
    }
  }

  /**
   * Delete specific vessels by IDs
   */
  async deleteVesselsByIds(vesselIds) {
    if (!vesselIds || vesselIds.length === 0) {
      console.log('⚠️ No vessel IDs provided');
      return { success: true, deleted: 0 };
    }

    console.log(`🗑️ Deleting ${vesselIds.length} vessels...`);
    
    const deletePromises = vesselIds.map(id => 
      deleteDoc(doc(db, 'vessels', id))
    );

    try {
      await Promise.all(deletePromises);
      console.log(`✅ Successfully deleted ${vesselIds.length} vessels`);
      return { success: true, deleted: vesselIds.length };
    } catch (error) {
      console.error('❌ Error deleting vessels:', error);
      throw error;
    }
  }

  /**
   * Delete all vessels in the collection
   */
  async deleteAllVessels() {
    console.log('🚀 Starting deletion of ALL vessels...');
    
    try {
      const vessels = await this.getAllVessels();
      
      if (vessels.length === 0) {
        console.log('ℹ️ No vessels found to delete');
        return { success: true, deleted: 0 };
      }

      // Show confirmation with vessel details
      console.log('\n📋 Vessels to be deleted:');
      vessels.forEach((vessel, index) => {
        console.log(`${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id}) - Status: ${vessel.submissionStatus || 'Unknown'}`);
      });

      const vesselIds = vessels.map(vessel => vessel.id);
      return await this.deleteVesselsByIds(vesselIds);
    } catch (error) {
      console.error('❌ Error deleting all vessels:', error);
      throw error;
    }
  }

  /**
   * Delete vessels by submission status
   */
  async deleteVesselsBySubmissionStatus(status) {
    console.log(`🚀 Starting deletion of vessels with status: ${status}`);
    
    try {
      const vessels = await this.getVesselsByStatus(status);
      
      if (vessels.length === 0) {
        console.log(`ℹ️ No vessels with status '${status}' found to delete`);
        return { success: true, deleted: 0 };
      }

      // Show confirmation with vessel details
      console.log(`\n📋 Vessels with status '${status}' to be deleted:`);
      vessels.forEach((vessel, index) => {
        console.log(`${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id})`);
      });

      const vesselIds = vessels.map(vessel => vessel.id);
      return await this.deleteVesselsByIds(vesselIds);
    } catch (error) {
      console.error(`❌ Error deleting vessels with status ${status}:`, error);
      throw error;
    }
  }

  /**
   * Delete vessels by account status
   */
  async deleteVesselsByAccountStatus(accountStatus) {
    console.log(`🚀 Starting deletion of vessels with account status: ${accountStatus}`);
    
    try {
      const vessels = await this.getVesselsByAccountStatus(accountStatus);
      
      if (vessels.length === 0) {
        console.log(`ℹ️ No vessels with account status '${accountStatus}' found to delete`);
        return { success: true, deleted: 0 };
      }

      // Show confirmation with vessel details
      console.log(`\n📋 Vessels with account status '${accountStatus}' to be deleted:`);
      vessels.forEach((vessel, index) => {
        console.log(`${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id}) - Submission Status: ${vessel.submissionStatus || 'Unknown'}`);
      });

      const vesselIds = vessels.map(vessel => vessel.id);
      return await this.deleteVesselsByIds(vesselIds);
    } catch (error) {
      console.error(`❌ Error deleting vessels with account status ${accountStatus}:`, error);
      throw error;
    }
  }

  /**
   * Interactive menu for deletion options
   */
  async showDeletionMenu() {
    console.log('\n🚢 Guardian Waves - Vessel Deletion Script');
    console.log('==========================================');
    
    try {
      // Get counts for all categories
      const allVessels = await this.getAllVessels();
      const pendingVessels = await this.getVesselsByStatus('pending');
      const approvedVessels = await this.getVesselsByStatus('approved');
      const declinedVessels = await this.getVesselsByStatus('declined');
      const preRegisteredVessels = await this.getVesselsByAccountStatus('pending_registration');

      console.log('\n📊 Current Vessel Statistics:');
      console.log(`   Total vessels: ${allVessels.length}`);
      console.log(`   Pending submissions: ${pendingVessels.length}`);
      console.log(`   Approved vessels: ${approvedVessels.length}`);
      console.log(`   Declined vessels: ${declinedVessels.length}`);
      console.log(`   Pre-registered vessels: ${preRegisteredVessels.length}`);

      console.log('\n🗑️ Deletion Options:');
      console.log('1. Delete ALL vessels (⚠️ DANGEROUS)');
      console.log('2. Delete pending submissions only');
      console.log('3. Delete approved vessels only');
      console.log('4. Delete declined vessels only');
      console.log('5. Delete pre-registered vessels only');
      console.log('6. Delete by specific vessel IDs');
      console.log('7. Show vessel details');
      console.log('8. Exit');

      // This would be used in a real interactive environment
      return {
        allVessels,
        pendingVessels,
        approvedVessels,
        declinedVessels,
        preRegisteredVessels
      };
    } catch (error) {
      console.error('❌ Error in deletion menu:', error);
      throw error;
    }
  }

  /**
   * Show detailed vessel information
   */
  showVesselDetails(vessels) {
    console.log('\n📋 Vessel Details:');
    console.log('==================');
    
    vessels.forEach((vessel, index) => {
      console.log(`\n${index + 1}. ${vessel.vesselName || 'Unknown Vessel'}`);
      console.log(`   ID: ${vessel.id}`);
      console.log(`   IMO Number: ${vessel.imoNumber || 'N/A'}`);
      console.log(`   Company Owner: ${vessel.companyOwner || 'N/A'}`);
      console.log(`   Master: ${vessel.master || 'N/A'}`);
      console.log(`   Chief Engineer: ${vessel.chiefEngineer || 'N/A'}`);
      console.log(`   Vessel Type: ${vessel.vesselType || 'N/A'}`);
      console.log(`   Submission Status: ${vessel.submissionStatus || 'N/A'}`);
      console.log(`   Account Status: ${vessel.accountStatus || 'N/A'}`);
      console.log(`   Is Pre-Registered: ${vessel.isPreRegistered || false}`);
      console.log(`   Created: ${vessel.createdAt ? vessel.createdAt.toDate().toLocaleString() : 'N/A'}`);
      console.log(`   Last Updated: ${vessel.lastUpdated ? vessel.lastUpdated.toDate().toLocaleString() : 'N/A'}`);
    });
  }
}

// Export for use in other files
export default VesselDeletionScript;

// Example usage (uncomment to run):
/*
const deletionScript = new VesselDeletionScript();

// Example 1: Delete all pending submissions
async function deletePendingSubmissions() {
  try {
    const result = await deletionScript.deleteVesselsBySubmissionStatus('pending');
    console.log(`✅ Deletion completed: ${result.deleted} vessels deleted`);
  } catch (error) {
    console.error('❌ Deletion failed:', error);
  }
}

// Example 2: Show all vessels
async function showAllVessels() {
  try {
    const vessels = await deletionScript.getAllVessels();
    deletionScript.showVesselDetails(vessels);
  } catch (error) {
    console.error('❌ Failed to fetch vessels:', error);
  }
}

// Example 3: Delete specific vessels by ID
async function deleteSpecificVessels() {
  const vesselIds = ['vessel_id_1', 'vessel_id_2']; // Replace with actual IDs
  try {
    const result = await deletionScript.deleteVesselsByIds(vesselIds);
    console.log(`✅ Deletion completed: ${result.deleted} vessels deleted`);
  } catch (error) {
    console.error('❌ Deletion failed:', error);
  }
}

// Run examples (uncomment as needed):
// deletePendingSubmissions();
// showAllVessels();
// deleteSpecificVessels();
*/
