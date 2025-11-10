/**
 * Test Script to Analyze and Delete Pending Vessels
 * 
 * This script will help you understand what vessels are considered "pending"
 * and safely delete them.
 * 
 * Usage: node test-pending-deletion.js
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, deleteDoc } from 'firebase/firestore';
import readline from 'readline';

// You'll need to replace this with your actual Firebase config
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

class PendingVesselAnalyzer {
  constructor() {
    this.vesselsRef = collection(db, 'vessels');
  }

  log(message) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${message}`);
  }

  async analyzePendingVessels() {
    try {
      this.log('🔍 Analyzing all vessels in the database...');
      
      const snapshot = await getDocs(this.vesselsRef);
      const allVessels = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      this.log(`📊 Total vessels found: ${allVessels.length}`);

      // Categorize vessels by their submission status
      const categories = {
        explicitPending: [],
        nullStatus: [],
        undefinedStatus: [],
        missingStatus: [],
        approved: [],
        declined: [],
        other: []
      };

      allVessels.forEach(vessel => {
        const status = vessel.submissionStatus;
        
        if (status === 'pending') {
          categories.explicitPending.push(vessel);
        } else if (status === null) {
          categories.nullStatus.push(vessel);
        } else if (status === undefined) {
          categories.undefinedStatus.push(vessel);
        } else if (!vessel.hasOwnProperty('submissionStatus')) {
          categories.missingStatus.push(vessel);
        } else if (status === 'approved') {
          categories.approved.push(vessel);
        } else if (status === 'declined') {
          categories.declined.push(vessel);
        } else {
          categories.other.push(vessel);
        }
      });

      // Display analysis
      this.log('\n📋 Vessel Status Analysis:');
      this.log('========================');
      this.log(`✅ Explicit 'pending' status: ${categories.explicitPending.length}`);
      this.log(`❓ Null status: ${categories.nullStatus.length}`);
      this.log(`❓ Undefined status: ${categories.undefinedStatus.length}`);
      this.log(`❓ Missing status field: ${categories.missingStatus.length}`);
      this.log(`✅ Approved: ${categories.approved.length}`);
      this.log(`❌ Declined: ${categories.declined.length}`);
      this.log(`❓ Other status: ${categories.other.length}`);
      
      const totalPending = categories.explicitPending.length + 
                          categories.nullStatus.length + 
                          categories.undefinedStatus.length + 
                          categories.missingStatus.length;
      
      this.log(`\n🎯 Total "Pending" (dashboard count): ${totalPending}`);

      // Show sample vessels from each category
      this.log('\n📝 Sample vessels from each category:');
      
      if (categories.explicitPending.length > 0) {
        this.log('\n🔴 Explicit Pending:');
        categories.explicitPending.slice(0, 3).forEach((vessel, index) => {
          this.log(`   ${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id})`);
        });
        if (categories.explicitPending.length > 3) {
          this.log(`   ... and ${categories.explicitPending.length - 3} more`);
        }
      }

      if (categories.nullStatus.length > 0) {
        this.log('\n🟡 Null Status:');
        categories.nullStatus.slice(0, 3).forEach((vessel, index) => {
          this.log(`   ${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id})`);
        });
        if (categories.nullStatus.length > 3) {
          this.log(`   ... and ${categories.nullStatus.length - 3} more`);
        }
      }

      if (categories.undefinedStatus.length > 0) {
        this.log('\n🟠 Undefined Status:');
        categories.undefinedStatus.slice(0, 3).forEach((vessel, index) => {
          this.log(`   ${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id})`);
        });
        if (categories.undefinedStatus.length > 3) {
          this.log(`   ... and ${categories.undefinedStatus.length - 3} more`);
        }
      }

      if (categories.missingStatus.length > 0) {
        this.log('\n🟢 Missing Status Field:');
        categories.missingStatus.slice(0, 3).forEach((vessel, index) => {
          this.log(`   ${index + 1}. ${vessel.vesselName || 'Unknown'} (${vessel.id})`);
        });
        if (categories.missingStatus.length > 3) {
          this.log(`   ... and ${categories.missingStatus.length - 3} more`);
        }
      }

      return {
        total: allVessels.length,
        categories,
        totalPending
      };
    } catch (error) {
      this.log(`❌ Error analyzing vessels: ${error.message}`);
      throw error;
    }
  }

  async deletePendingVessels(analysis) {
    const pendingVessels = [
      ...analysis.categories.explicitPending,
      ...analysis.categories.nullStatus,
      ...analysis.categories.undefinedStatus,
      ...analysis.categories.missingStatus
    ];

    if (pendingVessels.length === 0) {
      this.log('ℹ️ No pending vessels found to delete');
      return;
    }

    this.log(`\n🗑️ Ready to delete ${pendingVessels.length} pending vessels`);
    
    // Show detailed breakdown
    this.log('\n📋 Deletion Plan:');
    this.log(`   - Explicit pending: ${analysis.categories.explicitPending.length}`);
    this.log(`   - Null status: ${analysis.categories.nullStatus.length}`);
    this.log(`   - Undefined status: ${analysis.categories.undefinedStatus.length}`);
    this.log(`   - Missing status: ${analysis.categories.missingStatus.length}`);

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const confirmed = await new Promise((resolve) => {
      rl.question(`\n⚠️ Are you sure you want to delete ALL ${pendingVessels.length} pending vessels? (yes/no): `, (answer) => {
        rl.close();
        resolve(answer.toLowerCase() === 'yes');
      });
    });

    if (!confirmed) {
      this.log('❌ Deletion cancelled by user');
      return;
    }

    // Double confirmation
    const rl2 = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const doubleConfirmed = await new Promise((resolve) => {
      rl2.question(`\n🚨 FINAL CONFIRMATION: Delete ${pendingVessels.length} vessels? (DELETE): `, (answer) => {
        rl2.close();
        resolve(answer === 'DELETE');
      });
    });

    if (!doubleConfirmed) {
      this.log('❌ Deletion cancelled by user');
      return;
    }

    // Perform deletion
    this.log('\n🚀 Starting deletion...');
    
    const deletePromises = pendingVessels.map(vessel => 
      deleteDoc(doc(db, 'vessels', vessel.id))
    );

    try {
      await Promise.all(deletePromises);
      this.log(`✅ Successfully deleted ${pendingVessels.length} pending vessels!`);
      
      // Verify deletion
      this.log('\n🔍 Verifying deletion...');
      const newAnalysis = await this.analyzePendingVessels();
      this.log(`📊 Remaining pending vessels: ${newAnalysis.totalPending}`);
      
    } catch (error) {
      this.log(`❌ Error during deletion: ${error.message}`);
      throw error;
    }
  }

  async run() {
    this.log('🚢 Guardian Waves - Pending Vessel Analysis Tool');
    this.log('===============================================');
    
    try {
      const analysis = await this.analyzePendingVessels();
      
      if (analysis.totalPending > 0) {
        await this.deletePendingVessels(analysis);
      } else {
        this.log('✅ No pending vessels found. Database is clean!');
      }
      
    } catch (error) {
      this.log(`❌ Error: ${error.message}`);
      process.exit(1);
    }
  }
}

// Run the analyzer
const analyzer = new PendingVesselAnalyzer();
analyzer.run();
