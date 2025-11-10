#!/usr/bin/env node

/**
 * Command Line Vessel Deletion Script
 * 
 * Usage:
 * node delete-vessels.js --help
 * node delete-vessels.js --list
 * node delete-vessels.js --delete-pending
 * node delete-vessels.js --delete-all
 * node delete-vessels.js --delete-by-status approved
 * node delete-vessels.js --delete-by-ids id1,id2,id3
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, deleteDoc, query, where } from 'firebase/firestore';
import readline from 'readline';

// Firebase configuration - you'll need to replace this with your actual config
const firebaseConfig = {
  // Add your Firebase config here from your firebase.js file
  apiKey: "your-api-key",
  authDomain: "your-auth-domain",
  projectId: "your-project-id",
  storageBucket: "your-storage-bucket",
  messagingSenderId: "your-messaging-sender-id",
  appId: "your-app-id"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

class CommandLineVesselDeleter {
  constructor() {
    this.vesselsRef = collection(db, 'vessels');
  }

  log(message) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${message}`);
  }

  async getAllVessels() {
    try {
      this.log('🔍 Fetching all vessels...');
      const snapshot = await getDocs(this.vesselsRef);
      const vessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      this.log(`📊 Found ${vessels.length} total vessels`);
      return vessels;
    } catch (error) {
      this.log(`❌ Error fetching vessels: ${error.message}`);
      throw error;
    }
  }

  async getVesselsByStatus(status) {
    try {
      this.log(`🔍 Fetching vessels with status: ${status}`);
      const statusQuery = query(this.vesselsRef, where('submissionStatus', '==', status));
      const snapshot = await getDocs(statusQuery);
      const vessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      this.log(`📊 Found ${vessels.length} vessels with status: ${status}`);
      return vessels;
    } catch (error) {
      this.log(`❌ Error fetching vessels with status ${status}: ${error.message}`);
      throw error;
    }
  }

  async deleteVesselsByIds(vesselIds) {
    if (!vesselIds || vesselIds.length === 0) {
      this.log('⚠️ No vessel IDs provided');
      return { success: true, deleted: 0 };
    }

    this.log(`🗑️ Deleting ${vesselIds.length} vessels...`);
    
    const deletePromises = vesselIds.map(id => 
      deleteDoc(doc(db, 'vessels', id))
    );

    try {
      await Promise.all(deletePromises);
      this.log(`✅ Successfully deleted ${vesselIds.length} vessels`);
      return { success: true, deleted: vesselIds.length };
    } catch (error) {
      this.log(`❌ Error deleting vessels: ${error.message}`);
      throw error;
    }
  }

  displayVessels(vessels) {
    if (vessels.length === 0) {
      this.log('ℹ️ No vessels found');
      return;
    }

    this.log('\n📋 Vessel Details:');
    this.log('==================');
    
    vessels.forEach((vessel, index) => {
      this.log(`\n${index + 1}. ${vessel.vesselName || 'Unknown Vessel'}`);
      this.log(`   ID: ${vessel.id}`);
      this.log(`   IMO Number: ${vessel.imoNumber || 'N/A'}`);
      this.log(`   Company Owner: ${vessel.companyOwner || 'N/A'}`);
      this.log(`   Master: ${vessel.master || 'N/A'}`);
      this.log(`   Chief Engineer: ${vessel.chiefEngineer || 'N/A'}`);
      this.log(`   Vessel Type: ${vessel.vesselType || 'N/A'}`);
      this.log(`   Submission Status: ${vessel.submissionStatus || 'N/A'}`);
      this.log(`   Account Status: ${vessel.accountStatus || 'N/A'}`);
      this.log(`   Is Pre-Registered: ${vessel.isPreRegistered || false}`);
      this.log(`   Created: ${vessel.createdAt ? vessel.createdAt.toDate().toLocaleString() : 'N/A'}`);
      this.log(`   Last Updated: ${vessel.lastUpdated ? vessel.lastUpdated.toDate().toLocaleString() : 'N/A'}`);
    });
  }

  async confirmDeletion(message) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    return new Promise((resolve) => {
      rl.question(`${message}\nType 'yes' to confirm: `, (answer) => {
        rl.close();
        resolve(answer.toLowerCase() === 'yes');
      });
    });
  }

  async deleteAllVessels() {
    try {
      const vessels = await this.getAllVessels();
      
      if (vessels.length === 0) {
        this.log('ℹ️ No vessels found to delete');
        return;
      }

      this.displayVessels(vessels);

      const confirmed = await this.confirmDeletion(
        `\n⚠️ DANGER: Are you sure you want to delete ALL ${vessels.length} vessels?\nThis action cannot be undone!`
      );

      if (!confirmed) {
        this.log('❌ Deletion cancelled by user');
        return;
      }

      const vesselIds = vessels.map(vessel => vessel.id);
      return await this.deleteVesselsByIds(vesselIds);
    } catch (error) {
      this.log(`❌ Error deleting all vessels: ${error.message}`);
      throw error;
    }
  }

  async deleteVesselsByStatus(status) {
    try {
      const vessels = await this.getVesselsByStatus(status);
      
      if (vessels.length === 0) {
        this.log(`ℹ️ No vessels with status '${status}' found to delete`);
        return;
      }

      this.displayVessels(vessels);

      const confirmed = await this.confirmDeletion(
        `\nAre you sure you want to delete ${vessels.length} vessels with status '${status}'?\nThis action cannot be undone!`
      );

      if (!confirmed) {
        this.log('❌ Deletion cancelled by user');
        return;
      }

      const vesselIds = vessels.map(vessel => vessel.id);
      return await this.deleteVesselsByIds(vesselIds);
    } catch (error) {
      this.log(`❌ Error deleting vessels with status ${status}: ${error.message}`);
      throw error;
    }
  }

  async deleteVesselsByIds(ids) {
    try {
      const vessels = await this.getAllVessels();
      const validIds = ids.filter(id => vessels.some(v => v.id === id));
      
      if (validIds.length === 0) {
        this.log('⚠️ No valid vessel IDs found');
        return;
      }

      const vesselsToDelete = vessels.filter(v => validIds.includes(v.id));
      this.displayVessels(vesselsToDelete);

      const confirmed = await this.confirmDeletion(
        `\nAre you sure you want to delete ${validIds.length} specific vessels?\nThis action cannot be undone!`
      );

      if (!confirmed) {
        this.log('❌ Deletion cancelled by user');
        return;
      }

      return await this.deleteVesselsByIds(validIds);
    } catch (error) {
      this.log(`❌ Error deleting vessels by IDs: ${error.message}`);
      throw error;
    }
  }

  showHelp() {
    console.log(`
🚢 Guardian Waves - Vessel Deletion Tool

USAGE:
  node delete-vessels.js [OPTIONS]

OPTIONS:
  --help                    Show this help message
  --list                    List all vessels with details
  --stats                   Show vessel statistics
  --delete-pending          Delete all pending submissions
  --delete-declined         Delete all declined vessels
  --delete-approved         Delete all approved vessels
  --delete-all              Delete ALL vessels (DANGEROUS!)
  --delete-by-status STATUS Delete vessels by submission status
  --delete-by-ids ID1,ID2   Delete specific vessels by IDs

EXAMPLES:
  node delete-vessels.js --list
  node delete-vessels.js --delete-pending
  node delete-vessels.js --delete-by-status approved
  node delete-vessels.js --delete-by-ids abc123,def456

WARNING:
  All deletion operations are irreversible!
  Make sure you have a backup before proceeding.
`);
  }

  async showStats() {
    try {
      const vessels = await this.getAllVessels();
      const stats = {
        total: vessels.length,
        pending: vessels.filter(v => v.submissionStatus === 'pending').length,
        approved: vessels.filter(v => v.submissionStatus === 'approved').length,
        declined: vessels.filter(v => v.submissionStatus === 'declined').length,
        preRegistered: vessels.filter(v => v.isPreRegistered === true).length
      };

      this.log('\n📊 Vessel Statistics:');
      this.log(`   Total vessels: ${stats.total}`);
      this.log(`   Pending submissions: ${stats.pending}`);
      this.log(`   Approved vessels: ${stats.approved}`);
      this.log(`   Declined vessels: ${stats.declined}`);
      this.log(`   Pre-registered vessels: ${stats.preRegistered}`);
    } catch (error) {
      this.log(`❌ Error showing stats: ${error.message}`);
    }
  }
}

// Main execution
async function main() {
  const args = process.argv.slice(2);
  const deleter = new CommandLineVesselDeleter();

  if (args.length === 0 || args.includes('--help')) {
    deleter.showHelp();
    return;
  }

  try {
    if (args.includes('--list')) {
      const vessels = await deleter.getAllVessels();
      deleter.displayVessels(vessels);
    } else if (args.includes('--stats')) {
      await deleter.showStats();
    } else if (args.includes('--delete-pending')) {
      await deleter.deleteVesselsByStatus('pending');
    } else if (args.includes('--delete-declined')) {
      await deleter.deleteVesselsByStatus('declined');
    } else if (args.includes('--delete-approved')) {
      await deleter.deleteVesselsByStatus('approved');
    } else if (args.includes('--delete-all')) {
      await deleter.deleteAllVessels();
    } else if (args.includes('--delete-by-status')) {
      const statusIndex = args.indexOf('--delete-by-status');
      const status = args[statusIndex + 1];
      if (!status) {
        deleter.log('❌ Please specify a status after --delete-by-status');
        return;
      }
      await deleter.deleteVesselsByStatus(status);
    } else if (args.includes('--delete-by-ids')) {
      const idsIndex = args.indexOf('--delete-by-ids');
      const idsString = args[idsIndex + 1];
      if (!idsString) {
        deleter.log('❌ Please specify vessel IDs after --delete-by-ids (comma-separated)');
        return;
      }
      const ids = idsString.split(',').map(id => id.trim());
      await deleter.deleteVesselsByIds(ids);
    } else {
      deleter.log('❌ Unknown option. Use --help for usage information.');
    }
  } catch (error) {
    deleter.log(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

// Run the script
main();
