// OCR Test Component - For testing OCR functionality
// This component can be used to test the OCR service with sample documents

import React, { useState } from 'react';
import ocrService from '../services/ocrService';
import dataExtractionService from '../services/dataExtractionService';
import '../styles/upload-progress.css';

const OCRTestComponent = () => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setError('');
      setResults(null);
    }
  };

  const handleTestOCR = async () => {
    if (!selectedFile) {
      setError('Please select a file first');
      return;
    }

    setProcessing(true);
    setError('');
    setResults(null);

    try {
      console.log('Testing OCR with file:', selectedFile.name);
      
      // Test OCR processing
      const ocrResult = await ocrService.processDocument(selectedFile);
      console.log('OCR Result:', ocrResult);
      
      let extractedData = null;
      if (ocrResult.success && ocrResult.text) {
        // Test data extraction
        extractedData = await dataExtractionService.extractDocumentData(
          ocrResult.text, 
          'auto'
        );
        console.log('Extracted Data:', extractedData);
      }
      
      setResults({
        ocr: ocrResult,
        extracted: extractedData,
        file: {
          name: selectedFile.name,
          type: selectedFile.type,
          size: selectedFile.size
        }
      });
      
    } catch (err) {
      console.error('OCR Test Error:', err);
      setError(`Test failed: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const resetTest = () => {
    setSelectedFile(null);
    setResults(null);
    setError('');
    setProcessing(false);
  };

  return (
    <div className="ocr-test-component" style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <h2>🔍 OCR Test Component</h2>
      <p>Test the OCR and data extraction functionality with sample documents.</p>
      
      <div className="test-section">
        <h3>1. Select File</h3>
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.csv"
          onChange={handleFileSelect}
          disabled={processing}
        />
        {selectedFile && (
          <div className="file-info">
            <p><strong>File:</strong> {selectedFile.name}</p>
            <p><strong>Type:</strong> {selectedFile.type}</p>
            <p><strong>Size:</strong> {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
          </div>
        )}
      </div>

      <div className="test-section">
        <h3>2. Test OCR</h3>
        <button 
          onClick={handleTestOCR}
          disabled={!selectedFile || processing}
          className="btn-primary"
        >
          {processing ? 'Processing...' : 'Test OCR & Data Extraction'}
        </button>
        <button 
          onClick={resetTest}
          disabled={processing}
          className="btn-secondary"
          style={{ marginLeft: '10px' }}
        >
          Reset
        </button>
      </div>

      {error && (
        <div className="error-message" style={{ margin: '20px 0' }}>
          <i className="fas fa-exclamation-triangle"></i>
          {error}
        </div>
      )}

      {results && (
        <div className="test-results">
          <h3>3. Results</h3>
          
          {/* OCR Results */}
          <div className="result-section">
            <h4>🔍 OCR Results</h4>
            <div className="result-info">
              <p><strong>Status:</strong> {results.ocr.success ? '✅ Success' : '❌ Failed'}</p>
              <p><strong>Method:</strong> {results.ocr.method}</p>
              {results.ocr.error && <p><strong>Error:</strong> {results.ocr.error}</p>}
              {results.ocr.text && (
                <div>
                  <p><strong>Extracted Text Length:</strong> {results.ocr.text.length} characters</p>
                  <details>
                    <summary>View Extracted Text</summary>
                    <pre style={{ 
                      background: '#f8f9fa', 
                      padding: '10px', 
                      borderRadius: '4px',
                      maxHeight: '200px',
                      overflow: 'auto',
                      fontSize: '12px'
                    }}>
                      {results.ocr.text}
                    </pre>
                  </details>
                </div>
              )}
            </div>
          </div>

          {/* Data Extraction Results */}
          {results.extracted && (
            <div className="result-section">
              <h4>📊 Data Extraction Results</h4>
              <div className="result-info">
                <p><strong>Status:</strong> {results.extracted.success ? '✅ Success' : '❌ Failed'}</p>
                <p><strong>Document Type:</strong> {results.extracted.documentType}</p>
                
                {results.extracted.vesselData && Object.keys(results.extracted.vesselData).length > 0 && (
                  <div>
                    <h5>🚢 Vessel Data ({Object.keys(results.extracted.vesselData).length} fields)</h5>
                    <div className="data-grid">
                      {Object.entries(results.extracted.vesselData).map(([key, value]) => (
                        <div key={key} className="data-item">
                          <span className="data-label">{key}:</span>
                          <span className="data-value">{value || 'Not found'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {results.extracted.certificateData && Object.keys(results.extracted.certificateData).length > 0 && (
                  <div>
                    <h5>📜 Certificate Data ({Object.keys(results.extracted.certificateData).length} fields)</h5>
                    <div className="data-grid">
                      {Object.entries(results.extracted.certificateData).map(([key, value]) => (
                        <div key={key} className="data-item">
                          <span className="data-label">{key}:</span>
                          <span className="data-value">{value || 'Not found'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {results.extracted.crewData && results.extracted.crewData.length > 0 && (
                  <div>
                    <h5>👥 Crew Data ({results.extracted.crewData.length} members)</h5>
                    <div className="crew-list">
                      {results.extracted.crewData.slice(0, 5).map((member, index) => (
                        <div key={index} className="crew-member">
                          <span className="crew-name">{member.name || 'Unknown'}</span>
                          <span className="crew-position">{member.position || 'Unknown Position'}</span>
                        </div>
                      ))}
                      {results.extracted.crewData.length > 5 && (
                        <div className="crew-more">+{results.extracted.crewData.length - 5} more members</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OCRTestComponent;
