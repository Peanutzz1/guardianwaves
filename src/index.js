import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import '@fortawesome/fontawesome-free/css/all.min.css';
import { clearFirebaseIndexedDB } from './utils/databaseUtils';

// Global error handler for IndexedDB errors
const handleGlobalIndexedDBError = (error) => {
  const errorString = error.toString().toLowerCase();
  const messageString = (error.message || '').toLowerCase();
  
  const isIndexedDBError = [
    'refusing to open indexeddb database',
    'indexeddb',
    'database disk image is malformed',
    'corruption',
    'corrupted',
    'versionerror',
    'quotaexceedederror',
    'invalidstateerror'
  ].some(keyword => 
    errorString.includes(keyword) || 
    messageString.includes(keyword)
  );

  if (isIndexedDBError) {
    console.error('Global IndexedDB error detected:', error);
    
    // Show user-friendly error message
    const shouldClear = window.confirm(
      'A database error has been detected. This can happen when browser storage is corrupted.\n\n' +
      'Would you like to automatically clear the corrupted data and reload the page?\n\n' +
      'Click OK to clear and reload, or Cancel to continue (may cause issues).'
    );
    
    if (shouldClear) {
      clearFirebaseIndexedDB()
        .then(() => {
          window.location.reload();
        })
        .catch((clearError) => {
          console.error('Failed to clear IndexedDB:', clearError);
          alert('Failed to automatically clear the database. Please manually clear your browser\'s site data and reload.');
        });
    }
  }
};

// Add global error listeners
window.addEventListener('error', (event) => {
  handleGlobalIndexedDBError(event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  handleGlobalIndexedDBError(event.reason);
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
