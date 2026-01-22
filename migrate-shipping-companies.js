/**
 * Migration Script: Migrate Predefined Shipping Companies to Firestore
 * 
 * This script will:
 * 1. Read all 88 predefined shipping companies from the code
 * 2. Check which ones already exist in Firestore (by code)
 * 3. Add only the missing ones to avoid duplicates
 * 
 * Usage:
 *   node migrate-shipping-companies.js
 */

const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs, addDoc } = require('firebase/firestore');

const firebaseConfig = {
  apiKey: "AIzaSyAbVNA09E5yHKOpdwUTax_0yv1SfJxvEO4",
  authDomain: "guardianwaves-68df1.firebaseapp.com",
  projectId: "guardianwaves-68df1",
  storageBucket: "guardianwaves-68df1.appspot.com",
  messagingSenderId: "268881505490",
  appId: "1:268881505490:web:67983a7869fae4c2af110b",
  measurementId: "G-H2W1ZSWCK2"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Predefined shipping companies list
const predefinedCompanies = [
  { name: '3F LIGHT CARGO TRANSPORT CORP', code: '3FLIGHTCARGO' },
  { name: 'AGRO BULK MARINE CORPORATION', code: 'AGROBULK' },
  { name: 'ALESON SHIPPING LINES', code: 'ALESON' },
  { name: 'AL-HILAL INTERNATIONAL SHIPPING CORPORATION', code: 'AL-HILAL' },
  { name: 'ALJON CARGO SHIPPING INC', code: 'ALJON' },
  { name: 'ALL ISLAND BARGE CORP', code: 'ALLISLAND' },
  { name: 'AMPARO SHIPPING CORPORATION', code: 'AMPARO' },
  { name: 'APO CEMENT CORP', code: 'APO' },
  { name: 'ARCHIPELAGO CHARTER CARRIERS INC', code: 'ARCHIPELAGO' },
  { name: 'ASIAN SHIPPING CORP', code: 'ASIAN' },
  { name: 'ASIANA SEALINES INC', code: 'ASIANA' },
  { name: 'AVEGA BROS INTEGRATED SHIPPING CORP', code: 'AVEGA' },
  { name: 'BACOLOD TWINSTAR SHIPPING CORP', code: 'TWINSTAR' },
  { name: 'BNR CONSTRUCTION AND DEVELOPMENT CORPORATION', code: 'BNR' },
  { name: 'CANDANO SHIPPING LINES INC', code: 'CANDANO' },
  { name: 'CELESTIAL COCOPALM CARRIER CORPORATION', code: 'CELESTIAL' },
  { name: 'CMK STAR SHIPPING CORPORATION', code: 'CMKSTAR' },
  { name: 'CONCRETE SOLUTIONS INC', code: 'CONCRETE' },
  { name: 'CSK SHIPPING LINES', code: 'CSK' },
  { name: 'COKALIONG SHIPPING LINES INC', code: 'COKALIONG' },
  { name: 'EASTERN ISLAND SHIPPING CORPORATION', code: 'EASTERNISLAND' },
  { name: 'EASTERNWIND LINE INC', code: 'EASTERNWIND' },
  { name: 'EFG SHIPPING INC', code: 'EFG' },
  { name: 'EVA SHIPPING CORPORATION', code: 'EVA' },
  { name: 'EVARISTO SHIPPING LINES', code: 'EVARISTO' },
  { name: 'EVERWIN PACIFIC SHIPPING CORP', code: 'EVERWIN' },
  { name: 'FASTGUYS LOGISTIC CORPORATION', code: 'FASTGUYS' },
  { name: 'FORTUNE SEA CARRIER INCORPORATED', code: 'FORTUNESEA' },
  { name: 'FORTUNE STAR SHIPPING', code: 'FORTUNESTAR' },
  { name: 'GCL SHIPPING LINES', code: 'GCL' },
  { name: 'GOLDEN ISLANDER MARITIME INC', code: 'GOLDENISLANDER' },
  { name: 'GOLDEN LINES INC', code: 'GOLDEN' },
  { name: 'GOLDEN STAR MANING & SHIP MANAGEMENT CORP', code: 'GOLDENSTARMANING' },
  { name: 'GOLDSTAR SHIPPING LINES INC', code: 'GOLDSTAR' },
  { name: 'GY SHIPPING', code: 'GY' },
  { name: 'HAMAKO VENTURES INC', code: 'HAMAKO' },
  { name: 'HOSANNA SHIPPING CORP', code: 'HOSANNA' },
  { name: 'INDUSTRY MOVERS CORPORATION', code: 'INDUSTRYMOVERS' },
  { name: 'INVESTWELL SHIPPING CORPORATION', code: 'INVESTWELL' },
  { name: 'ISAJ SEA TRANSPORT CORP', code: 'ISAJ' },
  { name: 'ISLAND SHIPPING CORPORATION', code: 'ISLANDSHIPPING' },
  { name: 'JEHAN SHIPPING CORP', code: 'JEHAN' },
  { name: 'JVP LINES INC', code: 'JVP' },
  { name: 'KEY WEST SHIPPING LINE CORP', code: 'KEYWEST' },
  { name: 'KHERI LINES INC', code: 'KHERI' },
  { name: 'KPK SHIPPING LINES', code: 'KPK' },
  { name: 'LANDING CRAFT TRANSPORT INC', code: 'LANDINGCRAFT' },
  { name: 'LD SHIPPING LINE', code: 'LD' },
  { name: 'LEECHAMPS SHIPPING CORPORATION', code: 'LEECHAMPS' },
  { name: 'LIRIO SHIPPING LINES INC', code: 'LIRIO' },
  { name: 'LILYGENE SEA TRANSPORT', code: 'LILYGENE' },
  { name: 'LIOK SHIPPING LINES CORP', code: 'LIOK' },
  { name: 'MAC18 SHIPPING CO INC', code: 'MAC18' },
  { name: 'MAGNOLIA SHIPPING CORP', code: 'MAGNOLIA' },
  { name: 'MANFEL CARGO SHIPPING CORP', code: 'MANFEL' },
  { name: 'MAYON DIAMOND VESSEL CORPORATION', code: 'MAYON' },
  { name: 'MATADA SHIPPING LINES', code: 'MATADA' },
  { name: 'MC PHIL MARU SHIPPING', code: 'MCPHILMARU' },
  { name: 'MEDALLION TRANSPORT INC', code: 'MEDALLION' },
  { name: 'MIROLA LOGISTICS CORP', code: 'MIROLA' },
  { name: 'N & L CARGO SHIPPING CORP', code: 'N&LCARGO' },
  { name: 'NAVIG8 SHIPPING CORPORATION', code: 'NAVIG8' },
  { name: 'OCEAN TRANSPORT GROUP OF COMPANIES INC', code: 'OCEANTRANSPORT' },
  { name: 'OROPHIL SHIPMANAGEMENT CORP', code: 'OROPHIL' },
  { name: 'PAROS MARITIME INC', code: 'PAROS' },
  { name: 'PHERWIN SHIPPING CORP', code: 'PHERWIN' },
  { name: 'PHIL COMMERCIAL TRAMP SHIPPING CORP', code: 'PHILCOM' },
  { name: 'PKS SHIPPING CO INC', code: 'PKS' },
  { name: 'PORAQUE VINCENT T', code: 'PORAQUE' },
  { name: 'PORMIDA PRIMO C/ CSL SHIPPING', code: 'PORMIDA' },
  { name: 'PREMIUM MEGASTRUCTURES, INC.', code: 'PREMIUM' },
  { name: 'PRIMARY TRIDENT SOLUTIONS INC', code: 'PRIMARY' },
  { name: 'RKK SHIPPING LINES CO', code: 'RKK' },
  { name: 'ROBLE SHIPPING INC', code: 'ROBLE' },
  { name: 'SAM SOWAH SHIPPING CORP', code: 'SAMSOWAH' },
  { name: 'SAN NICHOLAS LINES INC', code: 'SANNICHOLAS' },
  { name: 'SEAFORD SHIPPING LINES INC', code: 'SEAFORD' },
  { name: 'SEAMINE VENTURES CORP', code: 'SEAMINE' },
  { name: 'SUN LINES', code: 'SUNLINES' },
  { name: 'TAC SHIPPING CORP', code: 'TAC' },
  { name: 'TALISAY SHIPPING LINES INC', code: 'TALISAY' },
  { name: 'TEKTITE SHIPPING CORP', code: 'TEKTITE' },
  { name: 'THERESIAN STARS SHIPPING LINES INC', code: 'THERESIAN' },
  { name: 'UNIFIDE GLOBAL SHIPPING CORP', code: 'UNIFIDE' },
  { name: 'UNILINK SHIPPING CORP', code: 'UNILINK' },
  { name: 'VISAYAN INTER-ISLAND SHIPPING', code: 'VISAYANINTERISLAND' },
  { name: 'WHALE SHIPPING CORP', code: 'WHALE' },
  { name: 'WIN INDUSTRIAL NETWORK SHIPPING INC', code: 'WIN' }
];

async function migrateShippingCompanies() {
  console.log('🚀 Starting migration of shipping companies to Firestore...\n');
  
  try {
    // Get all existing companies from Firestore
    console.log('📋 Fetching existing companies from Firestore...');
    const companiesRef = collection(db, 'shippingCompanies');
    const snapshot = await getDocs(companiesRef);
    
    // Create a Set of existing company codes (case-insensitive)
    const existingCodes = new Set();
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      if (data.code) {
        existingCodes.add(data.code.toUpperCase());
      }
    });
    
    console.log(`✅ Found ${existingCodes.size} existing companies in Firestore\n`);
    
    // Filter out companies that already exist
    const companiesToAdd = predefinedCompanies.filter(company => {
      const codeUpper = company.code.toUpperCase();
      return !existingCodes.has(codeUpper);
    });
    
    console.log(`📊 Migration Summary:`);
    console.log(`   - Total predefined companies: ${predefinedCompanies.length}`);
    console.log(`   - Already in Firestore: ${existingCodes.size}`);
    console.log(`   - To be added: ${companiesToAdd.length}\n`);
    
    if (companiesToAdd.length === 0) {
      console.log('✅ All companies are already in Firestore. No migration needed!');
      return;
    }
    
    // Add missing companies
    console.log('➕ Adding companies to Firestore...\n');
    let addedCount = 0;
    let errorCount = 0;
    
    for (const company of companiesToAdd) {
      try {
        await addDoc(companiesRef, {
          name: company.name,
          code: company.code,
          status: 'active',
          createdAt: new Date(),
          createdBy: 'system-migration',
          isPredefined: true // Flag to identify migrated companies
        });
        
        addedCount++;
        console.log(`✅ Added: ${company.name} (${company.code})`);
      } catch (error) {
        errorCount++;
        console.error(`❌ Error adding ${company.name}:`, error.message);
      }
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('📊 Migration Complete!');
    console.log('='.repeat(50));
    console.log(`✅ Successfully added: ${addedCount} companies`);
    if (errorCount > 0) {
      console.log(`❌ Errors: ${errorCount} companies`);
    }
    console.log(`📦 Total companies in Firestore: ${existingCodes.size + addedCount}`);
    console.log('\n');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  }
}

// Run the migration
migrateShippingCompanies()
  .then(() => {
    console.log('✅ Migration script completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration script failed:', error);
    process.exit(1);
  });

