import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { 
  getAuth, 
  GoogleAuthProvider, 
  sendEmailVerification,
  applyActionCode
} from "firebase/auth";
import { browserLocalPersistence, setPersistence } from "firebase/auth";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
// Temporarily removed Firebase Storage
import { generateIndexedDBReport } from './utils/indexedDBFix';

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
const analytics = getAnalytics(app);
const auth = getAuth(app);

// Database version management (moved before Firestore initialization)
const DB_VERSION_KEY = 'guardianwaves_db_version';
const CURRENT_DB_VERSION = '1.0.0';

const checkDatabaseVersion = () => {
  const storedVersion = localStorage.getItem(DB_VERSION_KEY);
  if (!storedVersion || storedVersion !== CURRENT_DB_VERSION) {
    console.log(`Database version mismatch. Stored: ${storedVersion}, Current: ${CURRENT_DB_VERSION}`);
    return false;
  }
  return true;
};

const updateDatabaseVersion = () => {
  localStorage.setItem(DB_VERSION_KEY, CURRENT_DB_VERSION);
  console.log(`Database version updated to ${CURRENT_DB_VERSION}`);
};

// Initialize Firestore with persistent local cache (replaces enableIndexedDbPersistence)
let db;
try {
  // Check database version first (synchronously)
  if (!checkDatabaseVersion()) {
    console.log('Database version mismatch detected, will clear IndexedDB on next initialization');
    // Clear version so we know to clear on next init
    localStorage.removeItem(DB_VERSION_KEY);
  }
  
  // Initialize Firestore with persistent cache (new API)
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
  console.log('Firebase persistence enabled successfully');
  updateDatabaseVersion();
} catch (err) {
  console.error('Failed to initialize Firestore with persistence:', err);
  
  // If it's a version mismatch or corruption issue, try clearing and retrying
  if (err.code === 'failed-precondition' || err.message?.includes('version') || err.message?.includes('corrupt')) {
    console.log('Attempting to clear IndexedDB and retry...');
    // Clear IndexedDB asynchronously
    (async () => {
      try {
        if (indexedDB.databases) {
          const databases = await indexedDB.databases();
          const firebaseDatabases = databases.filter(db => 
            db.name && (
              db.name.includes('firebase') || 
              db.name.includes('firestore') ||
              db.name.includes('guardianwaves') ||
              db.name.startsWith('firebase-') ||
              db.name.includes('_default')
            )
          );
          await Promise.allSettled(
            firebaseDatabases.map(db => {
              return new Promise((resolve) => {
                const deleteReq = indexedDB.deleteDatabase(db.name);
                deleteReq.onsuccess = () => resolve();
                deleteReq.onerror = () => resolve();
                deleteReq.onblocked = () => setTimeout(() => resolve(), 1000);
              });
            })
          );
        }
        updateDatabaseVersion();
        // Reload to retry initialization
        window.location.reload();
      } catch (clearError) {
        console.error('Error clearing IndexedDB:', clearError);
      }
    })();
  }
  
  // Fallback to regular Firestore initialization without persistence
  db = getFirestore(app);
  console.warn('Firestore initialized without persistence due to error');
}

// Temporarily disabled Firebase Storage
const storage = null;

// Global error handler for IndexedDB errors
window.addEventListener('error', async (event) => {
  if (isIndexedDBCorruptionError(event.error)) {
    console.error('Global IndexedDB error detected:', event.error);
    
    // Prevent default error handling
    event.preventDefault();
    
    // Show user-friendly dialog
    const shouldClear = await showDatabaseErrorDialog();
    
    if (shouldClear) {
      await clearIndexedDBData();
      updateDatabaseVersion();
      window.location.reload();
    }
  }
});

// Handle unhandled promise rejections for IndexedDB
window.addEventListener('unhandledrejection', async (event) => {
  if (isIndexedDBCorruptionError(event.reason)) {
    console.error('Global IndexedDB promise rejection:', event.reason);
    
    // Prevent default error handling
    event.preventDefault();
    
    // Show user-friendly dialog
    const shouldClear = await showDatabaseErrorDialog();
    
    if (shouldClear) {
      await clearIndexedDBData();
      updateDatabaseVersion();
      window.location.reload();
    }
  }
});

// Database version management functions are defined above (lines 33-45)

