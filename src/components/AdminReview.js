import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { auth, db } from '../firebase';
import { collection, query, orderBy, getDocs, updateDoc, doc, addDoc, getDoc } from 'firebase/firestore';
import CertificateValidationModal from './CertificateValidationModal';
import VerificationGuidelines from './VerificationGuidelines';
import certificateVerificationService from '../services/certificateVerificationService';
import { calculateTimeUntilExpiry, formatExpiryDisplay } from '../utils/expiryUtils';
import loggingService from '../services/loggingService';
import { vesselNotificationService } from '../services/vesselNotificationService';
import documentReviewService from '../services/documentReviewService'; // ⭐ NEW - Document notifications
import archiveService from '../services/archiveService'; // Archive declined vessels
import '../styles/admin-review.css';
import '../styles/review-modal.css';
import '../styles/certificate-validation.css';

const AdminReview = () => {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [reviewComments, setReviewComments] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // all, pending, approved, declined
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // newest, oldest, name
  const [lastVerifiedCertificate, setLastVerifiedCertificate] = useState(null); // Track last verified cert for scrolling
  const [showCertificateViewer, setShowCertificateViewer] = useState(false);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [certificateValidation, setCertificateValidation] = useState({});
  const [showEnhancedValidation, setShowEnhancedValidation] = useState(false);
  const [verificationHistory, setVerificationHistory] = useState([]);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [userEmail, setUserEmail] = useState(null);

  const getCertificateFileUrl = (certificate) => {
    if (!certificate) return null;

    const possibleKeys = [
      'file',
      'url',
      'fileUrl',
      'fileURL',
      'downloadURL',
      'certificateFileUrl',
      'certificateUrl',
      'cloudinaryUrl',
      'documentUrl',
      'docUrl',
      'attachmentUrl',
      'scannedFileUrl',
      'pdfUrl',
      'imageUrl',
      'secure_url',
      'secureUrl'
    ];

    for (const key of possibleKeys) {
      const value = certificate[key];

      if (!value) continue;

      if (typeof value === 'string' && value.trim() !== '') {
        return value;
      }

      if (key === 'file' && typeof value === 'object') {
        if (typeof value.url === 'string' && value.url.trim() !== '') {
          return value.url;
        }
        if (typeof value.downloadURL === 'string' && value.downloadURL.trim() !== '') {
          return value.downloadURL;
        }
      }
    }

    if (Array.isArray(certificate.files)) {
      for (const fileEntry of certificate.files) {
        if (fileEntry?.url) {
          return fileEntry.url;
        }
        if (fileEntry?.downloadURL) {
          return fileEntry.downloadURL;
        }
      }
    }

    return null;
  };

  useEffect(() => {
    fetchSubmissions();
  }, [user]);

  // Function to fetch user email from userId
  const fetchUserEmail = async (userId) => {
    if (!userId) return null;
    
    try {
      // First try to get from 'client' collection
      const clientDoc = await getDoc(doc(db, 'client', userId));
      if (clientDoc.exists()) {
        return clientDoc.data().email;
      }
      
      // If not found in client collection, try 'users' collection
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        return userDoc.data().email;
      }
      
      return null;
    } catch (error) {
      console.error('Error fetching user email:', error);
      return null;
    }
  };

  // Fetch user email when a submission is selected
  useEffect(() => {
    if (selectedSubmission && selectedSubmission.userId) {
      fetchUserEmail(selectedSubmission.userId).then(email => {
        setUserEmail(email);
      });
    } else {
      setUserEmail(null);
    }
  }, [selectedSubmission]);

  // Handle notification navigation with vessel highlighting
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const vesselId = urlParams.get('vessel');
    const highlight = urlParams.get('highlight');
    const notificationId = urlParams.get('notification');

    if (vesselId && highlight === 'true' && submissions.length > 0) {
      console.log(`🎯 Notification navigation: Highlighting vessel ${vesselId}`);
      
      // Wait for submissions to load, then highlight the vessel
      setTimeout(() => {
        const vesselElement = document.querySelector(`[data-vessel-id="${vesselId}"]`);
        if (vesselElement) {
          console.log(`✅ Found vessel element for ${vesselId}, scrolling and highlighting`);
          
          // Scroll to the vessel
          vesselElement.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
          
          // Add highlight animation
          vesselElement.classList.add('notification-highlight');
          setTimeout(() => {
            vesselElement.classList.remove('notification-highlight');
          }, 3000);
          
          // Clean up URL parameters after highlighting
          setTimeout(() => {
            const newUrl = window.location.pathname;
            window.history.replaceState({}, document.title, newUrl);
          }, 1000);
        } else {
          console.warn(`⚠️ Vessel element not found for ID: ${vesselId}`);
        }
      }, 1000);
    }
  }, [submissions]);

  // Auto-scroll to last verified certificate after refresh
  useEffect(() => {
    if (lastVerifiedCertificate && submissions.length > 0) {
      setTimeout(() => {
        const certElement = document.getElementById(`cert-${lastVerifiedCertificate.submissionId}-${lastVerifiedCertificate.certificateId}`);
        if (certElement) {
          certElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          certElement.classList.add('highlight-flash');
          
          // Remove highlight after animation
          setTimeout(() => {
            certElement.classList.remove('highlight-flash');
            setLastVerifiedCertificate(null); // Clear after scrolling
          }, 2000);
        }
      }, 500); // Small delay to ensure DOM is ready
    }
  }, [submissions, lastVerifiedCertificate]);

  // Check for vessel parameter in URL and auto-select vessel
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const vesselId = urlParams.get('vessel');
    
    if (vesselId && submissions.length > 0) {
      const targetSubmission = submissions.find(s => s.id === vesselId);
      if (targetSubmission) {
        setSelectedSubmission(targetSubmission);
        // Clear URL parameter to avoid auto-selecting again
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [submissions]);

  const fetchSubmissions = async () => {
    try {
      setLoading(true);
      // Fetch all vessel submissions ordered by submission date
      const vesselsQuery = query(
        collection(db, 'vessels'), 
        orderBy('submittedAt', 'desc')
      );
      const vesselsSnapshot = await getDocs(vesselsQuery);
      
      // Get archived vessels to check which ones are archived
      const archivedSnapshot = await getDocs(collection(db, 'archivedVessels'));
      const archivedVesselIds = new Set();
      
      archivedSnapshot.docs.forEach(doc => {
        const data = doc.data();
        if (data.status === 'archived' && data.originalEntityId) {
          archivedVesselIds.add(data.originalEntityId);
        }
      });
      
      console.log('📊 AdminReview - Archived vessel IDs:', Array.from(archivedVesselIds));
      
      const submissionsData = [];
      vesselsSnapshot.forEach((doc) => {
        const vessel = doc.data();
        
        // Skip archived vessels
        if (archivedVesselIds.has(doc.id) || vessel.isSoftDeleted) {
          console.log(`🚫 AdminReview - Filtering out archived vessel: ${vessel.vesselName} (${doc.id})`);
          return;
        }
        
        submissionsData.push({
          id: doc.id,
          ...vessel
        });
      });
      
      setSubmissions(submissionsData);
    } catch (error) {
      console.error('Error fetching submissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (submissionId, newStatus) => {
    try {
      console.log('Updating submission:', submissionId, 'to status:', newStatus);
      
      const currentTimestamp = new Date().toISOString();
      const updateData = {
        submissionStatus: newStatus,
        reviewedAt: currentTimestamp,
        reviewedBy: user?.uid,
        reviewComments: reviewComments,
        statusChangedAt: currentTimestamp,
        lastUpdated: currentTimestamp // Ensure lastUpdated reflects the approval/decline time
      };

      // Update vessel document
      console.log('Updating vessel document with:', updateData);
      await updateDoc(doc(db, 'vessels', submissionId), updateData);
      console.log('Vessel document updated successfully');

      // Get submission data for notification
      const submission = submissions.find(s => s.id === submissionId);
      if (submission) {
        // Create notification for vessel status change
        try {
          const vesselData = {
            id: submissionId,
            userId: submission.userId,
            vesselName: submission.vesselName || 'Unknown Vessel',
            submittedAt: submission.submittedAt
          };

          await vesselNotificationService.createVesselStatusNotification(
            vesselData,
            newStatus,
            reviewComments,
            user?.displayName || user?.email || 'Admin'
          );

          console.log(`🔔 Notification created for vessel status change: ${newStatus}`);
        } catch (notificationError) {
          console.error('❌ Error creating vessel status notification:', notificationError);
          // Don't fail the entire operation if notification creation fails
        }

        // Auto-archive declined vessels
        if (newStatus === 'declined') {
          try {
            const adminInfo = {
              uid: user.uid,
              email: user.email,
              displayName: user.displayName || user.email
            };
            await archiveService.archiveDeclinedVessel(
              submissionId,
              { ...submission, ...updateData },
              reviewComments || 'Declined by admin',
              adminInfo
            );
            console.log('✅ Vessel auto-archived successfully');
          } catch (archiveError) {
            console.error('❌ Error archiving vessel:', archiveError);
            // Don't fail decline if archiving fails
          }
        }
      }

      // Log admin action
      await loggingService.logAdminEvent(
        newStatus === 'approved' ? 'VESSEL_APPROVED' : 'VESSEL_REJECTED',
        user?.uid,
        user?.email,
        'Admin',
        `${newStatus === 'approved' ? 'Approved' : 'Rejected'} vessel submission: ${submission?.vesselName || 'Unknown Vessel'}`,
        {
          submissionId,
          vesselName: submission?.vesselName,
          vesselOwner: submission?.userEmail,
          reviewComments: reviewComments,
          previousStatus: submission?.submissionStatus
        }
      );
      
      // Update local state
      setSubmissions(prev => prev.map(submission => 
        submission.id === submissionId 
          ? { ...submission, ...updateData }
          : submission
      ));
      
      setSelectedSubmission(null);
      setReviewComments('');
      alert(`Submission ${newStatus} successfully!`);
    } catch (error) {
      console.error('Error updating submission status:', error);
      console.error('Error details:', error.message, error.code);
      alert(`Error updating submission status: ${error.message}`);
    }
  };

  const getTimeAgo = (date) => {
    const now = new Date();
    const diffTime = Math.abs(now - new Date(date));
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.ceil(diffDays / 7)} weeks ago`;
    return `${Math.ceil(diffDays / 30)} months ago`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return '#28a745';
      case 'declined': return '#dc3545';
      case 'pending': return '#ffc107';
      default: return '#6c757d';
    }
  };

  const filteredSubmissions = submissions
    .filter(submission => {
      // Status filter
      const statusMatch = filterStatus === 'all' || submission.submissionStatus === filterStatus;
      
      // Search filter
      const searchMatch = !searchQuery || 
        submission.vesselName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        submission.imoNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        submission.companyOwner?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        submission.master?.toLowerCase().includes(searchQuery.toLowerCase());
      
      return statusMatch && searchMatch;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
        case 'name':
          return (a.vesselName || '').localeCompare(b.vesselName || '');
        case 'newest':
        default:
          return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
      }
    });

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Certificate validation functions
  const handleViewCertificate = (certificate, submissionId) => {
    console.log('=== CERTIFICATE DEBUG INFO ===');
    console.log('Full certificate object:', certificate);
    console.log('Certificate keys:', Object.keys(certificate));
    console.log('Certificate values:', Object.values(certificate));
    
    // Log each property individually to see what's there
    Object.keys(certificate).forEach(key => {
      console.log(`${key}:`, certificate[key]);
    });
    
    console.log('File object:', certificate.file);
    console.log('File keys:', certificate.file ? Object.keys(certificate.file) : 'No file object');
    
    // Check all possible URL sources
    const urlSources = {
      directUrl: certificate.url,
      fileUrl: certificate.file?.url,
      fileUrlPath: certificate.file?.file?.url,
      cloudinaryUrl: certificate.cloudinaryUrl,
      downloadURL: certificate.downloadURL,
      fileDownloadURL: certificate.file?.downloadURL,
      uploadUrl: certificate.uploadUrl,
      documentUrl: certificate.documentUrl,
      attachmentUrl: certificate.attachmentUrl
    };
    
    console.log('All possible URL sources:', urlSources);
    console.log('=== END DEBUG INFO ===');
    
    setSelectedCertificate({ ...certificate, submissionId });
    setShowCertificateViewer(true);
  };

  const handleCertificateValidation = async (certificateId, submissionId, validationStatus, notes = '') => {
    try {
      // Check if the vessel submission is already approved
      const submission = submissions.find(s => s.id === submissionId);
      if (submission && submission.submissionStatus === 'approved') {
        const confirmChange = window.confirm(
          '⚠️ WARNING: This vessel submission is already APPROVED.\n\n' +
          `You are about to mark this certificate as "${validationStatus.toUpperCase()}".\n\n` +
          'This action will be recorded. Do you want to proceed?'
        );
        
        if (!confirmChange) {
          console.log('❌ Certificate validation cancelled by user');
          return;
        }
      }
      
      const validationKey = `${submissionId}_${certificateId}`;
      const validationData = {
        status: validationStatus, // 'verified', 'invalid', 'pending'
        notes: notes,
        validatedBy: user?.displayName || user?.email || 'Admin',
        validatedAt: new Date().toISOString()
      };

      // Update local state
      setCertificateValidation(prev => ({
        ...prev,
        [validationKey]: validationData
      }));

      // Save to Firestore
      try {
        const submission = submissions.find(s => s.id === submissionId);
        if (!submission) {
          console.error('❌ Submission not found for validation save');
          return;
        }

        // Find the certificate in the submission
        let certificateToUpdate = null;
        let certificateArrayName = null;
        
        // Check in expiryCertificates
        if (submission.expiryCertificates) {
          const cert = submission.expiryCertificates.find(c => c.id === certificateId);
          if (cert) {
            certificateToUpdate = cert;
            certificateArrayName = 'expiryCertificates';
          }
        }
        
        // Check in competencyCertificates if not found
        if (!certificateToUpdate && submission.competencyCertificates) {
          const cert = submission.competencyCertificates.find(c => c.id === certificateId);
          if (cert) {
            certificateToUpdate = cert;
            certificateArrayName = 'competencyCertificates';
          }
        }
        
        // Check in competencyLicenses if not found
        if (!certificateToUpdate && submission.competencyLicenses) {
          const license = submission.competencyLicenses.find(l => l.id === certificateId);
          if (license) {
            certificateToUpdate = license;
            certificateArrayName = 'competencyLicenses';
          }
        }

        if (certificateToUpdate && certificateArrayName) {
          // Update the certificate with validation status
          const updatedCertificates = submission[certificateArrayName].map(cert => 
            cert.id === certificateId 
              ? { ...cert, validationStatus: validationStatus, validatedBy: validationData.validatedBy, validatedAt: validationData.validatedAt }
              : cert
          );

          // Update Firestore
          await updateDoc(doc(db, 'vessels', submissionId), {
            [certificateArrayName]: updatedCertificates
          });

          console.log(`✅ Certificate ${certificateId} validation saved to Firestore as ${validationStatus}`);
          
          // Store the last verified certificate for auto-scroll
          setLastVerifiedCertificate({
            submissionId: submissionId,
            certificateId: certificateId
          });
          
          // Refresh submissions to get updated data
          await fetchSubmissions();
        } else {
          console.warn('⚠️ Certificate not found in submission arrays');
        }
      } catch (dbError) {
        console.error('❌ Failed to save validation to Firestore:', dbError);
        // Continue with local state update even if database save fails
      }
      
      console.log(`Certificate ${certificateId} marked as ${validationStatus}`);
    } catch (error) {
      console.error('Error validating certificate:', error);
    }
  };

  const getCertificateValidationStatus = (certificateId, submissionId) => {
    const validationKey = `${submissionId}_${certificateId}`;
    
    // First check local state
    if (certificateValidation[validationKey]) {
      return certificateValidation[validationKey];
    }
    
    // Then check if the certificate itself has a validationStatus (from database)
    const submission = submissions.find(s => s.id === submissionId);
    if (submission) {
      // Check in expiryCertificates
      if (submission.expiryCertificates) {
        const cert = submission.expiryCertificates.find(c => c.id === certificateId);
        if (cert && cert.validationStatus) {
          return {
            status: cert.validationStatus,
            validatedBy: cert.validatedBy || 'Admin',
            validatedAt: cert.validatedAt || new Date().toISOString()
          };
        }
      }
      
      // Check in competencyCertificates
      if (submission.competencyCertificates) {
        const cert = submission.competencyCertificates.find(c => c.id === certificateId);
        if (cert && cert.validationStatus) {
          return {
            status: cert.validationStatus,
            validatedBy: cert.validatedBy || 'Admin',
            validatedAt: cert.validatedAt || new Date().toISOString()
          };
        }
      }
      
      // Check in competencyLicenses
      if (submission.competencyLicenses) {
        const license = submission.competencyLicenses.find(l => l.id === certificateId);
        if (license && license.validationStatus) {
          return {
            status: license.validationStatus,
            validatedBy: license.validatedBy || 'Admin',
            validatedAt: license.validatedAt || new Date().toISOString()
          };
        }
      }
    }
    
    // Default to pending if no validation found
    return { status: 'pending' };
  };

  // ⭐ NEW - Document Notification Helper Functions
  // Helper function to approve a certificate/document with user notification
  const handleApproveCertificate = async (certificate, vessel) => {
    try {
      const doc = {
        id: certificate.id || `cert_${certificate.certificateType}_${Date.now()}`,
        userId: vessel.userId,
        vesselId: vessel.id,
        vesselName: vessel.vesselName,
        name: certificate.name || certificate.certificateType,
        documentType: certificate.certificateType,
        certificateType: certificate.certificateType,
        ...certificate
      };
      
      const result = await documentReviewService.approveDocument(
        doc,
        vessel,
        { uid: user?.uid, displayName: user?.displayName, email: user?.email },
        'Certificate verified and approved'
      );
      
      if (result.success) {
        // Update local validation state immediately
        const validationKey = `${vessel.id}_${doc.id}`;
        setCertificateValidation(prev => ({
          ...prev,
          [validationKey]: {
            status: 'verified',
            approvedBy: user?.uid,
            approvedAt: new Date().toISOString(),
            vesselName: vessel.vesselName,
            certificateType: certificate.certificateType
          }
        }));
        
        alert('✅ Certificate approved! User has been notified.');
        await fetchSubmissions(); // Refresh your list
      } else {
        alert(`❌ Error: ${result.message}`);
      }
    } catch (error) {
      console.error('Error approving certificate:', error);
      alert('Error approving certificate');
    }
  };

  // Helper function to reject a certificate/document with user notification
  const handleRejectCertificate = async (certificate, vessel, reason) => {
    try {
      if (!reason || reason.trim() === '') {
        alert('❌ Please provide a rejection reason');
        return;
      }
      
      const doc = {
        id: certificate.id || `cert_${certificate.certificateType}_${Date.now()}`,
        userId: vessel.userId,
        vesselId: vessel.id,
        vesselName: vessel.vesselName,
        name: certificate.name || certificate.certificateType,
        documentType: certificate.certificateType,
        certificateType: certificate.certificateType,
        ...certificate
      };
      
      const result = await documentReviewService.rejectDocument(
        doc,
        vessel,
        { uid: user?.uid, displayName: user?.displayName, email: user?.email },
        reason
      );
      
      if (result.success) {
        // Update local validation state immediately
        const validationKey = `${vessel.id}_${doc.id}`;
        setCertificateValidation(prev => ({
          ...prev,
          [validationKey]: {
            status: 'invalid',
            rejectedBy: user?.uid,
            rejectedAt: new Date().toISOString(),
            reason: reason,
            vesselName: vessel.vesselName,
            certificateType: certificate.certificateType
          }
        }));
        
        alert('📩 Certificate rejected. User has been notified with the reason.');
        await fetchSubmissions();
      } else {
        alert(`❌ Error: ${result.message}`);
      }
    } catch (error) {
      console.error('Error rejecting certificate:', error);
      alert('Error rejecting certificate');
    }
  };
  // ⭐ END - Document Notification Helper Functions

  // Enhanced certificate approval with verification tracking
  const approveCertificate = async (certificateId, approvalData) => {
    console.log('🎯 approveCertificate called with:', {
      certificateId,
      approvalData,
      availableSubmissions: submissions.map(s => ({ id: s.id, vesselName: s.vesselName }))
    });
    
    try {
      const submission = submissions.find(s => s.id === approvalData.submissionId);
      if (!submission) {
        console.error('❌ Submission not found for certificate approval. Looking for:', approvalData.submissionId);
        console.error('Available submissions:', submissions.map(s => s.id));
        alert(`Error: Submission not found (ID: ${approvalData.submissionId}). Please refresh and try again.`);
        return;
      }

      const approvalRecord = {
        certificateId,
        submissionId: approvalData.submissionId,
        approvedBy: user?.uid,
        approvedAt: new Date().toISOString(),
        autoVerificationResults: approvalData.verificationResults,
        manualVerificationResults: approvalData.manualChecks,
        verificationScore: calculateVerificationScore(approvalData.verificationResults, approvalData.manualChecks),
        status: 'APPROVED',
        vesselName: submission.vesselName,
        certificateType: approvalData.certificateType
      };

      // Update local state
      const validationKey = `${approvalData.submissionId}_${certificateId}`;
      setCertificateValidation(prev => ({
        ...prev,
        [validationKey]: {
          ...approvalRecord,
          status: 'verified'
        }
      }));

      // Add to verification history
      setVerificationHistory(prev => [approvalRecord, ...prev]);

        // Save to Firestore for verification record
        try {
          await addDoc(collection(db, 'certificateVerifications'), approvalRecord);
          console.log('✅ Certificate verification record saved to database');
        } catch (dbError) {
          console.error('❌ Failed to save verification record to database:', dbError);
          // Continue with approval even if database save fails
        }
      
      console.log('✅ Certificate approved:', approvalRecord);

      // Log certificate approval
      await loggingService.logAdminEvent(
        'CERTIFICATE_APPROVED',
        user?.uid,
        user?.email,
        'Admin',
        `Approved certificate: ${approvalRecord.certificateType} for vessel ${approvalRecord.vesselName}`,
        {
          certificateId,
          certificateType: approvalRecord.certificateType,
          vesselName: approvalRecord.vesselName,
          verificationScore: approvalRecord.verificationScore,
          vesselOwner: approvalRecord.vesselOwner
        }
      );

      setShowEnhancedValidation(false);
      setSelectedCertificate(null);
      
      // Show success notification
      alert(`🎉 Certificate approved successfully!\n\nVerification Details:\n• Certificate: ${approvalRecord.certificateType}\n• Vessel: ${approvalRecord.vesselName}\n• Verification Score: ${approvalRecord.verificationScore}%\n• Approved by: ${user?.displayName || user?.email}\n• Approved at: ${new Date().toLocaleString()}`);
    } catch (error) {
      console.error('❌ Error approving certificate:', error);
      alert('Error approving certificate. Please try again.');
    }
  };

  // Enhanced certificate rejection with reasons
  const rejectCertificate = async (certificateId, reason) => {
    try {
      const submission = submissions.find(s => s.id === selectedCertificate?.submissionId);
      if (!submission) {
        console.error('Submission not found for certificate rejection');
        return;
      }

      const rejectionRecord = {
        certificateId,
        submissionId: selectedCertificate.submissionId,
        rejectedBy: user?.uid,
        rejectedAt: new Date().toISOString(),
        reason,
        status: 'REJECTED',
        vesselName: submission.vesselName,
        certificateType: selectedCertificate.certificateType
      };

      // Update local state
      const validationKey = `${selectedCertificate.submissionId}_${certificateId}`;
      setCertificateValidation(prev => ({
        ...prev,
        [validationKey]: {
          ...rejectionRecord,
          status: 'invalid'
        }
      }));

      // Add to verification history
      setVerificationHistory(prev => [rejectionRecord, ...prev]);

      // Here you would typically save to Firestore
      // await addDoc(collection(db, 'certificateVerifications'), rejectionRecord);
      
      console.log('❌ Certificate rejected:', rejectionRecord);

      // Log certificate rejection
      await loggingService.logAdminEvent(
        'CERTIFICATE_REJECTED',
        user?.uid,
        user?.email,
        'Admin',
        `Rejected certificate: ${rejectionRecord.certificateType} for vessel ${rejectionRecord.vesselName}`,
        {
          certificateId,
          certificateType: rejectionRecord.certificateType,
          vesselName: rejectionRecord.vesselName,
          reason: reason,
          vesselOwner: rejectionRecord.vesselOwner
        }
      );

      setShowEnhancedValidation(false);
      setSelectedCertificate(null);
      
      alert(`Certificate rejected: ${reason}`);
    } catch (error) {
      console.error('❌ Error rejecting certificate:', error);
      alert('Error rejecting certificate. Please try again.');
    }
  };

  // Calculate verification score
  const calculateVerificationScore = (autoResults, manualChecks) => {
    let score = 0;
    let totalChecks = 0;

    // Auto verification (40% weight)
    if (autoResults && autoResults.overallScore) {
      score += autoResults.overallScore * 0.4;
      totalChecks += 40;
    }

    // Manual verification (60% weight)
    if (manualChecks) {
      const manualCheckValues = Object.values(manualChecks);
      const passedManualChecks = manualCheckValues.filter(check => check === true).length;
      const manualScore = (passedManualChecks / manualCheckValues.length) * 100;
      score += manualScore * 0.6;
      totalChecks += 60;
    }

    return totalChecks > 0 ? Math.round(score / totalChecks) : 0;
  };

  // Enhanced certificate viewing function
  const handleViewCertificateEnhanced = (certificate, submissionId) => {
    console.log('🔍 Opening enhanced certificate validation for:', certificate.certificateType);
    
    // Find the actual file URL from the submission data
    const submission = submissions.find(s => s.id === submissionId);
    let fileUrl = null;
    let foundInArray = null;
    
    if (submission) {
      // Search through all certificate arrays for matching file
      const searchArrays = [
        { name: 'expiryCertificates', array: submission.expiryCertificates },
        { name: 'expiryDocs', array: submission.expiryDocs },
        { name: 'noExpiryDocs', array: submission.noExpiryDocs },
        { name: 'endorsementDocs', array: submission.endorsementDocs },
        { name: 'competencyCertificates', array: submission.competencyCertificates },
        { name: 'certificates', array: submission.certificates }
      ].filter(item => item.array && Array.isArray(item.array));

      console.log('🔍 Searching for certificate file in submission arrays:', {
        certificateType: certificate.certificateType,
        certificateId: certificate.id,
        searchArrays: searchArrays.map(item => ({ name: item.name, length: item.array.length }))
      });

      for (const { name, array } of searchArrays) {
        const matchingCert = array.find(cert => 
          cert.certificateType === certificate.certificateType ||
          cert.id === certificate.id ||
          cert.name === certificate.certificateType
        );
        
        if (matchingCert) {
          console.log(`✅ Found matching certificate in ${name}:`, matchingCert);

          fileUrl = getCertificateFileUrl(matchingCert);
          
          foundInArray = name;
          break;
        }
      }
      
      console.log('🔍 File URL search result:', {
        found: !!fileUrl,
        fileUrl,
        foundInArray
      });
    }

    // Prepare certificate data for the enhanced modal with proper property mapping
    const enhancedCertificate = {
      ...certificate,
      submissionId,
      fileUrl: fileUrl || getCertificateFileUrl(certificate),
      vesselName: submission?.vesselName || 'Unknown Vessel',
      foundInArray: foundInArray,
      cloudinaryUrl: fileUrl?.includes('cloudinary') ? fileUrl : null,
      
      // Map certificate properties to expected format for CertificateValidationModal
      certificateType: certificate.certificateType || certificate.name || certificate.licenseType || 'Unknown Certificate',
      certificateNumber: certificate.certificateNumber || certificate.certNumber || certificate.number || certificate.refNumber || certificate.certificateNo || 'N/A',
      issuingAuthority: certificate.issuingAuthority || certificate.authority || certificate.issuer || certificate.marinaBoard || certificate.issuerAuthority || 'N/A',
      dateIssued: certificate.dateIssued || certificate.dateOfIssue || certificate.issueDate || certificate.dateIssued || certificate.dateOfIssue || 'N/A',
      expiryDate: certificate.expiryDate || certificate.dateExpiry || certificate.expiry || certificate.expirationDate || certificate.dateOfExpiry || null,
      remarks: certificate.remarks || certificate.notes || certificate.comments || '',
      
      // Critical certificate information for authenticity verification
      certificateHolder: certificate.certificateHolder || certificate.holder || certificate.company || certificate.applicant || null,
      authorizedVesselsService: certificate.authorizedVesselsService || certificate.authorizedService || certificate.serviceAuthorization || certificate.vesselAuthorization || null,
      legalBasis: certificate.legalBasis || certificate.legalFramework || certificate.regulatoryBasis || certificate.pursuantTo || null
    };

    console.log('🔍 Enhanced certificate data being passed to modal:', enhancedCertificate);

    setSelectedCertificate(enhancedCertificate);
    setShowEnhancedValidation(true);
  };

  // Get verification statistics
  const getVerificationStats = () => {
    const totalVerifications = verificationHistory.length;
    const approved = verificationHistory.filter(v => v.status === 'APPROVED').length;
    const rejected = verificationHistory.filter(v => v.status === 'REJECTED').length;
    const avgScore = verificationHistory
      .filter(v => v.verificationScore)
      .reduce((sum, v) => sum + v.verificationScore, 0) / 
      verificationHistory.filter(v => v.verificationScore).length || 0;

    return { totalVerifications, approved, rejected, avgScore: Math.round(avgScore) };
  };

  // Crew member validation functions (copied from certificate validation)
  const handleCrewValidation = async (crewMemberId, submissionId, validationStatus, notes = '') => {
    try {
      // Check if the vessel submission is already approved
      const submission = submissions.find(s => s.id === submissionId);
      if (submission && submission.submissionStatus === 'approved') {
        const confirmChange = window.confirm(
          '⚠️ WARNING: This vessel submission is already APPROVED.\n\n' +
          `You are about to mark this crew member as "${validationStatus.toUpperCase()}".\n\n` +
          'This action will be recorded. Do you want to proceed?'
        );
        
        if (!confirmChange) {
          return;
        }
      }

      const validationKey = `${submissionId}_crew_${crewMemberId}`;
      
      // Update local state
      setCertificateValidation(prev => ({
        ...prev,
        [validationKey]: {
          status: validationStatus,
          notes: notes,
          validatedBy: user?.uid,
          validatedAt: new Date().toISOString(),
          type: 'crew_member'
        }
      }));

      // Add to verification history
      const validationRecord = {
        crewMemberId,
        submissionId,
        status: validationStatus,
        notes: notes,
        validatedBy: user?.uid,
        validatedAt: new Date().toISOString(),
        type: 'crew_member',
        vesselName: submission?.vesselName || 'Unknown'
      };
      
      setVerificationHistory(prev => [validationRecord, ...prev]);

      console.log(`✅ Crew member ${crewMemberId} marked as ${validationStatus}`);
      
      // Show success message
      const statusText = validationStatus === 'verified' ? 'VERIFIED' : 'INVALID';
      alert(`✅ Crew member marked as ${statusText}`);
      
    } catch (error) {
      console.error('Error validating crew member:', error);
      alert('❌ Error validating crew member. Please try again.');
    }
  };

  const handleCrewEnhancedReview = (crewMember, submissionId) => {
    console.log('🔍 Opening enhanced crew review for:', crewMember.name);
    
    // For now, we'll use the same enhanced validation modal but adapt it for crew members
    const crewCertificate = {
      id: `crew_${crewMember.name}_${submissionId}`,
      certificateType: `SEAFARER'S ID - ${crewMember.position}`,
      name: crewMember.name,
      position: crewMember.position,
      dateExpiry: crewMember.dateExpiry,
      file: crewMember.seafarerIdFile || null,
      submissionId: submissionId,
      type: 'crew_member'
    };
    
    setSelectedCertificate(crewCertificate);
    setShowEnhancedValidation(true);
  };

  const getCrewValidationStatus = (crewMemberId, submissionId) => {
    const validationKey = `${submissionId}_crew_${crewMemberId}`;
    const validation = certificateValidation[validationKey];
    
    if (validation) {
      return validation;
    }

    return { status: 'pending' };
  };

  if (loading) {
    return (
      <div className="admin-review-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading submissions...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-review-container">
      <div className="admin-header">
        <div className="admin-header-content">
          <div className="admin-title">
            <h1>Vessel Submissions Review</h1>
            <p>Review and approve vessel registration submissions</p>
            
            <div className="admin-actions">
              <button 
                className="btn-guidelines"
                onClick={() => setShowGuidelines(true)}
              >
                <i className="fas fa-book"></i>
                Verification Guidelines
              </button>
            </div>
            
            {/* Verification Statistics */}
            {verificationHistory.length > 0 && (
              <div className="verification-stats-dashboard">
                <div className="stat-card">
                  <h4>Total Verifications</h4>
                  <span className="stat-number">{getVerificationStats().totalVerifications}</span>
                </div>
                <div className="stat-card approved">
                  <h4>Approved</h4>
                  <span className="stat-number">{getVerificationStats().approved}</span>
                </div>
                <div className="stat-card rejected">
                  <h4>Rejected</h4>
                  <span className="stat-number">{getVerificationStats().rejected}</span>
                </div>
                <div className="stat-card score">
                  <h4>Avg Score</h4>
                  <span className="stat-number">{getVerificationStats().avgScore}%</span>
                </div>
              </div>
            )}
          </div>
          
          {/* Admin Notifications - Removed */}
        </div>
      </div>

      {/* Enhanced Filter Controls */}
      <div className="enhanced-filter-controls">
        {/* Search Bar */}
        <div className="search-section">
          <div className="search-bar">
            <input
              type="text"
              placeholder="Search vessels, IMO, company, or master..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            {searchQuery && (
              <button 
                className="clear-search"
                onClick={() => setSearchQuery('')}
                title="Clear search"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>
          
          {/* Sort Options */}
          <div className="sort-section">
            <label>Sort by:</label>
            <select 
              value={sortBy} 
              onChange={(e) => setSortBy(e.target.value)}
              className="sort-select"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Vessel Name A-Z</option>
            </select>
          </div>
        </div>

        {/* Status Toggle Buttons */}
        <div className="status-filters">
          <span className="filter-label">Filter by Status:</span>
          <div className="status-toggles">
            <button 
              className={`status-toggle ${filterStatus === 'all' ? 'active' : ''}`}
              onClick={() => setFilterStatus('all')}
            >
              <i className="fas fa-list"></i>
              All ({submissions.length})
            </button>
            <button 
              className={`status-toggle pending ${filterStatus === 'pending' ? 'active' : ''}`}
              onClick={() => setFilterStatus('pending')}
            >
              <i className="fas fa-clock"></i>
              Pending ({submissions.filter(s => (s.submissionStatus || 'pending') === 'pending').length})
            </button>
            <button 
              className={`status-toggle approved ${filterStatus === 'approved' ? 'active' : ''}`}
              onClick={() => setFilterStatus('approved')}
            >
              <i className="fas fa-check-circle"></i>
              Approved ({submissions.filter(s => s.submissionStatus === 'approved').length})
            </button>
            <button 
              className={`status-toggle declined ${filterStatus === 'declined' ? 'active' : ''}`}
              onClick={() => setFilterStatus('declined')}
            >
              <i className="fas fa-times-circle"></i>
              Declined ({submissions.filter(s => s.submissionStatus === 'declined').length})
            </button>
          </div>
        </div>

        {/* Results Summary */}
        <div className="results-summary">
          <span className="results-count">
            Showing {filteredSubmissions.length} of {submissions.length} submissions
            {searchQuery && ` for "${searchQuery}"`}
          </span>
        </div>
      </div>

      {/* Submissions List */}
      <div className="submissions-list">
        {filteredSubmissions.length === 0 ? (
          <div className="no-submissions">
            <i className="fas fa-inbox"></i>
            <h3>No submissions found</h3>
            <p>No vessel submissions match the current filter.</p>
          </div>
        ) : (
          filteredSubmissions.map((submission) => (
            <div key={submission.id} className="submission-card" data-vessel-id={submission.id}>
              <div className="submission-header">
                <div className="vessel-info">
                  <h3>{submission.vesselName || 'Unnamed Vessel'}</h3>
                  <p className="imo-number">{submission.imoNumber}</p>
                  <p className="vessel-type">{submission.vesselType}</p>
                </div>
                <div className="submission-meta">
                  <span 
                    className="status-badge"
                    style={{ backgroundColor: getStatusColor(submission.submissionStatus) }}
                  >
                    {(submission.submissionStatus || 'pending').toUpperCase()}
                  </span>
                  <p className="submission-date">
                    Submitted: {formatDate(submission.submittedAt)}
                  </p>
                  {submission.reviewedAt && (
                    <p className="review-date">
                      Reviewed: {formatDate(submission.reviewedAt)}
                    </p>
                  )}
                </div>
              </div>

              <div className="submission-details">
                <div className="detail-item">
                  <strong>Company:</strong> {submission.companyOwner || 'N/A'}
                </div>
                <div className="detail-item">
                  <strong>Master:</strong> {submission.master || 'N/A'}
                </div>
                <div className="detail-item">
                  <strong>Contact:</strong> {submission.contactNumber || 'N/A'}
                </div>
                <div className="detail-item">
                  <strong>Gross Tonnage:</strong> {submission.grossTonnage || 'N/A'}
                </div>
              </div>

              {submission.reviewComments && (
                <div className="review-comments">
                  <strong>Review Comments:</strong>
                  <p>{submission.reviewComments}</p>
                </div>
              )}

              <div className="submission-actions">
                <button 
                  className="btn-view"
                  onClick={() => setSelectedSubmission(submission)}
                >
                  <i className="fas fa-eye"></i>
                  Review Details
                </button>
                {submission.submissionStatus === 'pending' && (
                  <>
                    <button 
                      className="btn-approve"
                      onClick={() => {
                        setSelectedSubmission(submission);
                        setReviewComments('');
                      }}
                    >
                      <i className="fas fa-check"></i>
                      Quick Approve
                    </button>
                    <button 
                      className="btn-decline"
                      onClick={() => {
                        setSelectedSubmission(submission);
                        setReviewComments('');
                      }}
                    >
                      <i className="fas fa-times"></i>
                      Decline
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Review Modal */}
      {selectedSubmission && (
        <div className="modal-overlay">
          <div className="review-modal">
            <div className="modal-header">
              <h2>Review Submission</h2>
              <button 
                className="modal-close"
                onClick={() => setSelectedSubmission(null)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-content">
                {/* Enhanced Vessel Data Inspection for MV REGGIE HANNAH */}
                {selectedSubmission?.vesselName === 'MV REGGIE HANNAH' && (
                  <div className="vessel-debug-section" style={{background: '#f0f9ff', border: '1px solid #0ea5e9', borderRadius: '8px', padding: '1rem', marginBottom: '1rem'}}>
                    <h4 style={{color: '#0c4a6e', margin: '0 0 1rem 0'}}>
                      <i className="fas fa-database"></i> MV REGGIE HANNAH - Database Inspection
                    </h4>
                    <div style={{fontSize: '0.875rem', fontFamily: 'monospace'}}>
                      <p><strong>Vessel ID:</strong> {selectedSubmission.id}</p>
                      <p><strong>Submitted At:</strong> {selectedSubmission.submittedAt}</p>
                      <p><strong>Last Updated:</strong> {selectedSubmission.lastUpdated}</p>
                      
                      <details style={{marginTop: '1rem'}}>
                        <summary style={{cursor: 'pointer', fontWeight: 'bold', color: '#0c4a6e'}}>
                          Certificate Arrays Inspection
                        </summary>
                        <div style={{marginTop: '0.5rem', background: '#ffffff', padding: '1rem', borderRadius: '4px'}}>
                          <pre style={{fontSize: '0.75rem', overflow: 'auto', maxHeight: '300px'}}>
                            {JSON.stringify({
                              expiryCertificates: selectedSubmission.expiryCertificates,
                              expiryDocs: selectedSubmission.expiryDocs,
                              noExpiryDocs: selectedSubmission.noExpiryDocs,
                              competencyLicenses: selectedSubmission.competencyLicenses,
                              licenses: selectedSubmission.licenses,
                              deckDepartment: selectedSubmission.deckDepartment,
                              officersCrew: selectedSubmission.officersCrew?.slice(0, 3) // Show first 3 only
                            }, null, 2)}
                          </pre>
                        </div>
                      </details>
                    </div>
                  </div>
                )}

                {/* Comprehensive Vessel Details */}
              <div className="vessel-details-sections">
                
                {/* Vessel Information */}
                <div className="detail-section vessel-info-section">
                  <h4><i className="fas fa-ship"></i> Vessel Information</h4>
                  <div className="detail-grid vessel-info-grid">
                    <div className="detail-item vessel-card-highlight">
                      <strong><i className="fas fa-tag"></i> Type of Vessel:</strong>
                      <span className="vessel-type-value">{selectedSubmission.vesselType || selectedSubmission.typeOfVessel || 'N/A'}</span>
                    </div>
                    <div className="detail-item vessel-name-card">
                      <strong><i className="fas fa-anchor"></i> Vessel Name:</strong>
                      <span className="vessel-name-value">{selectedSubmission.vesselName || 'N/A'}</span>
                    </div>
                    <div className="detail-item gmail-card">
                      <strong><i className="fas fa-envelope"></i> Gmail Account:</strong>
                      <span className="gmail-value">{userEmail || 'N/A'}</span>
                    </div>
                    <div className="detail-item imo-card">
                      <strong><i className="fas fa-hashtag"></i> IMO Number:</strong>
                      <span className="imo-highlight">{selectedSubmission.imoNumber || 'N/A'}</span>
                    </div>
                    <div className="detail-item company-card">
                      <strong><i className="fas fa-building"></i> Company/Owner:</strong>
                      <span className="company-value">{selectedSubmission.companyOwner || 'N/A'}</span>
                    </div>
                    <div className="detail-item shipping-code-card">
                      <strong><i className="fas fa-ship"></i> Shipping Code:</strong>
                      <span className="shipping-code-value">{selectedSubmission.shippingCode || 'N/A'}</span>
                    </div>
                    <div className="detail-item contact-card">
                      <strong><i className="fas fa-phone"></i> Contact Number:</strong>
                      <span className="contact-value">{selectedSubmission.contactNumber || 'N/A'}</span>
                    </div>
                    <div className="detail-item master-card">
                      <strong><i className="fas fa-user-tie"></i> Master:</strong>
                      <span className="master-value">{selectedSubmission.master || 'N/A'}</span>
                    </div>
                    <div className="detail-item engineer-card">
                      <strong><i className="fas fa-cog"></i> Chief Engineer:</strong>
                      <span className="engineer-value">{selectedSubmission.chiefEngineer || 'N/A'}</span>
                    </div>

                  </div>
                </div>

                {/* General Particulars */}
                <div className="detail-section general-particulars-section">
                  <h4><i className="fas fa-info-circle"></i> General Particulars</h4>
                  <div className="detail-grid general-particulars-grid">
                    <div className="detail-item type-of-ship-card">
                      <strong><i className="fas fa-ship"></i> Type of Ship:</strong>
                      <span className="type-ship-value">{selectedSubmission.typeOfShip || 'N/A'}</span>
                    </div>
                    <div className="detail-item gross-tonnage-card">
                      <strong><i className="fas fa-weight-hanging"></i> Gross Tonnage:</strong>
                      <span className="gross-tonnage-value">{selectedSubmission.grossTonnage || 'N/A'}</span>
                    </div>
                    <div className="detail-item net-tonnage-card">
                      <strong><i className="fas fa-weight-hanging"></i> Net Tonnage:</strong>
                      <span className="net-tonnage-value">{selectedSubmission.netTonnage || 'N/A'}</span>
                    </div>
                    <div className="detail-item place-built-card">
                      <strong><i className="fas fa-map-marker-alt"></i> Place Built:</strong>
                      <span className="place-built-value">{selectedSubmission.placeBuilt || 'N/A'}</span>
                    </div>
                    <div className="detail-item year-built-card">
                      <strong><i className="fas fa-calendar-alt"></i> Year Built:</strong>
                      <span className="year-built-value">{selectedSubmission.yearBuilt || 'N/A'}</span>
                    </div>
                    <div className="detail-item builder-card">
                      <strong><i className="fas fa-hard-hat"></i> Builder:</strong>
                      <span className="builder-value">{selectedSubmission.builder || 'N/A'}</span>
                    </div>
                    <div className="detail-item length-card">
                      <strong><i className="fas fa-ruler-horizontal"></i> Length:</strong>
                      <span className="length-value">{selectedSubmission.length || 'N/A'}</span>
                    </div>
                    <div className="detail-item homeport-card">
                      <strong><i className="fas fa-home"></i> Homeport:</strong>
                      <span className="homeport-value">{selectedSubmission.homeport || 'N/A'}</span>
                    </div>
                    <div className="detail-item hull-material-card">
                      <strong><i className="fas fa-layer-group"></i> Hull Material:</strong>
                      <span className="hull-material-value">{selectedSubmission.hullMaterial || 'N/A'}</span>
                    </div>
                    <div className="detail-item engine-number-card">
                      <strong><i className="fas fa-cogs"></i> Number of Engine:</strong>
                      <span className="engine-number-value">{selectedSubmission.numberOfEngine || 'N/A'}</span>
                    </div>
                    <div className="detail-item kilowatt-card">
                      <strong><i className="fas fa-bolt"></i> Kilowatt:</strong>
                      <span className="kilowatt-value">{selectedSubmission.kilowatt || 'N/A'}</span>
                    </div>
                  </div>
                </div>



                {/* Deck Department */}
                <div className="detail-section">
                  <h4><i className="fas fa-anchor"></i> Deck Department</h4>
                  <div className="department-table">
                    <div className="department-header">
                      <div className="header-position">POSITION</div>
                      <div className="header-license">LICENSE</div>
                      <div className="header-number">NUMBER</div>
                    </div>
                    
                    {/* Master */}
                    <div className="department-row">
                      <div className="row-position">MASTER</div>
                      <div className="row-license">{selectedSubmission.masterLicense || 'N/A'}</div>
                      <div className="row-number">{selectedSubmission.masterNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Chief Officer */}
                    <div className="department-row">
                      <div className="row-position">CHIEF OFFICER</div>
                      <div className="row-license">{selectedSubmission.chiefOfficerLicense || 'N/A'}</div>
                      <div className="row-number">{selectedSubmission.chiefOfficerNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Ratings */}
                    <div className="department-row">
                      <div className="row-position">RATINGS</div>
                      <div className="row-license">N.A</div>
                      <div className="row-number">{selectedSubmission.deckRatingsNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Dynamic Deck Department Entries */}
                    {selectedSubmission.deckDepartment && selectedSubmission.deckDepartment.length > 0 && 
                      selectedSubmission.deckDepartment.map((member, index) => (
                        <div key={index} className="department-row">
                          <div className="row-position">{member.position || 'N/A'}</div>
                          <div className="row-license">{member.license || 'N/A'}</div>
                          <div className="row-number">{member.number || 'N/A'}</div>
                        </div>
                      ))
                    }
                    
                    <div className="department-total-row">
                      <div className="total-label">TOTAL</div>
                      <div className="total-number">
                        {(parseInt(selectedSubmission.masterNumber || 0) + 
                          parseInt(selectedSubmission.chiefOfficerNumber || 0) + 
                          parseInt(selectedSubmission.deckRatingsNumber || 0) +
                          (selectedSubmission.deckDepartment || []).reduce((sum, member) => sum + parseInt(member.number || 0), 0))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Engine Department */}
                <div className="detail-section">
                  <h4><i className="fas fa-engine"></i> Engine Department</h4>
                  <div className="department-table">
                    <div className="department-header">
                      <div className="header-position">POSITION</div>
                      <div className="header-license">LICENSE</div>
                      <div className="header-number">NUMBER</div>
                    </div>
                    
                    {/* Chief Engine Officer */}
                    <div className="department-row">
                      <div className="row-position">CHIEF ENGINE OFFICER</div>
                      <div className="row-license">{selectedSubmission.chiefEngineOfficerLicense || 'N/A'}</div>
                      <div className="row-number">{selectedSubmission.chiefEngineOfficerNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Engine Officer */}
                    <div className="department-row">
                      <div className="row-position">ENGINE OFFICER</div>
                      <div className="row-license">{selectedSubmission.engineOfficerLicense || 'N/A'}</div>
                      <div className="row-number">{selectedSubmission.engineOfficerNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Ratings */}
                    <div className="department-row">
                      <div className="row-position">RATINGS</div>
                      <div className="row-license">N.A</div>
                      <div className="row-number">{selectedSubmission.engineRatingsNumber || 'N/A'}</div>
                    </div>
                    
                    {/* Dynamic Engine Department Entries */}
                    {selectedSubmission.engineDepartment && selectedSubmission.engineDepartment.length > 0 && 
                      selectedSubmission.engineDepartment.map((member, index) => (
                        <div key={index} className="department-row">
                          <div className="row-position">{member.position || 'N/A'}</div>
                          <div className="row-license">{member.license || 'N/A'}</div>
                          <div className="row-number">{member.number || 'N/A'}</div>
                        </div>
                      ))
                    }
                    
                    <div className="department-total-row">
                      <div className="total-label">TOTAL</div>
                      <div className="total-number">
                        {(parseInt(selectedSubmission.chiefEngineOfficerNumber || 0) + 
                          parseInt(selectedSubmission.engineOfficerNumber || 0) + 
                          parseInt(selectedSubmission.engineRatingsNumber || 0) +
                          (selectedSubmission.engineDepartment || []).reduce((sum, member) => sum + parseInt(member.number || 0), 0))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Total Number of Persons Allowed Onboard (PSSC) */}
                <div className="detail-section">
                  <h4><i className="fas fa-clipboard-list"></i> Total Number of Persons Allowed Onboard (PSSC)</h4>
                  <div className="pssc-table">
                    <div className="pssc-header">
                      <div className="pssc-category">CATEGORY</div>
                      <div className="pssc-number">NUMBER</div>
                    </div>
                    <div className="pssc-row">
                      <div className="pssc-category">Passenger with Accommodation:</div>
                      <div className="pssc-number">{selectedSubmission.passengerAccommodation || 'N.A'}</div>
                    </div>
                    <div className="pssc-row">
                      <div className="pssc-category">Authorized Number of Crew:</div>
                      <div className="pssc-number">{selectedSubmission.authorizedCrew || 'N/A'}</div>
                    </div>
                    <div className="pssc-row">
                      <div className="pssc-category">Others (Support/Ancillaries etc.):</div>
                      <div className="pssc-number">{selectedSubmission.othersNumber || 'N/A'}</div>
                    </div>
                    <div className="pssc-total-row">
                      <div className="pssc-category">TOTAL</div>
                      <div className="pssc-number">
                        {(parseInt(selectedSubmission.authorizedCrew || 0) + parseInt(selectedSubmission.othersNumber || 0)) || 'N/A'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* No Expiry Certificates */}
                <div className="detail-section">
                  <h4><i className="fas fa-certificate"></i> No Expiry Certificates</h4>
                  
                  <div className="no-expiry-table">
                    <div className="no-expiry-header">
                      <div className="no-expiry-type">TYPE OF CERTIFICATE</div>
                      <div className="no-expiry-date">DATE ISSUED</div>
                      <div className="no-expiry-remarks">REMARKS</div>
                      <div className="no-expiry-file">UPLOAD FILE</div>
                      <div className="no-expiry-actions">ACTIONS</div>
                    </div>
                    
                    {/* Show certificates from noExpiryDocs array if available */}
                    {selectedSubmission.noExpiryDocs?.length > 0 ? (
                      selectedSubmission.noExpiryDocs.map((cert, index) => {
                        const fileUrl = getCertificateFileUrl(cert);
                        const certWithFile = fileUrl ? { ...cert, fileUrl } : cert;

                        return (
                          <div key={index} className="no-expiry-row">
                            <div className="no-expiry-type">
                              {cert.certificateType || cert.name || 'Unknown Certificate'}
                            </div>
                            <div className="no-expiry-date">
                              {cert.dateIssued || cert.dateIssue || 'N/A'}
                            </div>
                            <div className="no-expiry-remarks">
                              <span className="status-badge valid">VALID</span>
                            </div>
                            <div className="no-expiry-file">
                              {fileUrl ? (
                                <div className="file-uploaded">
                                  <i className="fas fa-file-alt"></i>
                                  <span>File uploaded</span>
                                </div>
                              ) : (
                                <div className="no-file-uploaded">
                                  <i className="fas fa-upload"></i>
                                  <span>No file uploaded</span>
                                </div>
                              )}
                            </div>
                            <div className="no-expiry-actions">
                              <button
                                className="btn-view-cert enhanced"
                                onClick={() => handleViewCertificateEnhanced(certWithFile, selectedSubmission.id)}
                              >
                                <i className="fas fa-file-alt"></i> Enhanced Review
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      (() => {
                        const fallbackCertificates = [
                          {
                            certificateType: 'CERTIFICATE OF PHILIPPINE REGISTRY',
                            dateIssued: selectedSubmission.philippineRegistryDate,
                            fileData: {
                              file: selectedSubmission.philippineRegistryFile,
                              url: selectedSubmission.philippineRegistryFileUrl,
                              fileUrl: selectedSubmission.philippineRegistryFileUrl,
                              downloadURL: selectedSubmission.philippineRegistryDownloadURL,
                              certificateFileUrl: selectedSubmission.philippineRegistryFileUrl,
                              documentUrl: selectedSubmission.philippineRegistryFileUrl
                            }
                          },
                          {
                            certificateType: 'CERTIFICATE OF OWNERSHIP',
                            dateIssued: selectedSubmission.ownershipDate,
                            fileData: {
                              file: selectedSubmission.ownershipFile,
                              url: selectedSubmission.ownershipFileUrl,
                              fileUrl: selectedSubmission.ownershipFileUrl,
                              downloadURL: selectedSubmission.ownershipDownloadURL,
                              certificateFileUrl: selectedSubmission.ownershipFileUrl,
                              documentUrl: selectedSubmission.ownershipFileUrl
                            }
                          },
                          {
                            certificateType: 'TONNAGE MEASUREMENT',
                            dateIssued: selectedSubmission.tonnageDate,
                            fileData: {
                              file: selectedSubmission.tonnageFile,
                              url: selectedSubmission.tonnageFileUrl,
                              fileUrl: selectedSubmission.tonnageFileUrl,
                              downloadURL: selectedSubmission.tonnageDownloadURL,
                              certificateFileUrl: selectedSubmission.tonnageFileUrl,
                              documentUrl: selectedSubmission.tonnageFileUrl
                            }
                          }
                        ];

                        return (
                          <>
                            {fallbackCertificates.map((cert, index) => {
                              const fileUrl = getCertificateFileUrl(cert.fileData);
                              const certificatePayload = {
                                certificateType: cert.certificateType,
                                dateIssued: cert.dateIssued,
                                ...cert.fileData,
                                fileUrl
                              };

                              return (
                                <div key={index} className="no-expiry-row">
                                  <div className="no-expiry-type">{cert.certificateType}</div>
                                  <div className="no-expiry-date">{cert.dateIssued || 'N/A'}</div>
                                  <div className="no-expiry-remarks">
                                    <span className="status-badge valid">VALID</span>
                                  </div>
                                  <div className="no-expiry-file">
                                    {fileUrl ? (
                                      <div className="file-uploaded">
                                        <i className="fas fa-file-alt"></i>
                                        <span>File uploaded</span>
                                      </div>
                                    ) : (
                                      <div className="no-file-uploaded">
                                        <i className="fas fa-upload"></i>
                                        <span>No file uploaded</span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="no-expiry-actions">
                                    <button
                                      className="btn-view-cert enhanced"
                                      onClick={() => handleViewCertificateEnhanced(certificatePayload, selectedSubmission.id)}
                                    >
                                      <i className="fas fa-file-alt"></i> Enhanced Review
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        );
                      })()
                    )}
                  </div>
                </div>

                {/* Standalone Expiry Certificates section removed */}

                {/* Certificates & Shipping Company */}
                {(() => {
                  return (selectedSubmission.certificates?.length > 0 || 
                          selectedSubmission.expiryCertificates?.length > 0 || 
                          selectedSubmission.noExpiryDocs?.length > 0 ||
                          selectedSubmission.expiryDocs?.length > 0 ||
                          selectedSubmission.endorsementDocs?.length > 0 ||
                          selectedSubmission.competencyCertificates?.length > 0);
                })() && (
                  <div className="detail-section">
                    <h4><i className="fas fa-certificate"></i> Certificates & Shipping Company</h4>
                    
                    {/* Expiry Certificates */}
                    {selectedSubmission.expiryCertificates?.length > 0 && (
                      <div className="cert-category">
                        <h5>Expiry Certificates ({selectedSubmission.expiryCertificates.length} documents):</h5>
                        <div className="certificate-details-list">
                          {selectedSubmission.expiryCertificates.map((cert, index) => {
                            const certId = cert.id || `cert_${index}`;
                            const fileUrl = getCertificateFileUrl(cert);
                            const certWithFile = fileUrl ? { ...cert, fileUrl } : cert;
                            const hasFile = !!fileUrl;
                            const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                            const expiryInfo = cert.dateExpiry ? calculateTimeUntilExpiry(cert.dateExpiry) : null;
                            const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                            
                            return (
                              <div 
                                key={index} 
                                id={`cert-${selectedSubmission.id}-${certId}`}
                                className="certificate-detail-item"
                              >
                                <div className="cert-info">
                                  <span className="cert-number">{index + 1}.</span>
                                  <span className="cert-type">{cert.certificateType || cert.licenseType || cert.name || 'Unknown Certificate'}</span>
                                  {cert.dateExpiry && (
                                    <span className="cert-expiry">Expires: {cert.dateExpiry}</span>
                                  )}
                                  {expiryDisplay && (
                                    <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                      {expiryDisplay.displayText}
                                    </span>
                                  )}
                                  {cert.status && (
                                    <span className={`cert-status ${cert.status.toLowerCase()}`}>{cert.status}</span>
                                  )}
                                  <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                    <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                    {hasFile ? 'File attached' : 'No file'}
                                  </span>
                                  <span className={`validation-status ${validation.status}`}>
                                    {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                    {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                    {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                    {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                                  </span>
                                </div>
                                <div className="cert-actions">
                                  <div className="cert-buttons">
                                    <div className="cert-action-row">
                                      {hasFile && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => window.open(fileUrl, '_blank')}
                                        >
                                          <i className="fas fa-file-download"></i> View File
                                        </button>
                                      )}
                                      <button
                                        className={`btn-view-cert enhanced ${hasFile ? 'has-file' : ''}`}
                                        onClick={() => handleViewCertificateEnhanced(certWithFile, selectedSubmission.id)}
                                        title={hasFile ? 'Enhanced review with attached file' : 'Enhanced review (no file detected)'}
                                      >
                                        <i className="fas fa-file-alt"></i> Enhanced Review
                                      </button>
                                    </div>
                                    <div className="validation-buttons">
                                      <button
                                        className="btn-verify"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'verified')}
                                        disabled={validation.status === 'verified'}
                                      >
                                        <i className="fas fa-check"></i> VERIFY
                                      </button>
                                      <button
                                        className="btn-invalid"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'invalid')}
                                        disabled={validation.status === 'invalid'}
                                      >
                                        <i className="fas fa-times"></i> INVALID
                                      </button>
                                    </div>
                                    {/* ⭐ NEW - Approve/Reject with Notifications */}
                                    <div className="notification-buttons" style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                                      <button
                                        className="btn-approve-notify"
                                        onClick={() => handleApproveCertificate(cert, selectedSubmission)}
                                        disabled={validation.status === 'verified' || validation.status === 'invalid'}
                                        style={{
                                          padding: '8px 15px',
                                          backgroundColor: validation.status === 'verified' ? '#6c757d' : validation.status === 'invalid' ? '#6c757d' : '#28a745',
                                          color: 'white',
                                          border: 'none',
                                          borderRadius: '5px',
                                          cursor: validation.status === 'verified' || validation.status === 'invalid' ? 'not-allowed' : 'pointer',
                                          fontSize: '0.9rem',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          opacity: validation.status === 'verified' || validation.status === 'invalid' ? 0.6 : 1
                                        }}
                                        title={
                                          validation.status === 'verified' ? 'Certificate already approved' :
                                          validation.status === 'invalid' ? 'Certificate already rejected' :
                                          'Approve and notify user'
                                        }
                                      >
                                        <i className="fas fa-check-circle"></i> 
                                        {validation.status === 'verified' ? 'Approved' : 
                                         validation.status === 'invalid' ? 'Cannot Approve' : 'Approve & Notify'}
                                      </button>
                                      <button
                                        className="btn-reject-notify"
                                        onClick={() => {
                                          const reason = prompt('Enter rejection reason (this will be sent to the user):');
                                          if (reason) handleRejectCertificate(cert, selectedSubmission, reason);
                                        }}
                                        disabled={validation.status === 'verified' || validation.status === 'invalid'}
                                        style={{
                                          padding: '8px 15px',
                                          backgroundColor: validation.status === 'verified' ? '#6c757d' : validation.status === 'invalid' ? '#6c757d' : '#dc3545',
                                          color: 'white',
                                          border: 'none',
                                          borderRadius: '5px',
                                          cursor: validation.status === 'verified' || validation.status === 'invalid' ? 'not-allowed' : 'pointer',
                                          fontSize: '0.9rem',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          opacity: validation.status === 'verified' || validation.status === 'invalid' ? 0.6 : 1
                                        }}
                                        title={
                                          validation.status === 'verified' ? 'Certificate already approved' :
                                          validation.status === 'invalid' ? 'Certificate already rejected' :
                                          'Reject and notify user with reason'
                                        }
                                      >
                                        <i className="fas fa-times-circle"></i> 
                                        {validation.status === 'verified' ? 'Cannot Reject' : 
                                         validation.status === 'invalid' ? 'Rejected' : 'Reject & Notify'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Competency Certificates */}
                    {selectedSubmission.competencyCertificates?.length > 0 && (
                      <div className="cert-category">
                        <h5><strong>Competency Certificates ({selectedSubmission.competencyCertificates.length} documents):</strong></h5>
                        <div className="certificate-details-list">
                          {selectedSubmission.competencyCertificates.map((cert, index) => {
                            const certId = cert.id || `competency_${index}`;
                            const fileUrl = getCertificateFileUrl(cert);
                            const hasFile = !!fileUrl;
                            const certWithFile = hasFile ? { ...cert, fileUrl } : cert;
                            const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                            const expiryInfo = cert.dateExpiry ? calculateTimeUntilExpiry(cert.dateExpiry) : null;
                            const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                            
                            return (
                              <div 
                                key={index} 
                                id={`cert-${selectedSubmission.id}-${certId}`}
                                className="certificate-detail-item"
                              >
                                <div className="cert-info">
                                  <span className="cert-number">{index + 1}.</span>
                                  <span className="cert-type">{cert.certificateType || cert.licenseType || cert.name || 'Competency Certificate'}</span>
                                  {cert.dateExpiry && (
                                    <span className="cert-expiry">Expires: {cert.dateExpiry}</span>
                                  )}
                                  {expiryDisplay && (
                                    <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                      {expiryDisplay.displayText}
                                    </span>
                                  )}
                                  {cert.status && (
                                    <span className={`cert-status ${cert.status.toLowerCase()}`}>{cert.status}</span>
                                  )}
                                  <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                    <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                    {hasFile ? 'File attached' : 'No file'}
                                  </span>
                                  <span className={`validation-status ${validation.status}`}>
                                    {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                    {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                    {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                    {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                                  </span>
                                </div>
                                <div className="cert-actions">
                                  <div className="cert-buttons">
                                    <div className="cert-action-row">
                                      {hasFile && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => window.open(fileUrl, '_blank')}
                                        >
                                          <i className="fas fa-file-download"></i> View File
                                        </button>
                                      )}
                                      <button
                                        className={`btn-view-cert enhanced ${hasFile ? 'has-file' : ''}`}
                                        onClick={() => handleViewCertificateEnhanced(certWithFile, selectedSubmission.id)}
                                        title={hasFile ? 'Enhanced review with attached file' : 'Enhanced review (no file detected)'}
                                      >
                                        <i className="fas fa-shield-alt"></i> 
                                        Enhanced Review
                                      </button>
                                    </div>
                                    <div className="validation-buttons">
                                      <button
                                        className="btn-verify"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'verified')}
                                        disabled={validation.status === 'verified'}
                                      >
                                        <i className="fas fa-check"></i> Verify
                                      </button>
                                      <button
                                        className="btn-invalid"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'invalid')}
                                        disabled={validation.status === 'invalid'}
                                      >
                                        <i className="fas fa-times"></i> Invalid
                                      </button>
                                    </div>
                                    {/* ⭐ NEW - Approve/Reject with Notifications (Competency Certificates) */}
                                    <div className="notification-buttons" style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                                      <button
                                        className="btn-approve-notify"
                                        onClick={() => handleApproveCertificate(cert, selectedSubmission)}
                                        disabled={validation.status === 'verified' || validation.status === 'invalid'}
                                        style={{
                                          padding: '8px 15px',
                                          backgroundColor: validation.status === 'verified' ? '#6c757d' : validation.status === 'invalid' ? '#6c757d' : '#28a745',
                                          color: 'white',
                                          border: 'none',
                                          borderRadius: '5px',
                                          cursor: validation.status === 'verified' || validation.status === 'invalid' ? 'not-allowed' : 'pointer',
                                          fontSize: '0.9rem',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          opacity: validation.status === 'verified' || validation.status === 'invalid' ? 0.6 : 1
                                        }}
                                        title={
                                          validation.status === 'verified' ? 'Certificate already approved' :
                                          validation.status === 'invalid' ? 'Certificate already rejected' :
                                          'Approve and notify user'
                                        }
                                      >
                                        <i className="fas fa-check-circle"></i> 
                                        {validation.status === 'verified' ? 'Approved' : 
                                         validation.status === 'invalid' ? 'Cannot Approve' : 'Approve & Notify'}
                                      </button>
                                      <button
                                        className="btn-reject-notify"
                                        onClick={() => {
                                          const reason = prompt('Enter rejection reason (this will be sent to the user):');
                                          if (reason) handleRejectCertificate(cert, selectedSubmission, reason);
                                        }}
                                        disabled={validation.status === 'verified' || validation.status === 'invalid'}
                                        style={{
                                          padding: '8px 15px',
                                          backgroundColor: validation.status === 'verified' ? '#6c757d' : validation.status === 'invalid' ? '#6c757d' : '#dc3545',
                                          color: 'white',
                                          border: 'none',
                                          borderRadius: '5px',
                                          cursor: validation.status === 'verified' || validation.status === 'invalid' ? 'not-allowed' : 'pointer',
                                          fontSize: '0.9rem',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          opacity: validation.status === 'verified' || validation.status === 'invalid' ? 0.6 : 1
                                        }}
                                        title={
                                          validation.status === 'verified' ? 'Certificate already approved' :
                                          validation.status === 'invalid' ? 'Certificate already rejected' :
                                          'Reject and notify user with reason'
                                        }
                                      >
                                        <i className="fas fa-times-circle"></i> 
                                        {validation.status === 'verified' ? 'Cannot Reject' : 
                                         validation.status === 'invalid' ? 'Rejected' : 'Reject & Notify'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    
                    {/* Expiry Certificates section removed */}
                    {false && (
                      <div className="cert-category">
                        <h5><strong>Expiry Certificates ({selectedSubmission.expiryCertificates.length} documents):</strong></h5>
                        <div className="certificate-details-list">
                          {selectedSubmission.expiryCertificates.map((cert, index) => {
                            const certId = cert.id || `cert_${index}`;
                            const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                            
                            return (
                              <div 
                                key={index} 
                                id={`cert-${selectedSubmission.id}-${certId}`}
                                className="certificate-detail-item"
                              >
                                <div className="cert-info">
                                  <span className="cert-number">{index + 1}.</span>
                                  <span className="cert-type">{cert.certificateType || cert.licenseType || cert.name || 'Unknown Certificate'}</span>
                                  {cert.dateExpiry && (
                                    <span className="cert-expiry">Expires: {cert.dateExpiry}</span>
                                  )}
                                  {cert.status && (
                                    <span className={`cert-status ${cert.status.toLowerCase()}`}>{cert.status}</span>
                                  )}
                                  <span className={`validation-status ${validation.status}`}>
                                    {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                    {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                    {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                    {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                                  </span>
                                </div>
                                <div className="cert-actions">
                                  {cert.file && (
                                    <div className="cert-file">
                                      <i className="fas fa-file"></i> {cert.file.name || 'Document attached'}
                                    </div>
                                  )}
                                  <div className="cert-buttons">
                                    <div className="cert-action-row">
                                      {(cert.url || cert.file?.url || cert.file?.file?.url || cert.cloudinaryUrl || cert.downloadURL || cert.file?.downloadURL || cert.fileUrl || cert.uploadUrl || cert.documentUrl || cert.attachmentUrl || cert.certificateUrl || cert.docUrl || cert.imageUrl || cert.pdfUrl || cert.document?.url || cert.attachment?.url || cert.upload?.url || cert.certificate?.url || cert.certificateFile?.url || cert.certificateDocument?.url) && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                        >
                                          <i className="fas fa-file-image"></i> View Document
                                        </button>
                                      )}
                                      <button
                                        className="btn-view-cert enhanced"
                                        onClick={() => handleViewCertificateEnhanced(cert, selectedSubmission.id)}
                                        title={validation.status === 'verified' ? "View Verification Details (Read-Only)" : "Enhanced Review"}
                                      >
                                        <i className="fas fa-shield-alt"></i> 
                                        Enhanced Review
                                      </button>
                                    </div>
                                    <div className="validation-buttons">
                                      <button
                                        className="btn-verify"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'verified')}
                                        disabled={validation.status === 'verified'}
                                      >
                                        <i className="fas fa-check"></i> Verify
                                      </button>
                                      <button
                                        className="btn-invalid"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'invalid')}
                                        disabled={validation.status === 'invalid'}
                                      >
                                        <i className="fas fa-times"></i> Invalid
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    
                    {/* No Expiry Documents */}
                    {selectedSubmission.noExpiryDocs?.length > 0 && (
                      <div className="cert-category">
                        <h5><strong>No Expiry Documents ({selectedSubmission.noExpiryDocs.length} documents):</strong></h5>
                        <div className="certificate-details-list">
                          {selectedSubmission.noExpiryDocs.map((cert, index) => {
                            const certId = cert.id || `noexpiry_${index}`;
                            const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                            
                            return (
                              <div key={index} className="certificate-detail-item">
                                <div className="cert-info">
                                  <span className="cert-number">{index + 1}.</span>
                                  <span className="cert-type">{cert.certificateType || cert.name || 'No Expiry Document'}</span>
                                  <span className="cert-expiry">No Expiry</span>
                                  <span className={`validation-status ${validation.status}`}>
                                    {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                    {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                    {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                    {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                                  </span>
                                </div>
                                <div className="cert-actions">
                                  <div className="cert-file">
                                    <i className="fas fa-file"></i> {cert.name || 'Document attached'}
                                  </div>
                                  <div className="cert-buttons">
                                    <div className="cert-action-row">
                                      {cert.url && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                        >
                                          <i className="fas fa-file-image"></i> View Document
                                        </button>
                                      )}
                                      <button
                                        className="btn-view-cert"
                                        onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                      >
                                        <i className="fas fa-eye"></i> Review
                                      </button>
                                    </div>
                                    <div className="validation-buttons">
                                      <button
                                        className="btn-verify"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'verified')}
                                        disabled={validation.status === 'verified'}
                                      >
                                        <i className="fas fa-check"></i> Verify
                                      </button>
                                      <button
                                        className="btn-invalid"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'invalid')}
                                        disabled={validation.status === 'invalid'}
                                      >
                                        <i className="fas fa-times"></i> Invalid
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Expiry Documents */}
                    {selectedSubmission.expiryDocs?.length > 0 && (
                      <div className="cert-category">
                        <h5><strong>Expiry Documents ({selectedSubmission.expiryDocs.length} documents):</strong></h5>
                        <div className="certificate-details-list">
                          {selectedSubmission.expiryDocs.map((cert, index) => {
                            const certId = cert.id || `expirydoc_${index}`;
                            const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                            
                            return (
                              <div key={index} className="certificate-detail-item">
                                <div className="cert-info">
                                  <span className="cert-number">{index + 1}.</span>
                                  <span className="cert-type">{cert.certificateType || cert.name || 'Expiry Document'}</span>
                                  {cert.dateExpiry && (
                                    <span className="cert-expiry">Expires: {cert.dateExpiry}</span>
                                  )}
                                  <span className={`validation-status ${validation.status}`}>
                                    {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                    {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                    {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                    {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                                  </span>
                                </div>
                                <div className="cert-actions">
                                  <div className="cert-file">
                                    <i className="fas fa-file"></i> {cert.name || 'Document attached'}
                                  </div>
                                  <div className="cert-buttons">
                                    <div className="cert-action-row">
                                      {cert.url && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                        >
                                          <i className="fas fa-file-image"></i> View Document
                                        </button>
                                      )}
                                      <button
                                        className="btn-view-cert"
                                        onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                      >
                                        <i className="fas fa-eye"></i> Review
                                      </button>
                                    </div>
                                    <div className="validation-buttons">
                                      <button
                                        className="btn-verify"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'verified')}
                                        disabled={validation.status === 'verified'}
                                      >
                                        <i className="fas fa-check"></i> Verify
                                      </button>
                                      <button
                                        className="btn-invalid"
                                        onClick={() => handleCertificateValidation(certId, selectedSubmission.id, 'invalid')}
                                        disabled={validation.status === 'invalid'}
                                      >
                                        <i className="fas fa-times"></i> Invalid
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    
                    <div className="certificates-summary">
                      {selectedSubmission.certificates?.length > 0 && (
                        <div className="cert-category">
                          <strong>General Certificates:</strong> {selectedSubmission.certificates.length} documents
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Officers & Crew */}
                {selectedSubmission.officersCrew && selectedSubmission.officersCrew.length > 0 && (
                  <div className="detail-section">
                    <h4><i className="fas fa-id-card"></i> Officers & Crew (Seafarer's ID)</h4>
                    <div className="crew-cards-container">
                      {selectedSubmission.officersCrew.map((member, index) => {
                        const expiryInfo = member.dateExpiry ? calculateTimeUntilExpiry(member.dateExpiry) : null;
                        const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                        
                        // Calculate overdue days
                        const isOverdue = member.days !== undefined && member.days < 0;
                        const overdueDays = isOverdue ? Math.abs(member.days) : 0;
                        
                        // Get crew member validation status
                        const crewMemberId = member.id || `crew_${index}`;
                        const validation = getCrewValidationStatus(crewMemberId, selectedSubmission.id);
                        
                        // Determine status tags
                        const statusTags = [];
                        
                        // Expiry date tag
                        if (member.dateExpiry) {
                          statusTags.push({
                            type: 'expiry',
                            text: `Expires: ${member.dateExpiry}`,
                            className: 'status-tag expiry-tag'
                          });
                        }
                        
                        // Overdue tag
                        if (isOverdue) {
                          statusTags.push({
                            type: 'overdue',
                            text: `${overdueDays} days overdue`,
                            className: 'status-tag overdue-tag'
                          });
                        }
                        
                        // Expired tag
                        if (isOverdue) {
                          statusTags.push({
                            type: 'expired',
                            text: 'EXPIRED',
                            className: 'status-tag expired-tag'
                          });
                        }
                        
                        // Valid tag (if certificate is not expired and has expiry date)
                        if (member.dateExpiry && !isOverdue) {
                          statusTags.push({
                            type: 'valid',
                            text: 'VALID',
                            className: 'status-tag valid-tag'
                          });
                          
                          // Days valid tag (show remaining days until expiry)
                          const remainingDays = member.days !== undefined ? member.days : 0;
                          if (remainingDays > 0) {
                            const daysText = remainingDays === 1 ? 'day' : 'days';
                            statusTags.push({
                              type: 'days-valid',
                              text: `${remainingDays} ${daysText} valid`,
                              className: 'status-tag days-valid-tag'
                            });
                          }
                        }
                        
                        // Pending tag (show if not verified, regardless of expiry status)
                        if (validation.status !== 'verified') {
                          statusTags.push({
                            type: 'pending',
                            text: 'PENDING',
                            className: 'status-tag pending-tag'
                          });
                        }
                        
                        // Verified tag (if verified)
                        if (validation.status === 'verified') {
                          statusTags.push({
                            type: 'verified',
                            text: 'VERIFIED',
                            className: 'status-tag verified-tag'
                          });
                        }
                        
                        return (
                          <div key={index} className="crew-card">
                            <div className="crew-card-header">
                              <div className="crew-number">{index + 1}.</div>
                              <div className="crew-name">{member.name || 'N/A'}</div>
                            </div>
                            
                            <div className="crew-position">
                              {member.position || 'N/A'}
                            </div>
                            
                            <div className="crew-status-tags">
                              {statusTags.map((tag, tagIndex) => (
                                <span key={tagIndex} className={tag.className}>
                                  {tag.type === 'pending' && <i className="fas fa-clock"></i>}
                                  {tag.type === 'verified' && <i className="fas fa-check"></i>}
                                  {tag.type === 'valid' && <i className="fas fa-check-circle"></i>}
                                  {tag.type === 'days-valid' && <i className="fas fa-calendar-check"></i>}
                                  {tag.text}
                                </span>
                              ))}
                            </div>
                            
                            <div className="crew-actions">
                              <button 
                                className="action-btn enhanced-review-btn"
                                onClick={() => handleCrewEnhancedReview(member, selectedSubmission.id)}
                                title={validation.status === 'verified' ? "View Verification Details (Read-Only)" : "Enhanced Review"}
                              >
                                <i className="fas fa-shield-alt"></i>
                                Enhanced Review
                              </button>
                              <button 
                                className="action-btn verify-btn"
                                onClick={() => handleCrewValidation(crewMemberId, selectedSubmission.id, 'verified')}
                                disabled={validation.status === 'verified'}
                              >
                                <i className="fas fa-check"></i>
                                VERIFY
                              </button>
                              <button 
                                className="action-btn invalid-btn"
                                onClick={() => handleCrewValidation(crewMemberId, selectedSubmission.id, 'invalid')}
                                disabled={validation.status === 'invalid'}
                              >
                                <i className="fas fa-times"></i>
                                INVALID
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Competency Licenses */}
                {selectedSubmission.competencyLicenses && selectedSubmission.competencyLicenses.length > 0 && (
                  <div className="detail-section">
                    <h4><i className="fas fa-certificate"></i> Competency Licenses</h4>
                    <div className="certificate-details-list">
                      {selectedSubmission.competencyLicenses.map((license, index) => {
                        const licenseId = license.id || `license_${index}`;
                        const fileUrl = getCertificateFileUrl(license);
                        const hasFile = !!fileUrl;
                        const licenseWithFile = hasFile ? { ...license, fileUrl } : license;
                        const validation = getCertificateValidationStatus(licenseId, selectedSubmission.id);
                        const expiryInfo = license.dateExpiry ? calculateTimeUntilExpiry(license.dateExpiry) : null;
                        const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                        
                        return (
                          <div 
                            key={index} 
                            id={`license-${selectedSubmission.id}-${licenseId}`}
                            className="certificate-detail-item"
                          >
                            <div className="cert-info">
                              <span className="cert-number">{index + 1}.</span>
                              <span className="cert-type">{license.licenseType || license.name || 'Competency License'}</span>
                              {license.dateExpiry && (
                                <span className="cert-expiry">Expires: {license.dateExpiry}</span>
                              )}
                              {expiryDisplay && (
                                <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                  {expiryDisplay.displayText}
                                </span>
                              )}
                              {license.status && (
                                <span className={`cert-status ${license.status.toLowerCase()}`}>{license.status}</span>
                              )}
                              <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                {hasFile ? 'File attached' : 'No file'}
                              </span>
                              <span className={`validation-status ${validation.status}`}>
                                {validation.status === 'verified' && <i className="fas fa-check-circle"></i>}
                                {validation.status === 'invalid' && <i className="fas fa-times-circle"></i>}
                                {validation.status === 'pending' && <i className="fas fa-clock"></i>}
                                {validation.status.charAt(0).toUpperCase() + validation.status.slice(1)}
                              </span>
                            </div>
                            <div className="cert-actions">
                              <div className="cert-buttons">
                                <div className="cert-action-row">
                                  {hasFile && (
                                    <button
                                      className="btn-view-document"
                                      onClick={() => window.open(fileUrl, '_blank')}
                                    >
                                      <i className="fas fa-file-download"></i> View File
                                    </button>
                                  )}
                                  <button
                                    className={`btn-view-cert enhanced ${hasFile ? 'has-file' : ''}`}
                                    onClick={() => handleViewCertificateEnhanced(licenseWithFile, selectedSubmission.id)}
                                    title={hasFile ? 'Enhanced review with attached file' : 'Enhanced review (no file detected)'}
                                  >
                                    <i className="fas fa-file-alt"></i> Enhanced Review
                                  </button>
                                </div>
                                <div className="validation-buttons">
                                  <button
                                    className="btn-verify"
                                    onClick={() => handleCertificateValidation(licenseId, selectedSubmission.id, 'verified')}
                                    disabled={validation.status === 'verified'}
                                  >
                                    <i className="fas fa-check"></i> VERIFY
                                  </button>
                                  <button
                                    className="btn-invalid"
                                    onClick={() => handleCertificateValidation(licenseId, selectedSubmission.id, 'invalid')}
                                    disabled={validation.status === 'invalid'}
                                  >
                                    <i className="fas fa-times"></i> INVALID
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Additional Licenses section removed */}


                {/* Submission Information */}
                <div className="detail-section submission-info-section">
                  <h4><i className="fas fa-info-circle"></i> Submission Information</h4>
                  <div className="detail-grid submission-info-grid">
                    <div className="detail-item submitted-card">
                      <strong><i className="fas fa-calendar-check"></i> Submitted:</strong>
                      <span className="submitted-value">{formatDate(selectedSubmission.submittedAt)}</span>
                    </div>
                    <div className="detail-item status-card">
                      <strong><i className="fas fa-tasks"></i> Status:</strong>
                      <span 
                        className="submission-status-badge"
                        style={{ backgroundColor: getStatusColor(selectedSubmission.submissionStatus) }}
                      >
                        {(selectedSubmission.submissionStatus || 'pending').toUpperCase()}
                      </span>
                    </div>
                    {selectedSubmission.reviewedAt && (
                      <div className="detail-item reviewed-card">
                        <strong><i className="fas fa-user-check"></i> Last Reviewed:</strong>
                        <span className="reviewed-value">{formatDate(selectedSubmission.reviewedAt)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Previous Review Comments */}
                {selectedSubmission.reviewComments && (
                  <div className="detail-section">
                    <h4><i className="fas fa-comments"></i> Previous Review Comments</h4>
                    <div className="previous-comments">
                      {selectedSubmission.reviewComments}
                    </div>
                  </div>
                )}
              </div>

              {/* Review Form */}
              {selectedSubmission.submissionStatus === 'pending' && (
                <div className="review-form-section">
                  <h4><i className="fas fa-edit"></i> Add Review Comments</h4>
                  <div className="review-form">
                    <textarea
                      id="reviewComments"
                      value={reviewComments}
                      onChange={(e) => setReviewComments(e.target.value)}
                      placeholder="Add your review comments here..."
                      rows={4}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions">
              {selectedSubmission.submissionStatus === 'approved' ? (
                <>
                  <div className="approved-status-message">
                    <i className="fas fa-check-circle"></i>
                    <span>This vessel submission has been approved</span>
                  </div>
                  <button 
                    className="btn-cancel"
                    onClick={() => setSelectedSubmission(null)}
                  >
                    Close
                  </button>
                </>
              ) : selectedSubmission.submissionStatus === 'declined' ? (
                <>
                  <div className="declined-status-message">
                    <i className="fas fa-times-circle"></i>
                    <span>This vessel submission has been declined</span>
                  </div>
                  <button 
                    className="btn-cancel"
                    onClick={() => setSelectedSubmission(null)}
                  >
                    Close
                  </button>
                </>
              ) : (
                <>
                  <button 
                    className="btn-approve-modal"
                    onClick={() => handleStatusUpdate(selectedSubmission.id, 'approved')}
                  >
                    <i className="fas fa-check"></i>
                    Approve Submission
                  </button>
                  <button 
                    className="btn-decline-modal"
                    onClick={() => handleStatusUpdate(selectedSubmission.id, 'declined')}
                  >
                    <i className="fas fa-times"></i>
                    Decline Submission
                  </button>
                  <button 
                    className="btn-cancel"
                    onClick={() => setSelectedSubmission(null)}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Certificate Viewer Modal */}
      {showCertificateViewer && selectedCertificate && (
        <div className="modal-overlay certificate-viewer-overlay">
          <div className="certificate-viewer-modal">
            <div className="certificate-viewer-header">
              <div className="cert-header-info">
                <h2><i className="fas fa-certificate"></i> Certificate Validation</h2>
                <p className="cert-type-title">{selectedCertificate.certificateType || selectedCertificate.name || 'Certificate'}</p>
              </div>
              <button 
                className="modal-close"
                onClick={() => setShowCertificateViewer(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="certificate-viewer-content">
              {/* Certificate Details */}
              <div className="cert-details-panel">
                <h3><i className="fas fa-info-circle"></i> Certificate Information</h3>
                <div className="cert-info-grid">
                  <div className="cert-detail">
                    <strong>Certificate Type:</strong>
                    <span>{selectedCertificate.certificateType || selectedCertificate.name || 'N/A'}</span>
                  </div>
                  <div className="cert-detail">
                    <strong>Certificate Number:</strong>
                    <span>{selectedCertificate.certificateNumber || 'N/A'}</span>
                  </div>
                  <div className="cert-detail">
                    <strong>Issuing Authority:</strong>
                    <span>{selectedCertificate.issuingAuthority || 'N/A'}</span>
                  </div>
                  <div className="cert-detail">
                    <strong>Date Issued:</strong>
                    <span>{selectedCertificate.dateIssued || selectedCertificate.dateOfIssue || 'N/A'}</span>
                  </div>
                  <div className="cert-detail">
                    <strong>Expiry Date:</strong>
                    <span>{selectedCertificate.dateExpiry || selectedCertificate.expiryDate || 'N/A'}</span>
                  </div>
                  <div className="cert-detail">
                    <strong>Status:</strong>
                    <span className={`cert-status ${selectedCertificate.status?.toLowerCase()}`}>
                      {selectedCertificate.status || 'Active'}
                    </span>
                  </div>
                </div>
                
                {selectedCertificate.remarks && (
                  <div className="cert-remarks">
                    <strong>Remarks:</strong>
                    <p>{selectedCertificate.remarks}</p>
                  </div>
                )}
              </div>

              {/* Document Viewer */}
              <div className="document-viewer-panel">
                <h3><i className="fas fa-file-alt"></i> Certificate Document</h3>
                <div className="document-viewer">
                  {(() => {
                    // Try to find matching file by certificate type or ID in certificate arrays
                    const matchingExpiryDoc = selectedSubmission?.expiryDocs?.find(doc => 
                      doc.certificateType === selectedCertificate.certificateType || 
                      doc.id === selectedCertificate.id
                    );
                    const matchingNoExpiryDoc = selectedSubmission?.noExpiryDocs?.find(doc => 
                      doc.certificateType === selectedCertificate.certificateType || 
                      doc.id === selectedCertificate.id
                    );
                    // NEW: Also check in expiryCertificates array where files might be stored
                    const matchingExpiryCert = selectedSubmission?.expiryCertificates?.find(cert => 
                      cert.certificateType === selectedCertificate.certificateType || 
                      cert.id === selectedCertificate.id
                    );
                    
                    // COMPREHENSIVE SEARCH: Look for files in ALL possible arrays and properties
                    console.log('=== COMPREHENSIVE FILE SEARCH ===');
                    console.log('Searching all submission properties for file URLs...');
                    
                    // Check all top-level properties that might contain files
                    const allSubmissionKeys = Object.keys(selectedSubmission || {});
                    const potentialFileKeys = allSubmissionKeys.filter(key => 
                      key.toLowerCase().includes('file') || 
                      key.toLowerCase().includes('doc') || 
                      key.toLowerCase().includes('cert') ||
                      key.toLowerCase().includes('url') ||
                      Array.isArray(selectedSubmission[key])
                    );
                    
                    console.log('Potential file-containing keys:', potentialFileKeys);
                    potentialFileKeys.forEach(key => {
                      const value = selectedSubmission[key];
                      console.log(`${key}:`, value);
                      if (Array.isArray(value)) {
                        value.forEach((item, index) => {
                          console.log(`  ${key}[${index}]:`, item);
                        });
                      }
                    });
                    console.log('=== END COMPREHENSIVE FILE SEARCH ===');
                    
                    // COMPREHENSIVE FILE SEARCH across all possible arrays
                    let foundFileUrl = null;
                    let foundFileName = null;
                    
                    // Search in all file-containing arrays for matching certificate type
                    const searchArrays = [
                      { name: 'expiryDocs', array: selectedSubmission?.expiryDocs },
                      { name: 'noExpiryDocs', array: selectedSubmission?.noExpiryDocs },
                      { name: 'endorsementDocs', array: selectedSubmission?.endorsementDocs },
                      { name: 'competencyLicenses', array: selectedSubmission?.competencyLicenses },
                      { name: 'licenses', array: selectedSubmission?.licenses },
                      { name: 'deckDepartment', array: selectedSubmission?.deckDepartment },
                      { name: 'officersCrew', array: selectedSubmission?.officersCrew }
                    ];
                    
                    console.log('🔍 Searching for certificate file across all arrays...');
                    
                    for (const searchArray of searchArrays) {
                      if (searchArray.array && Array.isArray(searchArray.array)) {
                        console.log(`Searching in ${searchArray.name}:`, searchArray.array);
                        
                        const foundFile = searchArray.array.find(item => {
                          // Check various matching criteria
                          const typeMatch = item.certificateType === selectedCertificate.certificateType;
                          const nameMatch = item.name === selectedCertificate.certificateType;
                          const idMatch = item.id === selectedCertificate.id;
                          const licenseTypeMatch = item.licenseType === selectedCertificate.certificateType;
                          
                          console.log(`  Checking item:`, item);
                          console.log(`  Type match: ${typeMatch}, Name match: ${nameMatch}, ID match: ${idMatch}, License match: ${licenseTypeMatch}`);
                          
                          return typeMatch || nameMatch || idMatch || licenseTypeMatch;
                        });
                        
                        if (foundFile) {
                          console.log(`✅ Found matching file in ${searchArray.name}:`, foundFile);
                          console.log(`🔍 Found file keys:`, Object.keys(foundFile));
                          console.log(`🔍 Found file details:`);
                          Object.keys(foundFile).forEach(key => {
                            console.log(`    ${key}:`, foundFile[key]);
                          });
                          
                          // Try all possible URL properties
                          foundFileUrl = foundFile.url || 
                                        foundFile.file?.url || 
                                        foundFile.downloadURL || 
                                        foundFile.cloudinaryUrl ||
                                        foundFile.fileUrl ||
                                        foundFile.licenseFile?.url ||
                                        foundFile.certificateFile?.url ||
                                        foundFile.documentUrl ||
                                        foundFile.attachmentUrl ||
                                        foundFile.uploadUrl ||
                                        foundFile.imageUrl ||
                                        foundFile.pdfUrl;
                                        
                          foundFileName = foundFile.name || 
                                         foundFile.fileName || 
                                         foundFile.file?.name ||
                                         foundFile.licenseFile?.name ||
                                         foundFile.certificateFile?.name;
                          
                          console.log(`🔍 Extracted URL:`, foundFileUrl);
                          console.log(`🔍 Extracted filename:`, foundFileName);
                          
                          if (foundFileUrl) {
                            console.log(`🎯 Using file URL from ${searchArray.name}:`, foundFileUrl);
                            break;
                          } else {
                            console.log(`❌ No URL found in ${searchArray.name} file object`);
                          }
                        }
                      }
                    }
                    
                    // Try multiple URL sources - comprehensive search including all possible property names
                    const docUrl = foundFileUrl ||
                                  selectedCertificate.url || 
                                  selectedCertificate.file?.url || 
                                  selectedCertificate.file?.file?.url ||
                                  selectedCertificate.cloudinaryUrl || 
                                  selectedCertificate.downloadURL ||
                                  selectedCertificate.file?.downloadURL ||
                                  selectedCertificate.fileUrl ||
                                  selectedCertificate.uploadUrl ||
                                  selectedCertificate.documentUrl ||
                                  selectedCertificate.attachmentUrl ||
                                  selectedCertificate.certificateUrl ||
                                  selectedCertificate.docUrl ||
                                  selectedCertificate.imageUrl ||
                                  selectedCertificate.pdfUrl ||
                                  selectedCertificate.document?.url ||
                                  selectedCertificate.attachment?.url ||
                                  selectedCertificate.upload?.url ||
                                  selectedCertificate.certificate?.url ||
                                  selectedCertificate.certificateFile?.url ||
                                  selectedCertificate.certificateDocument?.url ||
                                  // Check matching documents from separate arrays
                                  matchingExpiryDoc?.url ||
                                  matchingNoExpiryDoc?.url ||
                                  matchingExpiryDoc?.file?.url ||
                                  matchingNoExpiryDoc?.file?.url ||
                                  matchingExpiryDoc?.downloadURL ||
                                  matchingNoExpiryDoc?.downloadURL ||
                                  // NEW: Check matching certificate from expiryCertificates array
                                  matchingExpiryCert?.url ||
                                  matchingExpiryCert?.file?.url ||
                                  matchingExpiryCert?.downloadURL ||
                                  matchingExpiryCert?.cloudinaryUrl ||
                                  matchingExpiryCert?.fileUrl ||
                                  matchingExpiryCert?.documentUrl;
                    
                    const fileName = foundFileName ||
                                    selectedCertificate.file?.name || 
                                    selectedCertificate.fileName || 
                                    selectedCertificate.name || 
                                    selectedCertificate.document?.name ||
                                    selectedCertificate.certificateFile?.name ||
                                    matchingExpiryDoc?.name ||
                                    matchingNoExpiryDoc?.name ||
                                    matchingExpiryDoc?.file?.name ||
                                    matchingNoExpiryDoc?.file?.name ||
                                    matchingExpiryCert?.name ||
                                    matchingExpiryCert?.file?.name ||
                                    matchingExpiryCert?.fileName ||
                                    'certificate';
                    
                    const fileExtension = fileName.split('.').pop()?.toLowerCase();
                    
                    // Debug logging to help identify where the URL might be stored
                    console.log('=== COMPREHENSIVE DOCUMENT URL DEBUG ===');
                    console.log('Selected Certificate Full Object:', selectedCertificate);
                    console.log('Certificate Keys:', Object.keys(selectedCertificate));
                    console.log('Certificate Values:', Object.values(selectedCertificate));
                    console.log('Certificate Type:', selectedCertificate.certificateType);
                    console.log('Certificate ID:', selectedCertificate.id);
                    
                    // Check if this certificate has a matching file in the submission data
                    console.log('Checking submission for matching files...');
                    console.log('Submission expiryCertificates:', selectedSubmission?.expiryCertificates);
                    
                    // DETAILED INSPECTION of expiryCertificates array
                    if (selectedSubmission?.expiryCertificates && selectedSubmission.expiryCertificates.length > 0) {
                      console.log('=== EXPIRY CERTIFICATES ARRAY INSPECTION ===');
                      selectedSubmission.expiryCertificates.forEach((cert, index) => {
                        console.log(`Expiry Cert ${index + 1}:`, cert);
                        console.log(`Expiry Cert ${index + 1} keys:`, Object.keys(cert));
                        if (cert.certificateType === 'CERTIFICATE OF PUBLIC CONVENIENCE') {
                          console.log('🎯 FOUND PUBLIC CONVENIENCE CERTIFICATE:', cert);
                          console.log('🎯 PUBLIC CONVENIENCE CERT KEYS:', Object.keys(cert));
                          Object.keys(cert).forEach(key => {
                            console.log(`  🎯 ${key}:`, cert[key]);
                          });
                        }
                      });
                      console.log('=== END EXPIRY CERTIFICATES INSPECTION ===');
                    }
                    console.log('Submission noExpiryDocs:', selectedSubmission?.noExpiryDocs);
                    console.log('Submission expiryDocs:', selectedSubmission?.expiryDocs);
                    console.log('Submission endorsementDocs:', selectedSubmission?.endorsementDocs);
                    
                    console.log('Matching expiry doc:', matchingExpiryDoc);
                    console.log('Matching no expiry doc:', matchingNoExpiryDoc);
                    console.log('Matching expiry cert:', matchingExpiryCert);
                    
                    // DETAILED INSPECTION of the matching certificate
                    if (matchingExpiryCert) {
                      console.log('=== DETAILED MATCHING CERTIFICATE INSPECTION ===');
                      console.log('Matching cert keys:', Object.keys(matchingExpiryCert));
                      console.log('Matching cert values:', Object.values(matchingExpiryCert));
                      Object.keys(matchingExpiryCert).forEach(key => {
                        console.log(`  ${key}:`, matchingExpiryCert[key]);
                      });
                      console.log('=== END DETAILED INSPECTION ===');
                    } else {
                      console.log('No matching certificate found in expiryCertificates array');
                    }
                    
                    console.log('Trying URL sources:');
                    console.log('  url:', selectedCertificate.url);
                    console.log('  file?.url:', selectedCertificate.file?.url);
                    console.log('  cloudinaryUrl:', selectedCertificate.cloudinaryUrl);
                    console.log('  downloadURL:', selectedCertificate.downloadURL);
                    console.log('  certificateUrl:', selectedCertificate.certificateUrl);
                    console.log('  docUrl:', selectedCertificate.docUrl);
                    console.log('  matchingExpiryDoc?.url:', matchingExpiryDoc?.url);
                    console.log('  matchingNoExpiryDoc?.url:', matchingNoExpiryDoc?.url);
                    console.log('  matchingExpiryCert?.url:', matchingExpiryCert?.url);
                    console.log('  matchingExpiryCert?.file?.url:', matchingExpiryCert?.file?.url);
                    console.log('  matchingExpiryCert?.downloadURL:', matchingExpiryCert?.downloadURL);
                    console.log('  COMPREHENSIVE SEARCH RESULTS:');
                    console.log('    foundFileUrl:', foundFileUrl);
                    console.log('    foundFileName:', foundFileName);
                    console.log('  Final resolved URL:', docUrl);
                    console.log('=== END COMPREHENSIVE URL DEBUG ===');
                    
                    // Return early if no document URL found
                    if (!docUrl) {
                      return (
                        <div className="no-document">
                          <div className="no-document-header">
                            <i className="fas fa-file-slash"></i>
                            <h4>Missing Certificate Document</h4>
                          </div>
                          <div className="no-document-content">
                            <p><strong>Certificate:</strong> {selectedCertificate.certificateType}</p>
                            <p><strong>Status:</strong> Document file not found</p>
                            <p><strong>Issue:</strong> The certificate metadata exists but no file was uploaded or the file upload failed.</p>
                          </div>
                          
                          <div className="missing-file-actions">
                            <div className="action-item">
                              <i className="fas fa-exclamation-triangle" style={{color: '#ff6b35'}}></i>
                              <span><strong>Action Required:</strong> Request the client to re-upload this certificate document.</span>
                            </div>
                            <div className="action-item">
                              <i className="fas fa-info-circle" style={{color: '#4285f4'}}></i>
                              <span>This certificate cannot be validated without the supporting document.</span>
                            </div>
                          </div>
                          
                          <div className="missing-file-recommendations">
                            <h5>Recommended Actions:</h5>
                            <ul>
                              <li>Contact the vessel owner to provide the missing certificate document</li>
                              <li>Mark this submission as "Pending" until the document is provided</li>
                              <li>Add a review comment requesting the specific missing document</li>
                            </ul>
                          </div>
                          
                          <div className="debug-info" style={{marginTop: '15px', fontSize: '12px', color: '#666'}}>
                            <details>
                              <summary>Technical Debug Info (Click to expand)</summary>
                              <div style={{marginTop: '5px', fontSize: '10px'}}>
                                <p><strong>Certificate Data:</strong></p>
                                <pre style={{background: '#f5f5f5', padding: '5px', borderRadius: '3px', overflow: 'auto', maxHeight: '200px'}}>
                                  {JSON.stringify(selectedCertificate, null, 2)}
                                </pre>
                                <p style={{marginTop: '10px'}}><strong>File Search Results:</strong></p>
                                <ul style={{margin: '5px 0', paddingLeft: '15px'}}>
                                  <li>expiryCertificates: {selectedSubmission?.expiryCertificates ? `Array(${selectedSubmission.expiryCertificates.length})` : 'undefined'}</li>
                                  <li>expiryDocs: {selectedSubmission?.expiryDocs ? `Array(${selectedSubmission.expiryDocs.length})` : 'undefined'}</li>
                                  <li>noExpiryDocs: {selectedSubmission?.noExpiryDocs ? `Array(${selectedSubmission.noExpiryDocs.length})` : 'undefined'}</li>
                                </ul>
                              </div>
                            </details>
                          </div>
                        </div>
                      );
                    }
                    
                    return (
                      <div className="document-preview">
                        {(() => {
                          // Handle different file types
                          if (fileExtension === 'pdf') {
                            return (
                              <div className="pdf-viewer">
                                <iframe
                                  src={`${docUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                                  title="Certificate PDF"
                                  className="document-iframe"
                                  frameBorder="0"
                                />
                                <div className="pdf-fallback">
                                  <p>PDF not displaying? <a href={docUrl} target="_blank" rel="noopener noreferrer">Click here to open</a></p>
                                </div>
                              </div>
                            );
                          } else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(fileExtension)) {
                            return (
                              <div className="image-viewer">
                                <img
                                  src={docUrl}
                                  alt="Certificate Document"
                                  className="certificate-image"
                                  onError={(e) => {
                                    e.target.style.display = 'none';
                                    e.target.nextSibling.style.display = 'block';
                                  }}
                                />
                                <div className="image-error" style={{display: 'none'}}>
                                  <i className="fas fa-exclamation-triangle"></i>
                                  <p>Unable to load image</p>
                                  <a href={docUrl} target="_blank" rel="noopener noreferrer">View Original</a>
                                </div>
                              </div>
                            );
                          } else {
                            return (
                              <div className="generic-file-viewer">
                                <div className="file-icon">
                                  <i className="fas fa-file-alt"></i>
                                </div>
                                <div className="file-info">
                                  <h4>{fileName || 'Certificate Document'}</h4>
                                  <p>File type: {fileExtension?.toUpperCase() || 'Unknown'}</p>
                                  <p>This file type cannot be previewed directly.</p>
                                </div>
                              </div>
                            );
                          }
                        })()}
                        
                        <div className="document-actions">
                          <a
                            href={docUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-open-external"
                          >
                            <i className="fas fa-external-link-alt"></i> Open in New Tab
                          </a>
                          <a
                            href={docUrl}
                            download={fileName}
                            className="btn-download"
                          >
                            <i className="fas fa-download"></i> Download
                          </a>
                          <button
                            className="btn-zoom"
                            onClick={() => {
                              const img = document.querySelector('.certificate-image');
                              if (img) {
                                if (img.style.transform === 'scale(1.5)') {
                                  img.style.transform = 'scale(1)';
                                } else {
                                  img.style.transform = 'scale(1.5)';
                                }
                              }
                            }}
                          >
                            <i className="fas fa-search-plus"></i> Zoom
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Validation Checklist */}
              <div className="validation-checklist-panel">
                <h3><i className="fas fa-clipboard-check"></i> Validation Checklist</h3>
                <div className="checklist">
                  <div className="checklist-section">
                    <h4>Document Authenticity</h4>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Document appears to be genuine (no signs of tampering)</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Issuing authority is legitimate and recognized</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Certificate number format matches authority standards</span>
                    </label>
                  </div>
                  
                  <div className="checklist-section">
                    <h4>Content Validation</h4>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>All required fields are properly filled</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Dates are logical (issue date before expiry)</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Certificate is currently valid (not expired)</span>
                    </label>
                  </div>
                  
                  <div className="checklist-section">
                    <h4>Vessel Compliance</h4>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Certificate matches vessel type and specifications</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>IMO number matches vessel registration</span>
                    </label>
                    <label className="checklist-item">
                      <input type="checkbox" />
                      <span>Certificate scope covers intended operations</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Validation Actions */}
            <div className="certificate-validation-actions">
              <div className="validation-notes">
                <label htmlFor="validationNotes">Validation Notes:</label>
                <textarea
                  id="validationNotes"
                  placeholder="Add notes about certificate validation..."
                  rows="3"
                />
              </div>
              
              <div className="validation-buttons">
                <button
                  className="btn-verify-cert"
                  onClick={() => {
                    const certId = selectedCertificate.id || `cert_${Date.now()}`;
                    const notes = document.getElementById('validationNotes').value;
                    handleCertificateValidation(certId, selectedCertificate.submissionId, 'verified', notes);
                    setShowCertificateViewer(false);
                  }}
                >
                  <i className="fas fa-check-circle"></i>
                  Mark as Verified
                </button>
                <button
                  className="btn-reject-cert"
                  onClick={() => {
                    const certId = selectedCertificate.id || `cert_${Date.now()}`;
                    const notes = document.getElementById('validationNotes').value;
                    handleCertificateValidation(certId, selectedCertificate.submissionId, 'invalid', notes);
                    setShowCertificateViewer(false);
                  }}
                >
                  <i className="fas fa-times-circle"></i>
                  Mark as Invalid
                </button>
                <button
                  className="btn-cancel-validation"
                  onClick={() => setShowCertificateViewer(false)}
                >
                  <i className="fas fa-arrow-left"></i>
                  Back to Review
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enhanced Certificate Validation Modal */}
      {showEnhancedValidation && selectedCertificate && (
        <CertificateValidationModal
          certificate={selectedCertificate}
          isOpen={showEnhancedValidation}
          onClose={() => {
            setShowEnhancedValidation(false);
            setSelectedCertificate(null);
          }}
          onApprove={approveCertificate}
          onReject={rejectCertificate}
          currentUser={user}
          isReadOnly={(() => {
            if (!selectedSubmission || !selectedCertificate) return false;
            const validationKey = `${selectedSubmission.id}_${selectedCertificate.id}`;
            const validation = certificateValidation[validationKey];
            return validation?.status === 'verified' || validation?.status === 'invalid';
          })()}
        />
      )}

      {/* Verification Guidelines Modal */}
      <VerificationGuidelines
        isOpen={showGuidelines}
        onClose={() => setShowGuidelines(false)}
      />
    </div>
  );
};

export default AdminReview;

