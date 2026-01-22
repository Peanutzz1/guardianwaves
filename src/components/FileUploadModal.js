import React, { useState, useRef } from 'react';
import '../style.css';
import '../styles/upload-progress.css';
import excelProcessingService from '../services/excelProcessingService';

const FileUploadModal = ({ isOpen, onClose, onFileUpload }) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [fileValidation, setFileValidation] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [extractedData, setExtractedData] = useState(null);
  const [processingResult, setProcessingResult] = useState(null);
  const [processingPreview, setProcessingPreview] = useState(null);
  const fileInputRef = useRef(null);

  const acceptedFileTypes = {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'application/vnd.ms-excel': '.xls'
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const validateFileStructure = (file) => {
    // Use Excel processing service for validation
    const validation = excelProcessingService.parser.getFileValidationInfo(file);
    
    if (!validation.isValid) {
      return {
        isValid: false,
        type: 'invalid',
        message: validation.message,
        expectedFields: validation.supportedTypes || [],
        suggestions: [
          'Please upload a valid Excel file (.xlsx, .xls)',
          'Ensure the file size is less than 10MB',
          'Check that the file is not corrupted'
        ]
      };
    }

    // For Excel files, we'll do basic validation
    const fileName = file.name.toLowerCase();
    
    if (fileName.includes('vessel') || fileName.includes('ship') || fileName.includes('maritime')) {
      return {
        isValid: true,
        type: 'vessel_data',
        message: '✅ File appears to contain maritime/vessel data',
        expectedFields: ['Vessel Name', 'Official Number', 'Company/Owner', 'Master', 'Chief Engineer']
      };
    } else {
      return {
        isValid: true,
        type: 'excel_data',
        message: '✅ Excel file detected - will attempt to parse maritime data',
        expectedFields: ['Will be determined during parsing']
      };
    }
  };

  const handleFile = (file) => {
    setError('');
    setFileValidation(null);
    setProcessingResult(null);
    setProcessingPreview(null);
    
    // Check file type
    if (!acceptedFileTypes[file.type]) {
      setError('Please upload a valid Excel file (.xls or .xlsx)');
      return;
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB');
      return;
    }

    // Validate file structure
    const validation = validateFileStructure(file);
    setFileValidation(validation);
    setSelectedFile(file);

    // If it's an Excel file, start processing immediately for preview
    if (file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
        file.type === 'application/vnd.ms-excel') {
      processExcelFile(file);
    }
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  // Process Excel file for preview
  const processExcelFile = async (file) => {
    try {
      console.log('🔄 Processing Excel file for preview...');
      setCurrentStep('Processing Excel file...');
      setUploadProgress(20);
      
      const result = await excelProcessingService.processExcelFile(file);
      setProcessingResult(result);
      
      if (result.success) {
        const preview = excelProcessingService.getProcessingPreview(result);
        setProcessingPreview(preview);
        setUploadProgress(100);
        setCurrentStep('Excel processing completed!');
        console.log('✅ Excel processing completed:', preview);
      } else {
        setError(`Excel processing failed: ${result.error}`);
        setUploadProgress(0);
        setCurrentStep('');
      }
    } catch (error) {
      console.error('❌ Excel processing error:', error);
      setError(`Excel processing failed: ${error.message}`);
      setUploadProgress(0);
      setCurrentStep('');
    }
  };

  // Storage management removed - simplified for new approach

  const handleUpload = async () => {
    console.log('🚀 FileUploadModal: handleUpload called');
    console.log('Selected file:', selectedFile);
    
    if (!selectedFile) {
      console.log('❌ No file selected');
      return;
    }

    // Check if file validation passed
    if (fileValidation && !fileValidation.isValid) {
      console.log('❌ File validation failed:', fileValidation);
      setError('Please ensure your file contains the expected maritime data structure before uploading.');
      return;
    }

    console.log('✅ File validation passed, starting upload...');
    setUploading(true);
    setError('');
    setUploadProgress(0);
    setCurrentStep('Preparing upload...');

    try {
      // For Excel files, use the processing result if available
      if (processingResult && processingResult.success) {
        setUploadProgress(50);
        setCurrentStep('Converting data for form...');
        
        // Convert normalized data to form format
        const formData = excelProcessingService.convertToVesselFormFormat(processingResult.normalizedData);
        console.log('🔍 Converted form data:', formData);
        console.log('🔍 Form data keys:', Object.keys(formData));
        
        // Call the parent component's upload handler with processed data
        onFileUpload({
          file: selectedFile,
          fileName: selectedFile.name,
          fileType: selectedFile.type,
          fileSize: selectedFile.size,
          uploadTime: new Date().toISOString(),
          processingResult: processingResult,
          formData: formData,
          statistics: processingResult.statistics
        });
        
        setUploadProgress(100);
        setCurrentStep('Upload complete!');
      } else {
        // For non-Excel files or if processing failed, use basic file data
        setUploadProgress(20);
        setCurrentStep('Processing file...');
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        setUploadProgress(50);
        setCurrentStep('Finalizing...');
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        setUploadProgress(100);
        setCurrentStep('Upload complete!');

        // Call the parent component's upload handler with basic file data
        onFileUpload({
          file: selectedFile,
          fileName: selectedFile.name,
          fileType: selectedFile.type,
          fileSize: selectedFile.size,
          uploadTime: new Date().toISOString()
        });
      }
      
      console.log('✅ Upload completed, closing modal...');
      onClose();
      
    } catch (err) {
      console.error('❌ Upload error:', err);
      setError(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
      setCurrentStep('');
    }
  };

  const resetModal = () => {
    setSelectedFile(null);
    setError('');
    setFileValidation(null);
    setUploading(false);
    setDragActive(false);
    setUploadProgress(0);
    setOcrProgress(0);
    setCurrentStep('');
    setExtractedData(null);
    setProcessingResult(null);
    setProcessingPreview(null);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="file-upload-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Upload File</h2>
          <button className="close-btn" onClick={handleClose}>
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="modal-content">
          <div className="upload-info">
            <p>Upload your vessel data, crew information, or certificates</p>
            <div className="supported-formats">
              <span className="format-tag">Excel (.xls, .xlsx)</span>
            </div>
          </div>

          <div 
            className={`upload-area ${dragActive ? 'drag-active' : ''} ${selectedFile ? 'file-selected' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx"
              onChange={handleFileInput}
              style={{ display: 'none' }}
            />
            
            {selectedFile ? (
              <div className="file-preview">
                <i className="fas fa-file-alt"></i>
                <div className="file-details">
                  <p className="file-name">{selectedFile.name}</p>
                  <p className="file-size">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <button 
                  className="remove-file-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    // Clear all file-related state
                    setSelectedFile(null);
                    setFileValidation(null);
                    setProcessingResult(null);
                    setProcessingPreview(null);
                    setExtractedData(null);
                    setError('');
                    setUploadProgress(0);
                    setCurrentStep('');
                  }}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            ) : (
              <div className="upload-placeholder">
                <i className="fas fa-cloud-upload-alt"></i>
                <p>Drag and drop your file here</p>
                <p className="upload-hint">or click to browse</p>
              </div>
            )}
          </div>

          {fileValidation && (
            <div className={`validation-message ${fileValidation.isValid ? 'validation-success' : 'validation-warning'}`}>
              <i className={`fas ${fileValidation.isValid ? 'fa-check-circle' : 'fa-exclamation-triangle'}`}></i>
              <div className="validation-content">
                <p className="validation-text">{fileValidation.message}</p>
                {fileValidation.expectedFields.length > 0 && (
                  <div className="expected-fields">
                    <p className="fields-label">Expected fields:</p>
                    <div className="fields-list">
                      {fileValidation.expectedFields.map((field, index) => (
                        <span key={index} className="field-tag">{field}</span>
                      ))}
                    </div>
                  </div>
                )}
                {fileValidation.suggestions && (
                  <div className="suggestions">
                    <p className="suggestions-label">Suggestions:</p>
                    <ul className="suggestions-list">
                      {fileValidation.suggestions.map((suggestion, index) => (
                        <li key={index}>{suggestion}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Upload Progress */}
          {uploading && (
            <div className="upload-progress">
              <div className="progress-header">
                <span className="progress-step">{currentStep}</span>
                <span className="progress-percentage">{uploadProgress}%</span>
              </div>
              <div className="progress-bar">
                <div 
                  className="progress-fill" 
                  style={{ width: `${uploadProgress}%` }}
                ></div>
              </div>
              {ocrProgress > 0 && (
                <div className="ocr-progress">
                  <span className="ocr-label">OCR Processing: {ocrProgress}%</span>
                  <div className="ocr-bar">
                    <div 
                      className="ocr-fill" 
                      style={{ width: `${ocrProgress}%` }}
                    ></div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Excel Processing Preview */}
          {processingPreview && processingPreview.success && !uploading && (
            <div className="excel-processing-preview">
              <h4>📊 Excel Data Preview</h4>
              <div className="preview-stats">
                <div className="stat-item">
                  <span className="stat-label">Sheets Processed:</span>
                  <span className="stat-value">{processingPreview.sheetsProcessed}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Data Points:</span>
                  <span className="stat-value">{processingPreview.totalDataPoints}</span>
                </div>
              </div>
              
              <div className="data-sections">
                {/* Vessel Information Preview */}
                <div className="data-section">
                  <h5>🚢 Vessel Information</h5>
                  <div className="data-grid">
                    <div className="data-item">
                      <span className="data-label">Vessel Name:</span>
                      <span className="data-value">{processingPreview.vesselInfo.vesselName}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Official Number:</span>
                      <span className="data-value">{processingPreview.vesselInfo.imoNumber}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Company/Owner:</span>
                      <span className="data-value">{processingPreview.vesselInfo.companyOwner}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Vessel Type:</span>
                      <span className="data-value">{processingPreview.vesselInfo.vesselType}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Master:</span>
                      <span className="data-value">{processingPreview.vesselInfo.master}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Chief Engineer:</span>
                      <span className="data-value">{processingPreview.vesselInfo.chiefEngineer}</span>
                    </div>
                  </div>
                </div>

                {/* General Particulars Preview */}
                <div className="data-section">
                  <h5>📋 General Particulars</h5>
                  <div className="data-grid">
                    <div className="data-item">
                      <span className="data-label">Gross Tonnage:</span>
                      <span className="data-value">{processingPreview.generalParticulars.grossTonnage}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Net Tonnage:</span>
                      <span className="data-value">{processingPreview.generalParticulars.netTonnage}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Year Built:</span>
                      <span className="data-value">{processingPreview.generalParticulars.yearBuilt}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Place Built:</span>
                      <span className="data-value">{processingPreview.generalParticulars.placeBuilt}</span>
                    </div>
                    <div className="data-item">
                      <span className="data-label">Homeport:</span>
                      <span className="data-value">{processingPreview.generalParticulars.homeport}</span>
                    </div>
                  </div>
                </div>

                {/* Counts Preview */}
                <div className="data-section">
                  <h5>📈 Data Summary</h5>
                  <div className="counts-grid">
                    <div className="count-item">
                      <span className="count-number">{processingPreview.counts.certificates}</span>
                      <span className="count-label">Certificates</span>
                    </div>
                    <div className="count-item">
                      <span className="count-number">{processingPreview.counts.officersCrew}</span>
                      <span className="count-label">Officers & Crew</span>
                    </div>
                    <div className="count-item">
                      <span className="count-number">{processingPreview.counts.manningRequirements}</span>
                      <span className="count-label">Manning Requirements</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="preview-note">
                <i className="fas fa-info-circle"></i>
                <span>This data will be used to auto-fill the vessel form. You can review and edit it after upload.</span>
              </div>
            </div>
          )}

          {/* Extracted Data Preview (for non-Excel files) */}
          {extractedData && !uploading && !processingPreview && (
            <div className="extracted-data-preview">
              <h4>📊 Extracted Data Preview</h4>
              <div className="data-sections">
                {extractedData.vesselData && Object.keys(extractedData.vesselData).length > 0 && (
                  <div className="data-section">
                    <h5>🚢 Vessel Information</h5>
                    <div className="data-grid">
                      {Object.entries(extractedData.vesselData).map(([key, value]) => (
                        <div key={key} className="data-item">
                          <span className="data-label">{key}:</span>
                          <span className="data-value">{value || 'Not found'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {extractedData.certificateData && Object.keys(extractedData.certificateData).length > 0 && (
                  <div className="data-section">
                    <h5>📜 Certificate Information</h5>
                    <div className="data-grid">
                      {Object.entries(extractedData.certificateData).map(([key, value]) => (
                        <div key={key} className="data-item">
                          <span className="data-label">{key}:</span>
                          <span className="data-value">{value || 'Not found'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {extractedData.crewData && extractedData.crewData.length > 0 && (
                  <div className="data-section">
                    <h5>👥 Crew Information ({extractedData.crewData.length} members)</h5>
                    <div className="crew-list">
                      {extractedData.crewData.slice(0, 3).map((member, index) => (
                        <div key={index} className="crew-member">
                          <span className="crew-name">{member.name || 'Unknown'}</span>
                          <span className="crew-position">{member.position || 'Unknown Position'}</span>
                        </div>
                      ))}
                      {extractedData.crewData.length > 3 && (
                        <div className="crew-more">+{extractedData.crewData.length - 3} more members</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="error-message">
              <i className="fas fa-exclamation-triangle"></i>
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button 
              className="btn-secondary" 
              onClick={handleClose}
              disabled={uploading}
            >
              Cancel
            </button>
            <button 
              className="btn-primary" 
              onClick={handleUpload}
              disabled={!selectedFile || uploading || (fileValidation && !fileValidation.isValid)}
            >
              {uploading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  Processing...
                </>
              ) : (
                <>
                  <i className="fas fa-upload"></i>
                  Upload File
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FileUploadModal;
