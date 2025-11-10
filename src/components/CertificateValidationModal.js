import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import certificateVerificationService from '../services/certificateVerificationService';
import '../styles/certificate-validation.css';

const CertificateValidationModal = ({ 
  certificate, 
  isOpen, 
  onClose, 
  onApprove, 
  onReject,
  currentUser,
  isReadOnly = false // New prop for read-only mode
}) => {
  const [verificationResults, setVerificationResults] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [manualChecks, setManualChecks] = useState({
    documentAuthenticity: null, // null = not checked, true = passed, false = failed
    issuingAuthority: null,
    certificateNumber: null,
    requiredFields: null,
    logicalDates: null
  });
  

  // Reset state when modal opens/closes or certificate changes
  useEffect(() => {
    if (isOpen && certificate) {
      console.log('🔍 Certificate Validation Modal opened:', {
        certificateType: certificate.certificateType,
        isReadOnly: isReadOnly,
        certificateId: certificate.id
      });
      
      setVerificationResults(null);
      setManualChecks({
        documentAuthenticity: null,
        issuingAuthority: null,
        certificateNumber: null,
        requiredFields: null,
        logicalDates: null
      });
    }
  }, [isOpen, certificate, isReadOnly]);

  // Auto-verification function
  const performAutoVerification = async () => {
    if (!certificate) {
      console.error('❌ No certificate provided for verification');
      toast.error('No certificate data available for verification');
      return;
    }
    
    console.log('🔍 Certificate data:', certificate);
    console.log('🔍 Certificate keys:', Object.keys(certificate));
    
    setIsVerifying(true);
    
    try {
      console.log('🔍 Starting auto verification for certificate:', certificate.certificateType);
      const results = await certificateVerificationService.performComprehensiveVerification(certificate);
      console.log('🔍 Verification results:', results);
      setVerificationResults(results);
      
      if (results.verificationStatus === 'FAILED') {
        toast.warning('Auto verification failed. Please check manually.');
      } else {
        toast.success(`Auto verification completed. Score: ${results.overallScore}%`);
      }

      // Auto-scroll to verification results after completion
      setTimeout(() => {
        const resultsElement = document.getElementById('verification-results-section');
        if (resultsElement) {
          resultsElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
          resultsElement.classList.add('highlight-flash');
          
          // Remove highlight after animation
          setTimeout(() => {
            resultsElement.classList.remove('highlight-flash');
          }, 2000);
        }
      }, 300); // Small delay to ensure results are rendered
    } catch (error) {
      console.error('❌ Auto verification error:', error);
      toast.error(`Auto verification failed: ${error.message}`);
    } finally {
      setIsVerifying(false);
    }
  };

  // Handle manual check changes - direct pass/fail selection
  const handleManualCheckChange = (checkName, value) => {
    setManualChecks(prev => ({
      ...prev,
      [checkName]: value
    }));
  };

  // Check if all manual checks are complete and passed
  const allManualChecksComplete = () => {
    return Object.values(manualChecks).every(check => check === true);
  };

  // Check if any manual checks have failed
  const hasFailedChecks = () => {
    return Object.values(manualChecks).some(check => check === false);
  };

  // Get manual check icon and class based on state
  const getCheckIcon = (value) => {
    if (value === true) return '✓'; // Passed
    if (value === false) return '✗'; // Failed
    return ''; // Not checked
  };

  const getCheckClass = (value) => {
    if (value === true) return 'check-passed';
    if (value === false) return 'check-failed';
    return 'check-unchecked';
  };

  // Calculate combined verification score
  const calculateCombinedScore = () => {
    if (!verificationResults) return null;
    
    // Check for failed manual checks first - this overrides everything
    const failedChecks = Object.values(manualChecks).filter(check => check === false).length;
    const passedChecks = Object.values(manualChecks).filter(check => check === true).length;
    const totalManualChecks = Object.keys(manualChecks).length;
    
    // If ANY check failed, return FAILED status with 0% score
    if (failedChecks > 0) {
      return {
        automaticScore: Math.round(verificationResults.overallScore || 0),
        manualScore: 0,
        combinedScore: 0,
        status: {
          level: 'FAILED',
          color: 'red',
          action: 'CANNOT_APPROVE',
          confidence: 'NONE',
          reasoning: `${failedChecks} manual check(s) failed - certificate must be rejected`,
          requiresReview: false,
          canAutoApprove: false
        }
      };
    }
    
    // If not all checks are completed, return INCOMPLETE
    if (passedChecks < totalManualChecks) {
      return {
        automaticScore: Math.round(verificationResults.overallScore || 0),
        manualScore: Math.round((passedChecks / totalManualChecks) * 100),
        combinedScore: 0,
        status: {
          level: 'INCOMPLETE',
          color: 'gray',
          action: 'PENDING_MANUAL_CHECKS',
          confidence: 'NONE',
          reasoning: `Complete all ${totalManualChecks} manual checks to proceed`,
          requiresReview: true,
          canAutoApprove: false
        }
      };
    }
    
    // All checks passed - calculate normal combined score
    const autoScore = verificationResults.overallScore || 0;
    const manualScore = 100; // All checks passed = 100%
    const combinedScore = (autoScore * 0.6) + (manualScore * 0.4);
    
    return {
      automaticScore: Math.round(autoScore),
      manualScore: 100,
      combinedScore: Math.round(combinedScore),
      status: getCombinedStatus(combinedScore, manualChecks)
    };
  };

  // Smart approval logic with different thresholds
  const getSmartApprovalAction = () => {
    if (!verificationResults) return null;
    
    const autoScore = verificationResults.overallScore || 0;
    const manualScore = (Object.values(manualChecks).filter(Boolean).length / 5) * 100;
    const score = (autoScore * 0.6) + (manualScore * 0.4);
    const allManualComplete = allManualChecksComplete();
    
    // Risk assessment based on certificate data
    const riskLevel = assessCertificateRisk();
    
    return {
      action: determineApprovalAction(score, allManualComplete, riskLevel),
      confidence: getConfidenceLevel(score, riskLevel),
      reasoning: getApprovalReasoning(score, riskLevel),
      requiresReview: score < 70 || riskLevel === 'HIGH',
      canAutoApprove: score >= 85 && allManualComplete && riskLevel === 'LOW'
    };
  };

  // Assess certificate risk level
  const assessCertificateRisk = () => {
    let riskScore = 0;
    
    // Check expiry status
    if (certificate?.expiryDate) {
      const expiryDate = new Date(certificate.expiryDate);
      const today = new Date();
      const daysUntilExpiry = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
      
      if (daysUntilExpiry < 30) riskScore += 3; // Expires soon
      else if (daysUntilExpiry < 90) riskScore += 2; // Expires in 3 months
      else if (daysUntilExpiry < 365) riskScore += 1; // Expires within year
    }
    
    // Check authority recognition
    const recognizedAuthorities = [
      'MARINA', 'PCG', 'BUREAU OF CUSTOMS', 'PHILIPPINE COAST GUARD',
      'MARITIME INDUSTRY AUTHORITY', 'DEPARTMENT OF TRANSPORTATION'
    ];
    
    const authority = certificate?.issuingAuthority?.toUpperCase();
    if (!authority || !recognizedAuthorities.some(auth => authority.includes(auth))) {
      riskScore += 2; // Unknown authority
    }
    
    // Check certificate type complexity
    const complexTypes = ['SAFETY MANAGEMENT CERTIFICATE', 'INTERNATIONAL SHIP SECURITY CERTIFICATE'];
    const certType = certificate?.certificateType?.toUpperCase();
    if (certType && complexTypes.some(type => certType.includes(type))) {
      riskScore += 1; // Complex certificate type
    }
    
    // Determine risk level
    if (riskScore >= 4) return 'HIGH';
    if (riskScore >= 2) return 'MEDIUM';
    return 'LOW';
  };

  // Determine approval action based on score and risk
  const determineApprovalAction = (score, allManualComplete, riskLevel) => {
    if (!allManualComplete) return 'PENDING_MANUAL_CHECKS';
    
    if (score >= 90 && riskLevel === 'LOW') return 'AUTO_APPROVE';
    if (score >= 85 && riskLevel === 'LOW') return 'RECOMMEND_APPROVE';
    if (score >= 80 && riskLevel === 'MEDIUM') return 'APPROVE_WITH_REVIEW';
    if (score >= 70 && riskLevel === 'LOW') return 'APPROVE';
    if (score >= 60) return 'REQUIRES_REVIEW';
    
    return 'RECOMMEND_REJECT';
  };

  // Get confidence level for the approval decision
  const getConfidenceLevel = (score, riskLevel) => {
    if (score >= 90 && riskLevel === 'LOW') return 'VERY_HIGH';
    if (score >= 80 && riskLevel === 'LOW') return 'HIGH';
    if (score >= 70 && riskLevel === 'MEDIUM') return 'MEDIUM';
    if (score >= 60) return 'LOW';
    return 'VERY_LOW';
  };

  // Get reasoning for the approval decision
  const getApprovalReasoning = (score, riskLevel) => {
    const reasons = [];
    
    if (score >= 85) reasons.push('High verification score');
    if (riskLevel === 'LOW') reasons.push('Low risk certificate');
    if (riskLevel === 'HIGH') reasons.push('High risk certificate requires extra review');
    if (score < 70) reasons.push('Low verification score');
    
    return reasons.join(', ');
  };

  // Get combined verification status (updated for smart approval)
  const getCombinedStatus = (combinedScore, manualChecks) => {
    if (!verificationResults) {
      return { level: 'INCOMPLETE', color: 'gray', action: 'PENDING' };
    }
    
    const autoScore = verificationResults.overallScore || 0;
    const manualScore = (Object.values(manualChecks).filter(Boolean).length / 5) * 100;
    const weightedScore = (autoScore * 0.6) + (manualScore * 0.4);
    const allManualComplete = Object.values(manualChecks).every(Boolean);
    
    // Risk assessment
    const riskLevel = assessCertificateRisk();
    
    // Determine action based on score and risk
    let action;
    if (!allManualComplete) {
      action = 'PENDING_MANUAL_CHECKS';
    } else if (weightedScore >= 90 && riskLevel === 'LOW') {
      action = 'AUTO_APPROVE';
    } else if (weightedScore >= 85 && riskLevel === 'LOW') {
      action = 'RECOMMEND_APPROVE';
    } else if (weightedScore >= 80 && riskLevel === 'MEDIUM') {
      action = 'APPROVE_WITH_REVIEW';
    } else if (weightedScore >= 70 && riskLevel === 'LOW') {
      action = 'APPROVE';
    } else if (weightedScore >= 60) {
      action = 'REQUIRES_REVIEW';
    } else {
      action = 'RECOMMEND_REJECT';
    }
    
    const actionMap = {
      'AUTO_APPROVE': { level: 'EXCELLENT', color: 'green' },
      'RECOMMEND_APPROVE': { level: 'EXCELLENT', color: 'green' },
      'APPROVE_WITH_REVIEW': { level: 'GOOD', color: 'blue' },
      'APPROVE': { level: 'GOOD', color: 'blue' },
      'REQUIRES_REVIEW': { level: 'ACCEPTABLE', color: 'orange' },
      'RECOMMEND_REJECT': { level: 'POOR', color: 'red' },
      'PENDING_MANUAL_CHECKS': { level: 'INCOMPLETE', color: 'gray' }
    };
    
    // Get confidence level
    let confidence;
    if (weightedScore >= 90 && riskLevel === 'LOW') confidence = 'VERY_HIGH';
    else if (weightedScore >= 80 && riskLevel === 'LOW') confidence = 'HIGH';
    else if (weightedScore >= 70 && riskLevel === 'MEDIUM') confidence = 'MEDIUM';
    else if (weightedScore >= 60) confidence = 'LOW';
    else confidence = 'VERY_LOW';
    
    // Get reasoning
    const reasons = [];
    if (weightedScore >= 85) reasons.push('High verification score');
    if (riskLevel === 'LOW') reasons.push('Low risk certificate');
    if (riskLevel === 'HIGH') reasons.push('High risk certificate requires extra review');
    if (weightedScore < 70) reasons.push('Low verification score');
    
    return {
      ...actionMap[action],
      action: action,
      confidence: confidence,
      reasoning: reasons.join(', '),
      requiresReview: weightedScore < 70 || riskLevel === 'HIGH',
      canAutoApprove: weightedScore >= 85 && allManualComplete && riskLevel === 'LOW'
    };
  };

  // Get certificate status
  const getCertificateStatus = (cert) => {
    if (!cert.expiryDate) return 'NO EXPIRY';
    
    const today = new Date();
    const expiry = new Date(cert.expiryDate);
    const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    
    if (daysUntilExpiry < 0) return 'EXPIRED';
    if (daysUntilExpiry <= 30) return 'EXPIRING SOON';
    return 'VALID';
  };

  // Get certificate file URL (try multiple possible sources)
  const getCertificateFileUrl = () => {
    let fileUrl = certificate.fileUrl || 
                  certificate.url || 
                  certificate.scannedFileUrl ||
                  certificate.file?.url || 
                  certificate.file?.file?.url ||
                  certificate.cloudinaryUrl || 
                  certificate.downloadURL ||
                  certificate.file?.downloadURL ||
                  certificate.uploadUrl ||
                  certificate.documentUrl ||
                  certificate.attachmentUrl ||
                  certificate.certificateUrl ||
                  certificate.docUrl ||
                  certificate.imageUrl ||
                  certificate.pdfUrl ||
                  certificate.document?.url ||
                  certificate.attachment?.url ||
                  certificate.upload?.url ||
                  certificate.certificate?.url ||
                  certificate.certificateFile?.url ||
                  certificate.certificateDocument?.url;

    // Handle File objects (like scannedFile) by creating object URLs
    if (!fileUrl && certificate.scannedFile && typeof certificate.scannedFile === 'object' && certificate.scannedFile.constructor === File) {
      fileUrl = URL.createObjectURL(certificate.scannedFile);
    }

    return fileUrl;
  };

  const fileUrl = getCertificateFileUrl();

  // Render certificate preview
  const renderCertificatePreview = () => {

    console.log('🔍 Certificate file URL search:', {
      certificate: certificate,
      foundUrl: fileUrl,
      allPossibleUrls: {
        fileUrl: certificate.fileUrl,
        url: certificate.url,
        scannedFileUrl: certificate.scannedFileUrl,
        'file.url': certificate.file?.url,
        'file.file.url': certificate.file?.file?.url,
        cloudinaryUrl: certificate.cloudinaryUrl,
        downloadURL: certificate.downloadURL,
        'file.downloadURL': certificate.file?.downloadURL,
        uploadUrl: certificate.uploadUrl,
        documentUrl: certificate.documentUrl,
        attachmentUrl: certificate.attachmentUrl,
        certificateUrl: certificate.certificateUrl,
        docUrl: certificate.docUrl,
        imageUrl: certificate.imageUrl,
        pdfUrl: certificate.pdfUrl,
        'document.url': certificate.document?.url,
        'attachment.url': certificate.attachment?.url,
        'upload.url': certificate.upload?.url,
        'certificate.url': certificate.certificate?.url,
        'certificateFile.url': certificate.certificateFile?.url,
        'certificateDocument.url': certificate.certificateDocument?.url
      }
    });

    if (!fileUrl) {
      return (
        <div className="certificate-placeholder">
          <div className="placeholder-icon">📄</div>
          <p>No certificate file available</p>
          <div className="debug-info">
            <details>
              <summary>Debug: Certificate Data</summary>
              <pre>{JSON.stringify(certificate, null, 2)}</pre>
            </details>
          </div>
        </div>
      );
    }

    // Handle blob URLs - they might be images even without file extension
    const isBlobUrl = fileUrl.startsWith('blob:');
    let fileExtension = '';
    
    if (isBlobUrl) {
      // For blob URLs, try to determine if it's an image based on certificate data
      const fileName = certificate.scannedFileName || certificate.fileName || certificate.name || '';
      fileExtension = fileName.split('.').pop().toLowerCase();
      
      // If no extension found in filename, assume it might be an image if it came from scanning
      if (!fileExtension && (certificate.scannedFile || certificate.scannedFileUrl)) {
        fileExtension = 'png'; // Default to PNG for scanned images
      }
    } else {
      fileExtension = fileUrl.split('.').pop().toLowerCase();
    }
    
    console.log('🔍 File type detection:', {
      fileUrl,
      isBlobUrl,
      fileName: certificate.scannedFileName || certificate.fileName || certificate.name,
      detectedExtension: fileExtension,
      certificateType: certificate.certificateType,
      scannedFile: certificate.scannedFile,
      scannedFileUrl: certificate.scannedFileUrl,
      scannedFileName: certificate.scannedFileName,
      foundInArray: certificate.foundInArray,
      cloudinaryUrl: certificate.cloudinaryUrl,
      isCloudinaryUrl: fileUrl?.includes('cloudinary')
    });
    
    // Check if it's a Cloudinary URL (these are usually images)
    const isCloudinaryUrl = fileUrl?.includes('cloudinary');
    
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(fileExtension) || isBlobUrl || isCloudinaryUrl) {
      return (
        <div className="certificate-preview">
          <img 
            src={fileUrl} 
            alt="Certificate" 
            className="certificate-image"
            onError={(e) => {
              e.target.style.display = 'none';
              e.target.nextSibling.style.display = 'block';
            }}
          />
          <div className="image-error" style={{ display: 'none' }}>
            <p>Unable to load image</p>
          </div>
        </div>
      );
    } else if (fileExtension === 'pdf') {
      return (
        <div className="certificate-preview">
          <iframe 
            src={fileUrl} 
            width="100%" 
            height="400px"
            title="Certificate Preview"
            className="certificate-pdf"
          />
        </div>
      );
    } else {
      return (
        <div className="certificate-placeholder">
          <div className="placeholder-icon">📎</div>
          <p>File type: {isBlobUrl ? 'BLOB URL' : fileExtension.toUpperCase()}</p>
          <p>This file type cannot be previewed directly.</p>
          {isBlobUrl && (
            <div className="blob-url-info">
              <p><strong>Note:</strong> This is a blob URL from scanned document.</p>
              <p>Use "View Full Document" button to open the file.</p>
            </div>
          )}
        </div>
      );
    }
  };

  // Handle approval with smart logic
  const handleApproval = () => {
    if (!allManualChecksComplete()) {
      toast.warning('Please complete all manual verification checks before approving.');
      return;
    }

    const combinedScore = calculateCombinedScore();
    const smartAction = getSmartApprovalAction();
    
    // Check if this qualifies for auto-approval
    if (smartAction?.canAutoApprove) {
      const confirmAutoApprove = window.confirm(
        `This certificate qualifies for auto-approval!\n\n` +
        `Combined Score: ${combinedScore?.combinedScore}%\n` +
        `Confidence: ${smartAction.confidence}\n` +
        `Risk Level: ${assessCertificateRisk()}\n\n` +
        `Do you want to proceed with auto-approval?`
      );
      
      if (!confirmAutoApprove) return;
    }

    const approvalData = {
      verificationResults,
      manualChecks,
      combinedScore: combinedScore?.combinedScore,
      smartApproval: smartAction,
      riskLevel: assessCertificateRisk(),
      verifiedBy: currentUser?.uid || 'unknown',
      verifiedAt: new Date().toISOString(),
      submissionId: certificate.submissionId || certificate.vesselId,
      certificateType: certificate.certificateType
    };

    console.log('🚀 Calling onApprove with:', {
      certificateId: certificate.id,
      approvalData: approvalData,
      certificate: certificate
    });
    
    onApprove(certificate.id, approvalData);
  };

  // Handle rejection
  const handleRejection = () => {
    const reason = prompt('Please provide a reason for rejection:');
    if (reason && reason.trim()) {
      onReject(certificate.id, reason.trim());
    }
  };

  // Download certificate
  const downloadCertificate = () => {
    if (fileUrl) {
      const link = document.createElement('a');
      link.href = fileUrl;
      const fileExtension = fileUrl.split('.').pop().toLowerCase();
      link.download = `${certificate.certificateType}_${certificate.certificateNumber || 'certificate'}.${fileExtension}`;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  if (!isOpen || !certificate) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content certificate-validation-modal" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="header-info">
            <h2>Certificate Validation</h2>
            <p className="subtitle">{certificate.certificateType}</p>
            {isReadOnly && (
              <div className={`read-only-indicator ${
                certificate?.status === 'REJECTED' || certificate?.status === 'invalid' ? 'rejected' :
                certificate?.status === 'APPROVED' || certificate?.status === 'verified' ? 'approved' : ''
              }`}>
                <span className="read-only-badge">
                  {certificate?.status === 'REJECTED' || certificate?.status === 'invalid' ? '❌ REJECTED' :
                   certificate?.status === 'APPROVED' || certificate?.status === 'verified' ? '✅ APPROVED' : '📋 PROCESSED'}
                </span>
                <span className="read-only-text">
                  {(() => {
                    // Check if this certificate has been processed
                    if (certificate?.status === 'REJECTED' || certificate?.status === 'invalid') {
                      return 'This certificate has been rejected';
                    } else if (certificate?.status === 'APPROVED' || certificate?.status === 'verified') {
                      return 'This certificate has already been approved';
                    }
                    return 'This certificate has already been processed';
                  })()}
                </span>
              </div>
            )}
          </div>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        {/* Modal Body */}
        <div className="modal-body">
          <div className="validation-grid">
            {/* Certificate Information */}
            <div className="certificate-info-section">
              <h3>Certificate Information</h3>
              <div className="info-grid">
                <div className="info-item primary">
                  <label>Certificate Type:</label>
                  <span className="cert-type">{certificate.certificateType}</span>
                </div>
                <div className="info-item">
                  <label>Certificate Number:</label>
                  <span className="cert-number">{certificate.certificateNumber || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <label>Issuing Authority:</label>
                  <span className="issuing-auth">{certificate.issuingAuthority || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <label>Date Issued:</label>
                  <span className="date-issued">{certificate.dateIssued}</span>
                </div>
                <div className="info-item">
                  <label>Expiry Date:</label>
                  <span className={`expiry-date ${certificate.expiryDate ? 'has-expiry' : 'no-expiry'}`}>
                    {certificate.expiryDate || 'No expiry'}
                  </span>
                </div>
                <div className="info-item">
                  <label>Status:</label>
                  <span className={`status ${getCertificateStatus(certificate).toLowerCase().replace(' ', '-')}`}>
                    {getCertificateStatus(certificate)}
                  </span>
                </div>
                
                {/* Critical Certificate Information for Authenticity Verification */}
                {certificate.certificateHolder && (
                  <div className="info-item critical-info">
                    <label>Certificate Holder:</label>
                    <span className="certificate-holder">{certificate.certificateHolder}</span>
                  </div>
                )}
                
                {certificate.authorizedVesselsService && (
                  <div className="info-item critical-info">
                    <label>Authorized Vessels & Service:</label>
                    <span className="authorized-service">{certificate.authorizedVesselsService}</span>
                  </div>
                )}
                
                {certificate.legalBasis && (
                  <div className="info-item critical-info">
                    <label>Legal Basis:</label>
                    <span className="legal-basis">{certificate.legalBasis}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Certificate Document */}
            <div className="certificate-document-section">
              <h3>Certificate Document</h3>
              {renderCertificatePreview()}
              <div className="document-actions">
                <button 
                  onClick={() => window.open(fileUrl, '_blank')}
                  className="action-btn view-btn"
                  disabled={!fileUrl}
                >
                  View Full Document
                </button>
                <button 
                  onClick={downloadCertificate}
                  className="action-btn download-btn"
                  disabled={!fileUrl}
                >
                  Download
                </button>
              </div>
            </div>

            {/* Verification Section */}
            <div className="verification-section">
              {/* Auto Verification */}
              <div className="auto-verification">
                <h4>Automatic Verification</h4>
                <button 
                  onClick={performAutoVerification} 
                  className="verify-btn"
                  disabled={isVerifying || isReadOnly}
                >
                  {isVerifying ? 'Verifying...' : isReadOnly ? 'Already Verified' : 'Run Auto Verification'}
                </button>
                
                {verificationResults && (
                  <div 
                    id="verification-results-section" 
                    className="verification-results"
                  >
                    <div className="overall-score">
                      <span className="score-label">Overall Score:</span>
                      <span className={`score-value ${verificationResults.overallScore >= 80 ? 'good' : verificationResults.overallScore >= 60 ? 'fair' : 'poor'}`}>
                        {verificationResults.overallScore}%
                      </span>
                      <span className="status-badge">{verificationResults.verificationStatus}</span>
                    </div>
                    
                    <div className="result-items">
                      <div className={`result-item ${verificationResults.documentIntegrity ? 'pass' : 'fail'}`}>
                        <span className="icon">{verificationResults.documentIntegrity ? '✓' : '✗'}</span>
                        Document Integrity: {verificationResults.documentIntegrity ? 'PASS' : 'FAIL'}
                      </div>
                      <div className={`result-item ${verificationResults.expiryStatus === 'VALID' ? 'pass' : 'fail'}`}>
                        <span className="icon">{verificationResults.expiryStatus === 'VALID' ? '✓' : '✗'}</span>
                        Expiry Status: {verificationResults.expiryStatus}
                      </div>
                      <div className={`result-item ${verificationResults.formatValidation ? 'pass' : 'fail'}`}>
                        <span className="icon">{verificationResults.formatValidation ? '✓' : '✗'}</span>
                        Format Validation: {verificationResults.formatValidation ? 'PASS' : 'FAIL'}
                      </div>
                      <div className={`result-item ${verificationResults.authorityVerification ? 'pass' : 'fail'}`}>
                        <span className="icon">{verificationResults.authorityVerification ? '✓' : '✗'}</span>
                        Authority Verification: {verificationResults.authorityVerification ? 'PASS' : 'FAIL'}
                      </div>
                      <div className={`result-item ${verificationResults.dateLogic ? 'pass' : 'fail'}`}>
                        <span className="icon">{verificationResults.dateLogic ? '✓' : '✗'}</span>
                        Date Logic: {verificationResults.dateLogic ? 'PASS' : 'FAIL'}
                      </div>
                      {verificationResults.ocrVerification && (
                        <div className={`result-item ${verificationResults.ocrVerification.overallConfidence >= 70 ? 'pass' : 'fail'}`}>
                          <span className="icon">{verificationResults.ocrVerification.overallConfidence >= 70 ? '✓' : '✗'}</span>
                          OCR Verification: {verificationResults.ocrVerification.overallConfidence}%
                        </div>
                      )}
                    </div>
                    
                    {/* Enhanced Combined Scoring Display */}
                    {(() => {
                      const combinedScore = calculateCombinedScore();
                      if (!combinedScore) return null;
                      
                      return (
                        <div className="combined-scoring">
                          <h5>📊 Combined Verification Score</h5>
                          <div className="score-breakdown">
                            <div className="score-item">
                              <span className="label">Automatic:</span>
                              <span className="value">{combinedScore.automaticScore}%</span>
                            </div>
                            <div className="score-item">
                              <span className="label">Manual:</span>
                              <span className="value">{combinedScore.manualScore}%</span>
                            </div>
                            <div className="score-item combined">
                              <span className="label">Combined:</span>
                              <span className={`value ${combinedScore.status.color}`}>
                                {combinedScore.combinedScore}%
                              </span>
                              <span className={`status-badge ${combinedScore.status.color}`}>
                                {combinedScore.status.level}
                              </span>
                            </div>
                          </div>
                          <div className="recommendation">
                            <span className="recommendation-label">Recommendation:</span>
                            <span className={`recommendation-action ${combinedScore.status.color}`}>
                              {combinedScore.status.action.replace('_', ' ')}
                            </span>
                          </div>
                          
                          {/* Smart Approval Details */}
                          {combinedScore.status.confidence && (
                            <div className="smart-approval-details">
                              <div className="approval-info">
                                <div className="confidence-level">
                                  <span className="label">Confidence:</span>
                                  <span className={`value ${combinedScore.status.confidence.toLowerCase().replace('_', '-')}`}>
                                    {combinedScore.status.confidence.replace('_', ' ')}
                                  </span>
                                </div>
                                <div className="risk-assessment">
                                  <span className="label">Risk Level:</span>
                                  <span className={`value ${assessCertificateRisk().toLowerCase()}`}>
                                    {assessCertificateRisk()}
                                  </span>
                                </div>
                              </div>
                              {combinedScore.status.reasoning && (
                                <div className="reasoning">
                                  <span className="label">Reasoning:</span>
                                  <span className="value">{combinedScore.status.reasoning}</span>
                                </div>
                              )}
                              {combinedScore.status.canAutoApprove && (
                                <div className="auto-approval-notice">
                                  <span className="icon">🤖</span>
                                  <span className="text">This certificate qualifies for auto-approval</span>
                                </div>
                              )}
                              {combinedScore.status.requiresReview && (
                                <div className="review-notice">
                                  <span className="icon">⚠️</span>
                                  <span className="text">This certificate requires additional review</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Manual Verification Checklist */}
              <div className="manual-verification">
                <h4>Manual Verification Checklist</h4>
                {isReadOnly && (
                  <div className="read-only-info">
                    <p className="info-text">
                      {(() => {
                        if (certificate?.status === 'REJECTED' || certificate?.status === 'invalid') {
                          return '❌ This certificate has been rejected and cannot be approved.';
                        } else if (certificate?.status === 'APPROVED' || certificate?.status === 'verified') {
                          return '✓ This certificate has already been manually verified and approved. All manual checks were completed during the original review process.';
                        }
                        return '📋 This certificate has already been processed.';
                      })()}
                    </p>
                  </div>
                )}
                <div className="checklist">
                  <div className={`check-item ${getCheckClass(manualChecks.documentAuthenticity)}`}>
                    <span className="check-label">
                      Document appears to be genuine (no signs of tampering)
                    </span>
                    <div className="check-buttons">
                      <button
                        className={`check-btn pass-btn ${manualChecks.documentAuthenticity === true ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('documentAuthenticity', true)}
                        disabled={isReadOnly}
                        title="Mark as Passed"
                      >
                        ✓ Pass
                      </button>
                      <button
                        className={`check-btn fail-btn ${manualChecks.documentAuthenticity === false ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('documentAuthenticity', false)}
                        disabled={isReadOnly}
                        title="Mark as Failed"
                      >
                        ✗ Fail
                      </button>
                    </div>
                  </div>
                  <div className={`check-item ${getCheckClass(manualChecks.issuingAuthority)}`}>
                    <span className="check-label">
                      Issuing authority is legitimate and recognized
                    </span>
                    <div className="check-buttons">
                      <button
                        className={`check-btn pass-btn ${manualChecks.issuingAuthority === true ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('issuingAuthority', true)}
                        disabled={isReadOnly}
                        title="Mark as Passed"
                      >
                        ✓ Pass
                      </button>
                      <button
                        className={`check-btn fail-btn ${manualChecks.issuingAuthority === false ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('issuingAuthority', false)}
                        disabled={isReadOnly}
                        title="Mark as Failed"
                      >
                        ✗ Fail
                      </button>
                    </div>
                  </div>
                  <div className={`check-item ${getCheckClass(manualChecks.certificateNumber)}`}>
                    <span className="check-label">
                      Certificate number format matches authority standards
                    </span>
                    <div className="check-buttons">
                      <button
                        className={`check-btn pass-btn ${manualChecks.certificateNumber === true ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('certificateNumber', true)}
                        disabled={isReadOnly}
                        title="Mark as Passed"
                      >
                        ✓ Pass
                      </button>
                      <button
                        className={`check-btn fail-btn ${manualChecks.certificateNumber === false ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('certificateNumber', false)}
                        disabled={isReadOnly}
                        title="Mark as Failed"
                      >
                        ✗ Fail
                      </button>
                    </div>
                  </div>
                  <div className={`check-item ${getCheckClass(manualChecks.requiredFields)}`}>
                    <span className="check-label">
                      All required fields are properly filled
                    </span>
                    <div className="check-buttons">
                      <button
                        className={`check-btn pass-btn ${manualChecks.requiredFields === true ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('requiredFields', true)}
                        disabled={isReadOnly}
                        title="Mark as Passed"
                      >
                        ✓ Pass
                      </button>
                      <button
                        className={`check-btn fail-btn ${manualChecks.requiredFields === false ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('requiredFields', false)}
                        disabled={isReadOnly}
                        title="Mark as Failed"
                      >
                        ✗ Fail
                      </button>
                    </div>
                  </div>
                  <div className={`check-item ${getCheckClass(manualChecks.logicalDates)}`}>
                    <span className="check-label">
                      Dates are logical (issue date before expiry)
                    </span>
                    <div className="check-buttons">
                      <button
                        className={`check-btn pass-btn ${manualChecks.logicalDates === true ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('logicalDates', true)}
                        disabled={isReadOnly}
                        title="Mark as Passed"
                      >
                        ✓ Pass
                      </button>
                      <button
                        className={`check-btn fail-btn ${manualChecks.logicalDates === false ? 'active' : ''}`}
                        onClick={() => handleManualCheckChange('logicalDates', false)}
                        disabled={isReadOnly}
                        title="Mark as Failed"
                      >
                        ✗ Fail
                      </button>
                    </div>
                  </div>
                </div>
                
                <div className="checklist-progress">
                  <span>Manual verification: </span>
                  <span className="progress-text">
                    <span className="passed-count">✓ {Object.values(manualChecks).filter(v => v === true).length}</span>
                    {' '}
                    <span className="failed-count">✗ {Object.values(manualChecks).filter(v => v === false).length}</span>
                    {' '}
                    <span className="total-count">/ {Object.keys(manualChecks).length}</span>
                  </span>
                </div>
                
                {hasFailedChecks() && (
                  <div className="failed-checks-warning">
                    <i className="fas fa-exclamation-triangle"></i>
                    <span>Some checks have failed. Certificate cannot be approved with failed checks.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-footer">
          {!isReadOnly && (
            <button 
              onClick={handleRejection}
              className="reject-btn"
            >
              Reject Certificate
            </button>
          )}
          <button 
            onClick={handleApproval}
            className={`approve-btn ${
              isReadOnly ? (
                certificate?.status === 'REJECTED' || certificate?.status === 'invalid' ? 'rejected-status' :
                certificate?.status === 'APPROVED' || certificate?.status === 'verified' ? 'approved-status' : 'disabled-status'
              ) : ''
            }`}
            disabled={!allManualChecksComplete() || isReadOnly}
            style={{
              opacity: allManualChecksComplete() && !isReadOnly ? 1 : 0.5,
              cursor: allManualChecksComplete() && !isReadOnly ? 'pointer' : 'not-allowed'
            }}
          >
            {isReadOnly ? (() => {
              // Show appropriate status based on certificate state
              if (certificate?.status === 'REJECTED' || certificate?.status === 'invalid') {
                return '❌ Certificate Rejected';
              } else if (certificate?.status === 'APPROVED' || certificate?.status === 'verified') {
                return '✅ Certificate Approved';
              }
              return '📋 Certificate Processed';
            })() : (() => {
              const combinedScore = calculateCombinedScore();
              if (!combinedScore) return 'Approve Certificate';
              
              const actionMap = {
                'AUTO_APPROVE': '🤖 Auto-Approve Certificate',
                'RECOMMEND_APPROVE': '✅ Recommend Approval',
                'APPROVE_WITH_REVIEW': '✓ Approve with Review',
                'APPROVE': '✓ Approve Certificate',
                'REQUIRES_REVIEW': '⚠ Review Required',
                'RECOMMEND_REJECT': '❌ Recommend Rejection',
                'CANNOT_APPROVE': '❌ Cannot Approve - Failed Checks',
                'PENDING_MANUAL_CHECKS': '⏳ Complete Manual Checks'
              };
              
              return actionMap[combinedScore.status.action] || 'Approve Certificate';
            })()}
          </button>
        </div>
      </div>
      
    </div>
  );
};

export default CertificateValidationModal;