// Enhanced error recovery function
const showDatabaseErrorDialog = () => {
  return new Promise((resolve) => {
    // Create modal dialog
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    const dialog = document.createElement('div');
    dialog.style.cssText = `
      background: white;
      padding: 30px;
      border-radius: 12px;
      max-width: 500px;
      margin: 20px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      text-align: center;
    `;

    dialog.innerHTML = `
      <div style="color: #dc3545; font-size: 48px; margin-bottom: 16px;">⚠️</div>
      <h2 style="color: #212529; margin-bottom: 16px; font-size: 24px;">Database Error Detected</h2>
      <p style="color: #6c757d; margin-bottom: 24px; line-height: 1.5;">
        A database error has been detected. This can happen when browser storage is corrupted.
      </p>
      <p style="color: #495057; margin-bottom: 24px; font-weight: 500;">
        Would you like to automatically clear the corrupted data and reload the page?
      </p>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button id="clearBtn" style="
          background: #007bff;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 16px;
          font-weight: 500;
        ">Clear & Reload</button>
        <button id="cancelBtn" style="
          background: #6c757d;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 16px;
          font-weight: 500;
        ">Cancel</button>
      </div>
    `;

    modal.appendChild(dialog);
    document.body.appendChild(modal);

    // Add event listeners
    const clearBtn = dialog.querySelector('#clearBtn');
    const cancelBtn = dialog.querySelector('#cancelBtn');

    clearBtn.addEventListener('click', () => {
      clearBtn.textContent = 'Clearing...';
      clearBtn.disabled = true;
      document.body.removeChild(modal);
      resolve(true);
    });

    cancelBtn.addEventListener('click', () => {
      document.body.removeChild(modal);
      resolve(false);
    });

    // Close on escape key
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        document.removeEventListener('keydown', handleEscape);
        document.body.removeChild(modal);
        resolve(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
  });
};

// Note: Persistence is now enabled via initializeFirestore() above (replaces enableIndexedDbPersistence)

// Function to detect IndexedDB corruption errors
const isIndexedDBCorruptionError = (error) => {
  if (!error) return false;
  
  const errorString = error.toString().toLowerCase();
  const messageString = (error.message || '').toLowerCase();
  const codeString = (error.code || '').toLowerCase();
  
  // Common IndexedDB corruption indicators
  const corruptionKeywords = [
    'corruption',
    'corrupted',
    'database disk image is malformed',
    'database is locked',
    'database is corrupted',
    'versionerror',
    'quotaexceedederror',
    'invalidstateerror',
    'unknownerror',
    'internalerror',
    'database connection is closing',
    'database disk image is malformed',
    'refusing to open indexeddb database'
  ];
  
  return corruptionKeywords.some(keyword => 
    errorString.includes(keyword) || 
    messageString.includes(keyword) || 
    codeString.includes(keyword)
  );
};

// Function to clear IndexedDB data
const clearIndexedDBData = async () => {
  try {
    console.log('Starting IndexedDB cleanup...');
    
    // Get all databases
    const databases = await indexedDB.databases();
    const firebaseDatabases = databases.filter(db => 
      db.name && (
        db.name.includes('firebase') || 
        db.name.includes('firestore') ||
        db.name.includes('guardianwaves') ||
        db.name.startsWith('firebase-') ||
        db.name.includes('_default')
      )
    );
    
    console.log(`Found ${firebaseDatabases.length} Firebase-related databases to clear:`, 
                firebaseDatabases.map(db => db.name));
    
    // Delete each Firebase database with proper error handling
    const deletePromises = firebaseDatabases.map(db => {
      return new Promise((resolve) => {
        try {
          const deleteReq = indexedDB.deleteDatabase(db.name);
          
          deleteReq.onsuccess = () => {
            console.log(`Successfully deleted database: ${db.name}`);
            resolve();
          };
          
          deleteReq.onerror = (event) => {
            console.error(`Failed to delete database ${db.name}:`, event.target.error);
            resolve(); // Still resolve to not block other deletions
          };
          
          deleteReq.onblocked = () => {
            console.warn(`Database ${db.name} is blocked, attempting force close...`);
            // Force close any open connections and retry
            setTimeout(() => {
              try {
                const retryReq = indexedDB.deleteDatabase(db.name);
                retryReq.onsuccess = () => {
                  console.log(`Successfully deleted blocked database: ${db.name}`);
                  resolve();
                };
                retryReq.onerror = () => {
                  console.error(`Failed to delete blocked database: ${db.name}`);
                  resolve();
                };
              } catch (retryError) {
                console.error(`Error retrying deletion of ${db.name}:`, retryError);
                resolve();
              }
            }, 1000);
          };
        } catch (error) {
          console.error(`Error setting up deletion for ${db.name}:`, error);
          resolve();
        }
      });
    });
    
    await Promise.allSettled(deletePromises);
    
    // Also clear localStorage and sessionStorage for good measure
    try {
      localStorage.clear();
      sessionStorage.clear();
      console.log('Cleared localStorage and sessionStorage');
    } catch (storageError) {
      console.warn('Could not clear storage:', storageError);
    }
    
    console.log('IndexedDB cleanup completed successfully');
  } catch (error) {
    console.error('Error clearing IndexedDB data:', error);
    // If all else fails, show user a message to manually clear browser data
    throw new Error(`Could not automatically clear corrupted data. Please manually clear your browser's site data for this domain and reload the page. Error: ${error.message}`);
  }
};

// Persistence is now enabled via initializeFirestore() above (replaces enablePersistence call)

// Configure Google Provider
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.email');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');

// Set persistence properly
setPersistence(auth, browserLocalPersistence)
  .then(() => {
    console.log('Firebase persistence set to local');
  })
  .catch((error) => {
    console.error('Error setting persistence:', error);
  });

// Make diagnostic and fix functions available globally for manual use
window.clearGuardianWavesDB = clearIndexedDBData;
window.diagnoseIndexedDB = generateIndexedDBReport;
window.fixIndexedDBError = async () => {
  try {
    console.log('🔧 Starting manual IndexedDB recovery...');
    console.log('📊 Running diagnostics first...');
    await generateIndexedDBReport();
    
    console.log('\n🧹 Clearing corrupted IndexedDB data...');
    await clearIndexedDBData();
    
    console.log('🔄 Updating database version...');
    updateDatabaseVersion();
    
    console.log('✅ IndexedDB recovery completed successfully!');
    console.log('🔄 Reloading page in 3 seconds...');
    
    setTimeout(() => {
      window.location.reload();
    }, 3000);
    
    return { success: true, message: 'Recovery completed successfully' };
  } catch (error) {
    console.error('❌ Manual IndexedDB recovery failed:', error);
    alert('Failed to clear database. Please manually clear your browser\'s site data for localhost:3000');
    return { success: false, message: error.message };
  }
};

// Export the clear function for manual use
export { app, auth, db, storage, googleProvider, sendEmailVerification, applyActionCode, clearIndexedDBData, isIndexedDBCorruptionError }; 