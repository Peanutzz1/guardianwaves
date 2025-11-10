// IndexedDB Fix Utility
// This file provides utilities to diagnose and fix IndexedDB issues

/**
 * Diagnostic function to check IndexedDB health
 */
export const diagnoseIndexedDB = async () => {
  const results = {
    available: false,
    databases: [],
    errors: [],
    recommendations: []
  };

  try {
    // Check if IndexedDB is available
    if (!window.indexedDB) {
      results.errors.push('IndexedDB is not supported in this browser');
      results.recommendations.push('Use a modern browser that supports IndexedDB');
      return results;
    }
    
    results.available = true;

    // List all databases
    try {
      const databases = await indexedDB.databases();
      results.databases = databases.map(db => ({
        name: db.name,
        version: db.version,
        isFirebase: db.name && (
          db.name.includes('firebase') || 
          db.name.includes('firestore') ||
          db.name.includes('guardianwaves')
        )
      }));
    } catch (error) {
      results.errors.push(`Failed to list databases: ${error.message}`);
    }

    // Check storage quota
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        const usedMB = Math.round(estimate.usage / 1024 / 1024);
        const quotaMB = Math.round(estimate.quota / 1024 / 1024);
        const usagePercent = Math.round((estimate.usage / estimate.quota) * 100);
        
        results.storage = {
          used: usedMB,
          quota: quotaMB,
          percentage: usagePercent
        };

        if (usagePercent > 80) {
          results.errors.push(`Storage usage is high: ${usagePercent}%`);
          results.recommendations.push('Clear browser data to free up space');
        }
      }
    } catch (error) {
      results.errors.push(`Failed to check storage quota: ${error.message}`);
    }

    // Test basic IndexedDB operations
    try {
      await testIndexedDBOperations();
    } catch (error) {
      results.errors.push(`IndexedDB operations test failed: ${error.message}`);
      results.recommendations.push('Clear IndexedDB data and reload the page');
    }

  } catch (error) {
    results.errors.push(`General IndexedDB error: ${error.message}`);
  }

  // Generate recommendations based on findings
  if (results.errors.length > 0) {
    results.recommendations.push('Run fixIndexedDBError() in console to attempt automatic fix');
    results.recommendations.push('Clear browser site data for this domain');
    results.recommendations.push('Close other tabs with this application');
  }

  return results;
};

/**
 * Test basic IndexedDB operations
 */
const testIndexedDBOperations = () => {
  return new Promise((resolve, reject) => {
    const testDbName = 'guardianwaves-test-db';
    const deleteReq = indexedDB.deleteDatabase(testDbName);
    
    deleteReq.onsuccess = () => {
      const openReq = indexedDB.open(testDbName, 1);
      
      openReq.onupgradeneeded = (event) => {
        const db = event.target.result;
        const store = db.createObjectStore('test', { keyPath: 'id' });
      };
      
      openReq.onsuccess = (event) => {
        const db = event.target.result;
        const transaction = db.transaction(['test'], 'readwrite');
        const store = transaction.objectStore('test');
        
        store.add({ id: 1, data: 'test' });
        
        transaction.oncomplete = () => {
          db.close();
          indexedDB.deleteDatabase(testDbName);
          resolve();
        };
        
        transaction.onerror = () => {
          db.close();
          reject(new Error('Transaction failed'));
        };
      };
      
      openReq.onerror = () => {
        reject(new Error('Failed to open test database'));
      };
    };
    
    deleteReq.onerror = () => {
      reject(new Error('Failed to delete test database'));
    };
  });
};

/**
 * Generate a user-friendly report
 */
export const generateIndexedDBReport = async () => {
  console.log('🔍 Running IndexedDB Diagnostic...');
  
  const diagnosis = await diagnoseIndexedDB();
  
  console.log('\n📊 IndexedDB Diagnostic Report');
  console.log('================================');
  
  console.log(`\n✅ IndexedDB Available: ${diagnosis.available ? 'Yes' : 'No'}`);
  
  if (diagnosis.databases.length > 0) {
    console.log('\n📚 Databases Found:');
    diagnosis.databases.forEach(db => {
      console.log(`  • ${db.name} (v${db.version}) ${db.isFirebase ? '[Firebase]' : ''}`);
    });
  }
  
  if (diagnosis.storage) {
    console.log(`\n💾 Storage Usage: ${diagnosis.storage.used}MB / ${diagnosis.storage.quota}MB (${diagnosis.storage.percentage}%)`);
  }
  
  if (diagnosis.errors.length > 0) {
    console.log('\n❌ Errors Found:');
    diagnosis.errors.forEach(error => {
      console.log(`  • ${error}`);
    });
  }
  
  if (diagnosis.recommendations.length > 0) {
    console.log('\n💡 Recommendations:');
    diagnosis.recommendations.forEach(rec => {
      console.log(`  • ${rec}`);
    });
  }
  
  if (diagnosis.errors.length === 0) {
    console.log('\n✅ No issues detected!');
  }
  
  return diagnosis;
};

// Make diagnostic function available globally
if (typeof window !== 'undefined') {
  window.diagnoseIndexedDB = generateIndexedDBReport;
}
