// Database utility functions for handling IndexedDB issues

/**
 * Clear all Firebase-related IndexedDB data
 * This can help resolve corruption issues
 */
export const clearFirebaseIndexedDB = async () => {
  try {
    console.log('Starting IndexedDB cleanup...');
    
    // Get all databases
    const databases = await indexedDB.databases();
    const firebaseDatabases = databases.filter(db => 
      db.name && (
        db.name.includes('firebase') || 
        db.name.includes('firestore') ||
        db.name.includes('guardianwaves')
      )
    );
    
    console.log(`Found ${firebaseDatabases.length} Firebase-related databases to clear`);
    
    // Delete each Firebase database
    const deletePromises = firebaseDatabases.map(db => {
      return new Promise((resolve, reject) => {
        const deleteReq = indexedDB.deleteDatabase(db.name);
        deleteReq.onsuccess = () => {
          console.log(`Deleted database: ${db.name}`);
          resolve();
        };
        deleteReq.onerror = () => {
          console.error(`Failed to delete database: ${db.name}`);
          reject(deleteReq.error);
        };
        deleteReq.onblocked = () => {
          console.warn(`Database ${db.name} is blocked, will retry...`);
          // Wait a bit and retry
          setTimeout(() => {
            const retryReq = indexedDB.deleteDatabase(db.name);
            retryReq.onsuccess = () => resolve();
            retryReq.onerror = () => reject(retryReq.error);
          }, 1000);
        };
      });
    });
    
    await Promise.all(deletePromises);
    console.log('IndexedDB cleanup completed successfully');
    return { success: true, message: 'IndexedDB data cleared successfully' };
    
  } catch (error) {
    console.error('Error during IndexedDB cleanup:', error);
    return { success: false, message: `Cleanup failed: ${error.message}` };
  }
};

/**
 * Check if IndexedDB is available and working
 */
export const checkIndexedDBAvailability = () => {
  if (!window.indexedDB) {
    return { available: false, message: 'IndexedDB is not supported in this browser' };
  }
  
  try {
    // Try to open a test database
    const testDb = indexedDB.open('test-db', 1);
    testDb.onsuccess = () => {
      indexedDB.deleteDatabase('test-db');
    };
    return { available: true, message: 'IndexedDB is available' };
  } catch (error) {
    return { available: false, message: `IndexedDB error: ${error.message}` };
  }
};

/**
 * Force reload the page to reinitialize everything
 */
export const forceReload = () => {
  console.log('Force reloading page to reinitialize IndexedDB...');
  window.location.reload();
};

/**
 * Show user-friendly error message for IndexedDB corruption
 */
export const showIndexedDBError = (error) => {
  const errorMessage = `
    Database Error Detected
    
    Your browser's local database has become corrupted. This can happen when:
    - Browser data is cleared while the app is running
    - Multiple tabs are open with the same app
    - Browser storage is full
    
    To fix this:
    1. Close all tabs with this app
    2. Clear your browser's site data for localhost:3001
    3. Reload the page
    
    Or click the "Clear Database" button below to automatically fix this issue.
  `;
  
  return errorMessage;
};
