// Certificate Scanner Component
// Quickly scan certificates and extract date information for vessel forms

import React, { useState, useRef, useEffect } from 'react';
import ocrService from '../services/ocrService';
import dataExtractionService from '../services/dataExtractionService';
import unifiedCloudinaryService from '../services/unifiedCloudinaryService';
import imageValidationService from '../services/imageValidationService';
import '../styles/certificate-scanner.css';

const CertificateScanner = ({ onDataExtracted, onClose }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [extractedData, setExtractedData] = useState(null);
  const [error, setError] = useState('');
  const [showScanSuccess, setShowScanSuccess] = useState(false);
  const [showExtractedData, setShowExtractedData] = useState(false);
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [errorAnimation, setErrorAnimation] = useState('');
  const fileInputRef = useRef();
  const extractedDataRef = useRef();
  const errorRef = useRef();

  // Debug state changes
  useEffect(() => {
    console.log('State changed - showExtractedData:', showExtractedData, 'extractedData:', !!extractedData);
  }, [showExtractedData, extractedData]);

  // Show animated error notification
  const showAnimatedError = (errorMessage) => {
    setError(errorMessage);
    setShowErrorPopup(true);
    setErrorAnimation('error-shake');
    
    // Auto-scroll to error area after a short delay
    setTimeout(() => {
      if (errorRef.current) {
        errorRef.current.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center' 
        });
      }
    }, 300);
    
    // Remove shake animation after it completes
    setTimeout(() => {
      setErrorAnimation('');
    }, 1000);
    
    // Auto-hide popup after 5 seconds
    setTimeout(() => {
      setShowErrorPopup(false);
    }, 5000);
  };

  // Handle error popup close
  const handleErrorPopupClose = () => {
    setShowErrorPopup(false);
    setErrorAnimation('');
  };

  // Handle file selection
  const handleFileSelect = async (event) => {
    const file = event.target.files[0];
    if (file) {
      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        showAnimatedError('Please select a valid file type: PDF, JPG, or PNG');
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        showAnimatedError('File size must be less than 10MB');
        return;
      }

      setSelectedFile(file);
      setError('');
      setExtractedData(null);
      
      // Create preview URL for images
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        setPreviewUrl(null);
      }

      // Perform quick validation to warn user if image doesn't appear to be a certificate
      console.log('🔍 Performing quick validation on selected file...');
      try {
        // First try seafarer document validation, then fall back to certificate validation
        let validationResult = await imageValidationService.validateImageContent(file, null, 'seafarer');
        console.log('📋 Seafarer validation result:', validationResult);
        
        // If seafarer validation fails, try certificate validation
        if (!validationResult.valid) {
          console.log('🔍 Seafarer validation failed, trying certificate validation...');
          validationResult = await imageValidationService.validateImageContent(file, null, 'certificate');
          console.log('📋 Certificate validation result:', validationResult);
        }
        
        if (!validationResult.valid) {
          const warningMessage = `⚠️ Warning: This image may not be a certificate document. ${validationResult.reason}`;
          console.warn(warningMessage);
          
          // Show warning but don't prevent selection - let user decide
          showAnimatedError(`⚠️ ${validationResult.reason}. Please ensure you're uploading a certificate document.`);
        } else {
          console.log('✅ File appears to be a valid certificate document');
          setError(''); // Clear any previous errors
        }
      } catch (validationError) {
        console.warn('⚠️ Validation failed, but allowing file selection:', validationError);
        // Don't prevent file selection if validation fails
      }
    }
  };

  // Process certificate with OCR
  const handleScanCertificate = async () => {
    if (!selectedFile) {
      showAnimatedError('Please select a file first');
      return;
    }

    console.log('🔄 Setting processing state to true...');
    setProcessing(true);
    setError('');
    setExtractedData(null);

    // Small delay to ensure UI updates before validation
    await new Promise(resolve => setTimeout(resolve, 100));

    try {
      console.log('Scanning certificate:', selectedFile.name);
      
      // Step 1: Comprehensive validation before processing
      console.log('🔍 Performing comprehensive validation...');
      // First try seafarer document validation, then fall back to certificate validation
      let validationResult = await imageValidationService.validateImageContent(selectedFile, null, 'seafarer');
      console.log('📋 Seafarer validation result:', validationResult);
      
      // If seafarer validation fails, try certificate validation
      if (!validationResult.valid) {
        console.log('🔍 Seafarer validation failed, trying certificate validation...');
        validationResult = await imageValidationService.validateImageContent(selectedFile, null, 'certificate');
        console.log('📋 Certificate validation result:', validationResult);
      }
      
      if (!validationResult.valid) {
        const errorMessage = `Image validation failed: ${validationResult.reason}. Please upload a valid certificate document.`;
        showAnimatedError(errorMessage);
        throw new Error(errorMessage);
      }
      
      console.log(`✅ Validation passed with ${(validationResult.confidence * 100).toFixed(1)}% confidence`);
      
      // Step 2: Upload file to Cloudinary
      console.log('Uploading scanned file to Cloudinary...');
      console.log('File details:', {
        name: selectedFile.name,
        size: selectedFile.size,
        type: selectedFile.type
      });
      
      // Check if service is available
      if (!unifiedCloudinaryService) {
        throw new Error('Cloudinary service is not available');
      }
      
      console.log('Cloudinary service available, starting upload...');
      console.log('Service methods:', Object.keys(unifiedCloudinaryService));
      console.log('Service config:', {
        cloudName: unifiedCloudinaryService.cloudName,
        uploadPreset: unifiedCloudinaryService.uploadPreset
      });
      
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        'temp', // vesselId
        `scanned_certificate_${Date.now()}`, // certificateId
        selectedFile // file
      );
      
      console.log('Upload result:', uploadResult);
      
      if (!uploadResult.success) {
        console.error('Upload failed:', uploadResult);
        console.warn('⚠️ Cloudinary upload failed, will store file locally as fallback');
        // Don't throw error, continue with local file storage
      } else {
        console.log('✅ Scanned file uploaded to Cloudinary:', uploadResult.url);
      }
      
      // Step 3: Process document with OCR service
      const ocrResult = await ocrService.processDocument(selectedFile);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Step 4: Additional validation on OCR text
      if (ocrResult.text) {
        console.log('🔍 Validating OCR text content...');
        // First try seafarer document validation, then fall back to certificate validation
        let textValidation = await imageValidationService.validateImageContent(selectedFile, ocrResult.text, 'seafarer');
        
        // If seafarer validation fails, try certificate validation
        if (!textValidation.valid) {
          console.log('🔍 OCR text seafarer validation failed, trying certificate validation...');
          textValidation = await imageValidationService.validateImageContent(selectedFile, ocrResult.text, 'certificate');
        }
        
        if (!textValidation.valid) {
          console.warn('⚠️ OCR text validation failed, but continuing with extraction');
          console.warn('Validation details:', textValidation.details);
        } else {
          console.log(`✅ OCR text validation passed with ${(textValidation.confidence * 100).toFixed(1)}% confidence`);
        }
      }
      
      // Step 5: Extract certificate data
      let extractedData = null;
      if (ocrResult.text) {
        extractedData = await dataExtractionService.extractDocumentData(
          ocrResult.text, 
          'certificate'
        );
        console.log('Extracted certificate data:', extractedData);
      }
      
      // Use certificate dates from OCR if available
      const certificateDates = ocrResult.certificateDates || {};
      
      // Combine data from different extraction methods
      const combinedData = {
        certificateType: extractedData?.certificateData?.certificateType || 
                        certificateDates.certificateType || 
                        'CERTIFICATE OF PUBLIC CONVENIENCE',
        dateIssued: extractedData?.certificateData?.dateIssued || 
                   certificateDates.dateIssued || '',
        expiryDate: extractedData?.certificateData?.expiryDate || 
                   certificateDates.expiryDate || '',
        certificateNumber: extractedData?.certificateData?.certificateNumber || '',
        issuingAuthority: extractedData?.certificateData?.issuingAuthority || 
                         extractedData?.certificateData?.applicant || 
                         'MARINA',
        ocrMethod: ocrResult.method,
        fileName: selectedFile.name,
        rawText: ocrResult.text,
        // Include the scanned file for storage
        scannedFile: selectedFile,
        scannedFileUrl: uploadResult.success ? uploadResult.url : null, // Use Cloudinary URL if successful, null if failed
        
        // Critical certificate information for authenticity verification
        certificateHolder: extractedData?.certificateData?.certificateHolder || '',
        authorizedVesselsService: extractedData?.certificateData?.authorizedVesselsService || '',
        legalBasis: extractedData?.certificateData?.legalBasis || ''
      };
      
      console.log('Combined data with Cloudinary URL:', combinedData);
      
      console.log('Combined certificate data:', combinedData);
      setExtractedData(combinedData);
      
      // Show scan success popup
      setShowScanSuccess(true);
      
    } catch (error) {
      console.error('Certificate scanning failed:', error);
      console.error('Error details:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
      showAnimatedError(`Certificate scanning failed: ${error.message}`);
    } finally {
      console.log('🔄 Setting processing state to false...');
      setProcessing(false);
    }
  };

  // Handle scan success popup OK button
  const handleScanSuccessOK = () => {
    console.log('OK clicked, showing extracted data...');
    setShowScanSuccess(false);
    setShowExtractedData(true);
    
    // Scroll to extracted data section after a short delay
    setTimeout(() => {
      if (extractedDataRef.current) {
        extractedDataRef.current.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center' 
        });
      }
    }, 100);
  };

  // Use extracted data in parent form
  const handleUseData = () => {
    if (extractedData && onDataExtracted) {
      onDataExtracted(extractedData);
    }
    if (onClose) {
      onClose();
    }
  };

  // Reset scanner
  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setError('');
    setProcessing(false);
    setShowScanSuccess(false);
    setShowExtractedData(false);
    setShowErrorPopup(false);
    setErrorAnimation('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="certificate-scanner">
      <div className="scanner-header">
        <div className="scanner-title">
          <i className="fas fa-qrcode"></i>
          <h3>Certificate Scanner</h3>
        </div>
        <button className="close-btn" onClick={onClose}>
          <i className="fas fa-times"></i>
        </button>
      </div>

      <div className="scanner-content">
        {/* Enhanced File Upload Section */}
        <div className="upload-section">
          <input
            type="file"
            ref={fileInputRef}
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleFileSelect}
            disabled={processing}
            style={{ display: 'none' }}
          />
          
          <div className={`upload-area ${error ? 'upload-error' : ''}`} onClick={() => fileInputRef.current?.click()}>
            {previewUrl ? (
              <div className="preview-container">
                <div className="preview-wrapper">
                  <img src={previewUrl} alt="Certificate preview" className="certificate-preview" />
                  <div className="preview-overlay">
                    <div className="preview-status">
                      {error ? (
                        <div className="status-error">
                          <i className="fas fa-exclamation-triangle"></i>
                          <span>Invalid Document</span>
                        </div>
                      ) : (
                        <div className="status-ready">
                          <i className="fas fa-check-circle"></i>
                          <span>Ready to Scan</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="file-info">
                  <p className="file-name"><strong>{selectedFile.name}</strong></p>
                  <p className="file-size">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              </div>
            ) : selectedFile ? (
              <div className="file-selected">
                <div className="file-icon">
                  <i className="fas fa-file-pdf"></i>
                </div>
                <div className="file-details">
                  <p className="file-name"><strong>{selectedFile.name}</strong></p>
                  <p className="file-size">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              </div>
            ) : (
              <div className="upload-placeholder">
                <div className="upload-icon">
                  <i className="fas fa-cloud-upload-alt"></i>
                </div>
                <div className="upload-text">
                  <p>Click to select certificate file</p>
                  <small>Supports PDF, JPG, PNG (max 10MB)</small>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Enhanced Error Display */}
        {error && (
          <div ref={errorRef} className={`error-message ${errorAnimation}`}>
            <div className="error-content">
              <div className="error-icon">
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <div className="error-text">
                <h4>Certificate Validation Failed</h4>
                <p>{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Enhanced Action Buttons */}
        <div className="action-buttons">
          <button 
            onClick={() => {
              console.log('🔍 Button clicked, processing state:', processing);
              handleScanCertificate();
            }}
            disabled={!selectedFile || processing || error}
            className={`btn-primary scan-btn ${error ? 'scan-btn-disabled' : ''}`}
          >
            {processing ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                Scanning Certificate...
              </>
            ) : (
              <>
                <i className="fas fa-search"></i>
                Scan Certificate
              </>
            )}
          </button>
          
          <button 
            onClick={handleReset}
            disabled={processing}
            className="btn-secondary"
          >
            <i className="fas fa-redo"></i>
            Reset
          </button>
        </div>

        {/* Error Popup Notification */}
        {showErrorPopup && (
          <div className="error-popup-overlay">
            <div className="error-popup">
              <div className="error-popup-header">
                <div className="error-icon">
                  <i className="fas fa-exclamation-triangle"></i>
                </div>
                <h4>Certificate Validation Failed</h4>
                <button 
                  className="error-popup-close"
                  onClick={handleErrorPopupClose}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="error-popup-content">
                <p>{error}</p>
                <div className="error-popup-actions">
                  <button 
                    className="btn-primary"
                    onClick={handleErrorPopupClose}
                  >
                    <i className="fas fa-check"></i>
                    I Understand
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Scan Success Popup */}
        {showScanSuccess && (
          <div className="scan-success-popup">
            <div className="popup-content">
              <div className="success-icon">
                <i className="fas fa-check-circle"></i>
              </div>
              <h3>Scan Successful!</h3>
              <p>Certificate has been processed and information extracted.</p>
              <button 
                onClick={handleScanSuccessOK}
                className="ok-button"
              >
                <i className="fas fa-check"></i>
                OK
              </button>
            </div>
          </div>
        )}

        {/* Extracted Data Display */}
        {extractedData && showExtractedData && (
          <div ref={extractedDataRef} className="extracted-data">
            <h4><i className="fas fa-chart-bar"></i> Extracted Information</h4>
            
            <div className="data-grid">
              {extractedData.certificateType && (
                <div className="data-item">
                  <span className="data-label">Certificate Type:</span>
                  <span className="data-value">{extractedData.certificateType}</span>
                </div>
              )}
              
              {extractedData.dateIssued && (
                <div className="data-item success">
                  <span className="data-label">Date Issued:</span>
                  <span className="data-value">{extractedData.dateIssued}</span>
                  <i className="fas fa-check-circle"></i>
                </div>
              )}
              
              {extractedData.expiryDate && (
                <div className="data-item success">
                  <span className="data-label">Expiry Date:</span>
                  <span className="data-value">{extractedData.expiryDate}</span>
                  <i className="fas fa-check-circle"></i>
                </div>
              )}
              
              {extractedData.certificateNumber && (
                <div className="data-item">
                  <span className="data-label">Certificate Number:</span>
                  <span className="data-value">{extractedData.certificateNumber}</span>
                </div>
              )}
              
              {extractedData.issuingAuthority && (
                <div className="data-item">
                  <span className="data-label">Issuing Authority:</span>
                  <span className="data-value">{extractedData.issuingAuthority}</span>
                </div>
              )}
              
              {/* Critical Certificate Information for Authenticity Verification */}
              {extractedData.certificateHolder && (
                <div className="data-item critical-info">
                  <span className="data-label">Certificate Holder:</span>
                  <span className="data-value">{extractedData.certificateHolder}</span>
                </div>
              )}
              
              {extractedData.authorizedVesselsService && (
                <div className="data-item critical-info">
                  <span className="data-label">Authorized Vessels & Service:</span>
                  <span className="data-value">{extractedData.authorizedVesselsService}</span>
                </div>
              )}
              
              {extractedData.legalBasis && (
                <div className="data-item critical-info">
                  <span className="data-label">Legal Basis:</span>
                  <span className="data-value">{extractedData.legalBasis}</span>
                </div>
              )}
            </div>

            <div className="extraction-info">
              <small>
                <i className="fas fa-info-circle"></i>
                Extracted using {extractedData.ocrMethod} from {extractedData.fileName}
              </small>
            </div>

            <div className="use-data-section">
              <button 
                onClick={handleUseData}
                className="btn-success"
              >
                <i className="fas fa-check"></i>
                Use This Data
              </button>
              
              {extractedData.rawText && (
                <details className="raw-text-details">
                  <summary>View Raw OCR Text</summary>
                  <pre className="raw-text">{extractedData.rawText}</pre>
                </details>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CertificateScanner;