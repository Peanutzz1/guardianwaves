import React, { useState, useRef } from 'react';
import { storage, db } from '../../firebase';
import unifiedCloudinaryService from '../../services/unifiedCloudinaryService';
import { collection, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth } from '../../firebase';
import ocrService from '../../services/ocrService';
import dataExtractionService from '../../services/dataExtractionService';
import imageValidationService from '../../services/imageValidationService';
import archiveService from '../../services/archiveService';
import { useVesselNameById } from '../../hooks/useVessel';
import '../../styles/certificate-upload.css';

const CertificateUpload = ({ form, setForm, loading, validation, setValidation }) => {
  const [currentUser] = useAuthState(auth);
  const [uploading, setUploading] = useState(false);
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [ocrResults, setOcrResults] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingCertificate, setEditingCertificate] = useState(null);
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef();

  // Fetch vessel name using the vessel ID from the form
  const { vesselName, loading: vesselNameLoading, error: vesselNameError } = useVesselNameById(form.id);

  // Certificate form state
  const [certificateForm, setCertificateForm] = useState({
    certificateType: '',
    dateIssued: '',
    expiryDate: '',
    remarks: '',
    certificateNumber: '',
    issuingAuthority: '',
    // Critical certificate information for authenticity verification
    certificateHolder: '',
    authorizedVesselsService: '',
    legalBasis: ''
  });

  // Smart categorization - Determine if certificate has expiry
  const getCertificateCategory = (certificateType) => {
    const noExpiryCertificates = [
      'CERTIFICATE OF OWNERSHIP',
      'TONNAGE MEASUREMENT'
    ];
    
    return noExpiryCertificates.includes(certificateType) ? 'NO EXPIRY' : 'WITH EXPIRY';
  };

  // Check if certificate type requires expiry date
  const requiresExpiryDate = (certificateType) => {
    return getCertificateCategory(certificateType) === 'WITH EXPIRY';
  };

  // Show animated error notification
  const showAnimatedError = (message) => {
    setErrorMessage(message);
    setShowErrorPopup(true);
    
    // Auto-hide popup after 5 seconds
    setTimeout(() => {
      setShowErrorPopup(false);
    }, 5000);
  };

  // Handle error popup close
  const handleErrorPopupClose = () => {
    setShowErrorPopup(false);
    setErrorMessage('');
  };

  // Certificate types for dropdown - Coast Guard Professional Standards
  const certificateTypes = [
    // NO EXPIRY (Default - Permanent Certificates)
    'CERTIFICATE OF PHILIPPINE REGISTRY',
    'CERTIFICATE OF OWNERSHIP', 
    'TONNAGE MEASUREMENT',
    
    // WITH EXPIRY (Time-based Certificates)
    'BAY AND RIVER LICENSE',
    'CARGO SECURING MANUAL COMPLIANCE CERTIFICATE',
    'CARGO SHIP SAFETY CERTIFICATE',
    'CARGO SHIP SAFETY CONSTRUCTION CERTIFICATE',
    'CARGO SHIP SAFETY EQUIPMENT CERTIFICATE',
    'CERTIFICATE OF ACCREDITATION',
    'CERTIFICATE OF PUBLIC CONVENIENCE',
    'CERTIFICATE OF COMPLIANCE',
    'CIVIL LIABILITY FOR OIL POLLUTION CERTIFICATE',
    'CLASSIFICATION CERTIFICATE',
    'COASTWISE LICENSE',
    'DOCUMENT OF COMPLIANCE',
    'EXEMPTION CERTIFICATE',
    'FISHING VESSEL SAFETY CERTIFICATE',
    'INTERIM SAFETY MANAGEMENT CERTIFICATE',
    'LOADLINE CERTIFICATE',
    'MINIMUM SAFE MANNING CERTIFICATE',
    'NATIONAL SHIP SECURITY CERTIFICATE',
    'OIL POLLUTION PREVENTION CERTIFICATE OF COMPLIANCE',
    'PASSENGER SHIP SAFETY CERTIFICATE',
    'PASSENGER INSURANCE COVER',
    'PLEASURE YACHT LICENSE',
    'PROVISIONAL AUTHORITY',
    'RIDER',
    'SAFETY MANAGEMENT CERTIFICATE',
    'SEAWAGE POLLUTION PREVENTION CERTIFICATE',
    'SHIP STATION LICENSE',
    'SPECIAL PERMIT',
    'TOURISM ACCREDITATION CERTIFICATE'
  ];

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
      
      // Create preview URL
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        // For PDFs, show a placeholder
        setPreviewUrl('/pdf-placeholder.png');
      }

      // Skip expensive OCR validation on simple file selection; validation now happens on explicit scan
      console.log('⚠️ Skipping OCR validation on file select to keep uploads responsive.');
    }
  };

  // Real OCR processing function using Google Cloud Vision API
  const processOCR = async (file) => {
    setOcrProcessing(true);
    setOcrResults(null);
    
    try {
      console.log('Starting OCR processing for certificate:', file.name);
      
      // Step 1: Comprehensive validation before processing
      console.log('🔍 Performing comprehensive validation...');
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
        const errorMessage = `Image validation failed: ${validationResult.reason}. Please upload a valid certificate document.`;
        showAnimatedError(errorMessage);
        throw new Error(errorMessage);
      }
      
      console.log(`✅ Validation passed with ${(validationResult.confidence * 100).toFixed(1)}% confidence`);
      
      // Step 2: Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Step 3: Additional validation on OCR text
      if (ocrResult.text) {
        console.log('🔍 Validating OCR text content...');
        const textValidation = await imageValidationService.validateImageContent(file, ocrResult.text);
        
        if (!textValidation.valid) {
          console.warn('⚠️ OCR text validation failed, but continuing with extraction');
          console.warn('Validation details:', textValidation.details);
        } else {
          console.log(`✅ OCR text validation passed with ${(textValidation.confidence * 100).toFixed(1)}% confidence`);
        }
      }
      
      // Step 4: Extract certificate data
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
        remarks: `OCR extracted from ${file.name} using ${ocrResult.method}`,
        
        // Critical certificate information for authenticity verification
        certificateHolder: extractedData?.certificateData?.certificateHolder || '',
        authorizedVesselsService: extractedData?.certificateData?.authorizedVesselsService || '',
        legalBasis: extractedData?.certificateData?.legalBasis || ''
      };
      
      console.log('Combined certificate data:', combinedData);
      setOcrResults(combinedData);
      
      // Auto-fill the form with OCR results
      setCertificateForm(combinedData);
      setShowForm(true);
      
      // Show success message with extracted information
      const extractedFields = [];
      if (combinedData.dateIssued) extractedFields.push('Date Issued');
      if (combinedData.expiryDate) extractedFields.push('Expiry Date');
      if (combinedData.certificateType) extractedFields.push('Certificate Type');
      
      if (extractedFields.length > 0) {
        alert(`OCR processing successful! Extracted: ${extractedFields.join(', ')}.\n\nPlease review and verify the extracted information before saving.`);
      } else {
        alert('OCR processing completed, but could not extract certificate dates automatically. Please enter the information manually.');
      }
      
    } catch (error) {
      console.error('OCR processing failed:', error);
      showAnimatedError(`OCR processing failed: ${error.message}\n\nPlease enter certificate details manually.`);
      setShowForm(true);
    } finally {
      setOcrProcessing(false);
    }
  };

  // Handle manual entry without OCR
  const handleManualEntry = () => {
    if (!selectedFile) {
      alert('Please select a file first');
      return;
    }

    setOcrResults(null);
    setShowForm(true);
  };

  // Explicitly trigger OCR scan when requested
  const handleScanCertificate = async () => {
    if (!selectedFile) {
      alert('Please select a file first');
      return;
    }

    try {
      await processOCR(selectedFile);
      
    } catch (error) {
      console.error('Certificate scan failed:', error);
      alert('Certificate scan failed. You can still enter the details manually.');
    }
  };

     // Save certificate to Firestore and file to Storage
   const handleSaveCertificate = async () => {
     if (!certificateForm.certificateType || !certificateForm.dateIssued) {
       alert('Please fill in all required fields');
       return;
     }
     
     // Check if expiry date is required for this certificate type
     if (requiresExpiryDate(certificateForm.certificateType) && !certificateForm.expiryDate) {
       alert('Expiry date is required for this certificate type');
       return;
     }

    setUploading(true);
    
    try {
      // Upload file to Cloudinary using unified service
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        form.id || 'temp',
        certificateForm.certificateType,
        selectedFile,
        (progress, message) => {
          // You can add progress tracking here if needed
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );
      const downloadURL = uploadResult.url;

      // Create certificate document
      const certificateData = {
        userId: currentUser.uid,
        vesselId: form.id || 'temp', // Will be updated when vessel is saved
        certificateType: certificateForm.certificateType,
        dateIssued: new Date(certificateForm.dateIssued),
        expiryDate: new Date(certificateForm.expiryDate),
        remarks: certificateForm.remarks,
        certificateNumber: certificateForm.certificateNumber,
        issuingAuthority: certificateForm.issuingAuthority,
        fileUrl: downloadURL,
        fileName: selectedFile.name,
        fileType: selectedFile.type,
        fileSize: selectedFile.size,
        createdAt: new Date(),
        updatedAt: new Date(),
        ocrResults: ocrResults
      };

      // Add to Firestore
      const docRef = await addDoc(collection(db, 'certificates'), certificateData);
      
      // Update local form state
      const newCertificate = { ...certificateData, id: docRef.id };
      setForm(prev => ({
        ...prev,
        certificates: [...(prev.certificates || []), newCertificate]
      }));

      // Reset form
      resetForm();
      alert('Certificate uploaded successfully!');
      
    } catch (error) {
      console.error('Failed to save certificate:', error);
      alert('Failed to save certificate. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Update existing certificate
  const handleUpdateCertificate = async (certificateId) => {
    setUploading(true);
    
    try {
      const certificateData = {
        certificateType: certificateForm.certificateType,
        dateIssued: new Date(certificateForm.dateIssued),
        expiryDate: new Date(certificateForm.expiryDate),
        remarks: certificateForm.remarks,
        certificateNumber: certificateForm.certificateNumber,
        issuingAuthority: certificateForm.issuingAuthority,
        updatedAt: new Date()
      };

      await updateDoc(doc(db, 'certificates', certificateId), certificateData);
      
      // Update local state
      setForm(prev => ({
        ...prev,
        certificates: prev.certificates.map(cert => 
          cert.id === certificateId 
            ? { ...cert, ...certificateData }
            : cert
        )
      }));

      resetForm();
      alert('Certificate updated successfully!');
      
    } catch (error) {
      console.error('Failed to update certificate:', error);
      alert('Failed to update certificate. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Delete certificate
  const handleDeleteCertificate = async (certificateId) => {
    if (!currentUser) {
      alert('You must be logged in to delete certificates');
      return;
    }

    const certificate = form.certificates.find(cert => cert.id === certificateId);
    if (!certificate) {
      alert('Certificate not found');
      return;
    }

    const deletionReason = prompt(
      'Please provide a reason for deleting this certificate (optional):\n\n' +
      `Certificate Type: ${certificate.certificateType || 'Unknown'}\n` +
      `Certificate Number: ${certificate.certificateNumber || 'N/A'}\n` +
      `Issuing Authority: ${certificate.issuingAuthority || 'Unknown'}`
    );

    if (!window.confirm('Are you sure you want to delete this certificate?\n\nThis will archive the certificate and it can be recovered anytime.')) {
      return;
    }

    try {
      console.log(`🗑️ Soft deleting certificate: ${certificateId}`);

      // Archive the certificate (soft delete)
      const adminInfo = {
        uid: currentUser.uid,
        email: currentUser.email,
        displayName: currentUser.displayName || currentUser.email
      };

      await archiveService.archiveEntity(
        'certificates',
        certificateId,
        certificate,
        deletionReason || 'Deleted by user',
        adminInfo,
        {
          certificateType: certificate.certificateType || 'Unknown',
          certificateNumber: certificate.certificateNumber || 'N/A',
          issuingAuthority: certificate.issuingAuthority || 'Unknown',
          vesselName: certificate.vesselName || 'Unknown'
        }
      );

      // Update local state
      setForm(prev => ({
        ...prev,
        certificates: prev.certificates.filter(cert => cert.id !== certificateId)
      }));

      alert('Certificate archived successfully! Can be recovered anytime.');
      
    } catch (error) {
      console.error('Failed to archive certificate:', error);
      alert('Failed to archive certificate: ' + error.message);
    }
  };

  // Edit certificate
  const handleEditCertificate = (certificate) => {
    setEditingCertificate(certificate);
    setCertificateForm({
      certificateType: certificate.certificateType,
      dateIssued: certificate.dateIssued.toDate().toISOString().split('T')[0],
      expiryDate: certificate.expiryDate.toDate().toISOString().split('T')[0],
      remarks: certificate.remarks || '',
      certificateNumber: certificate.certificateNumber || '',
      issuingAuthority: certificate.issuingAuthority || ''
    });
    setShowForm(true);
  };

  // Reset form
  const resetForm = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setOcrResults(null);
    setShowForm(false);
    setEditingCertificate(null);
    setCertificateForm({
      certificateType: '',
      dateIssued: '',
      expiryDate: '',
      remarks: '',
      certificateNumber: '',
      issuingAuthority: ''
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Check if certificate is expiring soon (within 30 days)
  const isExpiringSoon = (expiryDate) => {
    const expiry = new Date(expiryDate);
    const now = new Date();
    const daysUntilExpiry = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
    return daysUntilExpiry <= 30 && daysUntilExpiry > 0;
  };

  // Check if certificate is expired
  const isExpired = (expiryDate) => {
    const expiry = new Date(expiryDate);
    const now = new Date();
    return expiry < now;
  };

  // Calculate detailed expiry status (days, months, years)
  const calculateExpiryStatus = (expiryDate) => {
    if (!expiryDate) return null;
    
    const expiry = new Date(expiryDate);
    const now = new Date();
    const diffTime = expiry - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    // Calculate years, months, and days
    const years = Math.floor(Math.abs(diffDays) / 365);
    const months = Math.floor((Math.abs(diffDays) % 365) / 30);
    const days = Math.abs(diffDays) % 30;
    
    // Determine overall status
    let status = 'VALID';
    let statusColor = 'valid';
    
    if (diffDays < 0) {
      status = 'EXPIRED';
      statusColor = 'expired';
    } else if (diffDays <= 30) {
      status = 'EXPIRING SOON';
      statusColor = 'expiring-soon';
    } else if (diffDays <= 90) {
      status = 'VALID (WARNING)';
      statusColor = 'warning';
    }
    
    return {
      days: diffDays,
      years,
      months,
      daysRemaining: days,
      status,
      statusColor,
      isExpired: diffDays < 0,
      isExpiringSoon: diffDays <= 30 && diffDays > 0
    };
  };

  return (
    <div className="certificate-upload-container">
      {/* Vessel Information Display */}
      {form.id && (
        <div className="vessel-info-section">
          <h3>Vessel Information</h3>
          <div className="vessel-info-card">
            {vesselNameLoading ? (
              <p>Loading vessel information...</p>
            ) : vesselNameError ? (
              <p style={{ color: 'red' }}>Error loading vessel: {vesselNameError.message}</p>
            ) : vesselName ? (
              <div className="vessel-details">
                <p><strong>Vessel Name:</strong> {vesselName}</p>
                <p><strong>Vessel ID:</strong> {form.id}</p>
                <p><strong>Status:</strong> Certificate Management</p>
              </div>
            ) : (
              <p>No vessel information available</p>
            )}
          </div>
        </div>
      )}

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
              <p>{errorMessage}</p>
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

      {/* File Upload Section */}
      <div className="upload-section">
        <h4>Upload Certificate</h4>
        <div className="file-input-container">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleFileSelect}
            disabled={uploading || ocrProcessing}
          />
          <button
            onClick={handleScanCertificate}
            disabled={!selectedFile || uploading || ocrProcessing}
            className="upload-btn"
          >
            {ocrProcessing ? 'Processing OCR...' : 'Scan Certificate'}
          </button>
          <button
            onClick={handleManualEntry}
            disabled={!selectedFile || uploading || ocrProcessing}
            className="upload-btn"
          >
            {uploading ? 'Please wait...' : 'Enter Details Manually'}
          </button>
        </div>

        {/* File Preview */}
        {previewUrl && (
          <div className="file-preview">
            <h5>File Preview:</h5>
            <div className="preview-container">
              {selectedFile?.type.startsWith('image/') ? (
                <img src={previewUrl} alt="Certificate preview" />
              ) : (
                <div className="pdf-preview">
                  <span>📄 PDF Document</span>
                  <p>{selectedFile?.name}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Certificate Form */}
      {showForm && (
                 <div className="certificate-form-section">
           <h4>{editingCertificate ? 'Edit Certificate' : 'Certificate Details'}</h4>
           
           {/* Certificate Category Display */}
           {certificateForm.certificateType && (
             <div className="certificate-category-display">
               <span className={`category-badge ${getCertificateCategory(certificateForm.certificateType).toLowerCase().replace(' ', '-')}`}>
                 {getCertificateCategory(certificateForm.certificateType)}
               </span>
               <p className="category-description">
                 {getCertificateCategory(certificateForm.certificateType) === 'NO EXPIRY' 
                   ? 'Permanent certificate - no expiration date required'
                   : 'Time-based certificate - expiration date required'
                 }
               </p>
             </div>
           )}
           
           <div className="form-grid">
            <div className="form-group">
              <label>Certificate Type *</label>
              <select
                value={certificateForm.certificateType}
                onChange={(e) => setCertificateForm(prev => ({ ...prev, certificateType: e.target.value }))}
                disabled={uploading}
              >
                <option value="">Select Certificate Type</option>
                {certificateTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Certificate Number</label>
              <input
                type="text"
                value={certificateForm.certificateNumber}
                onChange={(e) => setCertificateForm(prev => ({ ...prev, certificateNumber: e.target.value }))}
                placeholder="Enter certificate number"
                disabled={uploading}
              />
            </div>

            <div className="form-group">
              <label>Date Issued *</label>
              <input
                type="date"
                value={certificateForm.dateIssued}
                onChange={(e) => setCertificateForm(prev => ({ ...prev, dateIssued: e.target.value }))}
                disabled={uploading}
              />
            </div>

                         <div className="form-group">
               <label>
                 Expiry Date 
                 {requiresExpiryDate(certificateForm.certificateType) ? ' *' : ' (Optional)'}
               </label>
               <input
                 type="date"
                 value={certificateForm.expiryDate}
                 onChange={(e) => setCertificateForm(prev => ({ ...prev, expiryDate: e.target.value }))}
                 disabled={uploading}
                 required={requiresExpiryDate(certificateForm.certificateType)}
               />
               {!requiresExpiryDate(certificateForm.certificateType) && certificateForm.certificateType && (
                 <small className="form-help-text">
                   This certificate type has no expiry date (permanent)
                 </small>
               )}
             </div>

             {/* Expiry Status Display */}
             {certificateForm.expiryDate && requiresExpiryDate(certificateForm.certificateType) && (
               <div className="expiry-status-section">
                 <h5>EXPIRY STATUS</h5>
                 {(() => {
                   const expiryStatus = calculateExpiryStatus(certificateForm.expiryDate);
                   if (!expiryStatus) return null;
                   
                   // Debug logging
                   console.log('Expiry Status Calculation:', {
                     expiryDate: certificateForm.expiryDate,
                     expiryStatus,
                     days: expiryStatus.days,
                     status: expiryStatus.status,
                     statusColor: expiryStatus.statusColor
                   });
                   
                   return (
                     <div className="expiry-status-container">
                       <div className="expiry-time-boxes">
                         <div className="time-box">
                           <div className="time-label">DAYS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.days < 0 ? `-${Math.abs(expiryStatus.days)}` : expiryStatus.days}
                           </div>
                         </div>
                         <div className="time-box">
                           <div className="time-label">MONTHS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.days < 0 ? `-${expiryStatus.months}` : expiryStatus.months}
                           </div>
                         </div>
                         <div className="time-box">
                           <div className="time-label">YEARS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.days < 0 ? `-${expiryStatus.years}` : expiryStatus.years}
                           </div>
                         </div>
                       </div>
                       <div className="expiry-status-badge">
                         <span className={`status-indicator ${expiryStatus.statusColor}`}>
                           {expiryStatus.status}
                         </span>
                       </div>
                     </div>
                   );
                 })()}
               </div>
             )}

            <div className="form-group">
              <label>Issuing Authority</label>
              <input
                type="text"
                value={certificateForm.issuingAuthority}
                onChange={(e) => setCertificateForm(prev => ({ ...prev, issuingAuthority: e.target.value }))}
                placeholder="Enter issuing authority"
                disabled={uploading}
              />
            </div>

            <div className="form-group full-width">
              <label>Remarks</label>
              <textarea
                value={certificateForm.remarks}
                onChange={(e) => setCertificateForm(prev => ({ ...prev, remarks: e.target.value }))}
                placeholder="Enter any additional remarks"
                disabled={uploading}
                rows="3"
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              onClick={editingCertificate ? () => handleUpdateCertificate(editingCertificate.id) : handleSaveCertificate}
              disabled={uploading}
              className="save-btn"
            >
              {uploading ? 'Saving...' : editingCertificate ? 'Update Certificate' : 'Save Certificate'}
            </button>
            <button
              onClick={resetForm}
              disabled={uploading}
              className="cancel-btn"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Existing Certificates */}
      {form.certificates && form.certificates.length > 0 && (
        <div className="existing-certificates">
          <h4>Uploaded Certificates</h4>
          <div className="certificates-grid">
            {form.certificates.map((certificate) => (
              <div
                key={certificate.id}
                className={`certificate-card ${isExpired(certificate.expiryDate) ? 'expired' : isExpiringSoon(certificate.expiryDate) ? 'expiring-soon' : ''}`}
              >
                <div className="certificate-header">
                  <h5>{certificate.certificateType}</h5>
                  {isExpired(certificate.expiryDate) && (
                    <span className="status-badge expired">EXPIRED</span>
                  )}
                  {isExpiringSoon(certificate.expiryDate) && !isExpired(certificate.expiryDate) && (
                    <span className="status-badge expiring-soon">EXPIRING SOON</span>
                  )}
                </div>
                
                <div className="certificate-details">
                  <p><strong>Number:</strong> {certificate.certificateNumber || 'N/A'}</p>
                  <p><strong>Issued:</strong> {certificate.dateIssued.toDate().toLocaleDateString()}</p>
                  <p><strong>Expires:</strong> {certificate.expiryDate.toDate().toLocaleDateString()}</p>
                  <p><strong>Authority:</strong> {certificate.issuingAuthority || 'N/A'}</p>
                  {certificate.remarks && <p><strong>Remarks:</strong> {certificate.remarks}</p>}
                </div>

                <div className="certificate-actions">
                  <button
                    onClick={() => handleEditCertificate(certificate)}
                    className="edit-btn"
                    disabled={loading}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteCertificate(certificate.id)}
                    className="delete-btn"
                    disabled={loading}
                  >
                    Delete
                  </button>
                  <a
                    href={certificate.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="view-btn"
                  >
                    View File
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OCR Results Display */}
      {ocrResults && (
        <div className="ocr-results">
          <h4>OCR Results</h4>
          <div className="ocr-info">
            <p><strong>Note:</strong> The following information was automatically extracted from your document. Please review and edit as needed.</p>
            <div className="ocr-fields">
              <p><strong>Certificate Type:</strong> {ocrResults.certificateType}</p>
              <p><strong>Date Issued:</strong> {ocrResults.dateIssued}</p>
              <p><strong>Expiry Date:</strong> {ocrResults.expiryDate}</p>
              <p><strong>Certificate Number:</strong> {ocrResults.certificateNumber}</p>
              <p><strong>Issuing Authority:</strong> {ocrResults.issuingAuthority}</p>
              <p><strong>Remarks:</strong> {ocrResults.remarks}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CertificateUpload;
