import React, { Component } from 'react';
import { clearFirebaseIndexedDB, showIndexedDBError } from '../../utils/databaseUtils';

class IndexedDBErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null,
      isClearing: false 
    };
  }

  static getDerivedStateFromError(error) {
    // Check if this is an IndexedDB corruption error
    if (IndexedDBErrorBoundary.isIndexedDBError(error)) {
      return { hasError: true, error };
    }
    return null;
  }

  componentDidCatch(error, errorInfo) {
    console.error('IndexedDB Error Boundary caught an error:', error, errorInfo);
    
    // Check if this is an IndexedDB corruption error
    if (IndexedDBErrorBoundary.isIndexedDBError(error)) {
      this.setState({ hasError: true, error });
    }
  }

  static isIndexedDBError(error) {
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
      'refusing to open indexeddb database',
      'indexeddb',
      'idb',
      'onupgradeneeded',
      'precondition',
      'failed-precondition'
    ];
    
    return corruptionKeywords.some(keyword => 
      errorString.includes(keyword) || 
      messageString.includes(keyword) || 
      codeString.includes(keyword)
    );
  }

  handleClearDatabase = async () => {
    this.setState({ isClearing: true });
    
    try {
      const result = await clearFirebaseIndexedDB();
      if (result.success) {
        // Reload the page after successful cleanup
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      } else {
        alert('Failed to clear database: ' + result.message);
        this.setState({ isClearing: false });
      }
    } catch (error) {
      console.error('Error clearing database:', error);
      alert('Error clearing database: ' + error.message);
      this.setState({ isClearing: false });
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#1a1a1a',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          zIndex: 9999,
          fontFamily: 'Inter, sans-serif'
        }}>
          <div style={{
            backgroundColor: '#2a2a2a',
            padding: '30px',
            borderRadius: '10px',
            maxWidth: '500px',
            textAlign: 'center',
            border: '1px solid #ff4444'
          }}>
            <h2 style={{ color: '#ff4444', marginBottom: '20px' }}>
              Database Error
            </h2>
            
            <div style={{ 
              backgroundColor: '#1a1a1a', 
              padding: '15px', 
              borderRadius: '5px',
              marginBottom: '20px',
              fontSize: '14px',
              lineHeight: '1.5',
              textAlign: 'left'
            }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Your browser's local database has become corrupted. This can happen when:
              </p>
              <ul style={{ margin: '0', paddingLeft: '20px' }}>
                <li>Browser data is cleared while the app is running</li>
                <li>Multiple tabs are open with the same app</li>
                <li>Browser storage is full</li>
              </ul>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                onClick={this.handleClearDatabase}
                disabled={this.state.isClearing}
                style={{
                  backgroundColor: '#007bff',
                  color: 'white',
                  border: 'none',
                  padding: '10px 20px',
                  borderRadius: '5px',
                  cursor: this.state.isClearing ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: '500'
                }}
              >
                {this.state.isClearing ? 'Clearing...' : 'Clear Database & Reload'}
              </button>
              
              <button
                onClick={this.handleReload}
                style={{
                  backgroundColor: '#6c757d',
                  color: 'white',
                  border: 'none',
                  padding: '10px 20px',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500'
                }}
              >
                Just Reload
              </button>
            </div>

            <p style={{ 
              fontSize: '12px', 
              color: '#888', 
              marginTop: '20px',
              marginBottom: '0'
            }}>
              If the problem persists:<br/>
              • Clear your browser's site data for localhost:3000<br/>
              • Or open browser console and run: fixIndexedDBError()<br/>
              • Close other tabs with this app open
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default IndexedDBErrorBoundary;
