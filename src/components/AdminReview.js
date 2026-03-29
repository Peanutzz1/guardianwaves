import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { auth, db } from '../firebase';
import { collection, query, orderBy, getDocs, updateDoc, doc, addDoc, getDoc, onSnapshot } from 'firebase/firestore';
import certificateVerificationService from '../services/certificateVerificationService';
import { calculateTimeUntilExpiry, formatExpiryDisplay } from '../utils/expiryUtils';
import loggingService from '../services/loggingService';
import { vesselNotificationService } from '../services/vesselNotificationService';
import documentReviewService from '../services/documentReviewService'; // ⭐ NEW - Document notifications
import archiveService from '../services/archiveService'; // Archive declined vessels
import { sendVesselApprovalEmail } from '../services/vesselApprovalEmailService'; // Email notification for approvals
import '../styles/admin-review.css';
import '../styles/review-modal.css';
import '../styles/certificate-validation.css';
import AdminMenu from './admin/AdminMenu';

const AdminReview = () => {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [reviewComments, setReviewComments] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // all, pending, approved, declined
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // newest, oldest, name
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [lastVerifiedCertificate, setLastVerifiedCertificate] = useState(null); // Track last verified cert for scrolling
  const [showCertificateViewer, setShowCertificateViewer] = useState(false);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [certificateValidation, setCertificateValidation] = useState({});
  const [verificationHistory, setVerificationHistory] = useState([]);
  const [userEmail, setUserEmail] = useState(null);
  const [activeReviewTab, setActiveReviewTab] = useState('vessel-info'); // Tab navigation for review modal
  const [certificatesSearch, setCertificatesSearch] = useState(''); // Search for certificates tab
  const [officersCrewSearch, setOfficersCrewSearch] = useState(''); // Search for officers & crew tab
  const [licensesSearch, setLicensesSearch] = useState(''); // Search for licenses tab
  const [certificatesFilter, setCertificatesFilter] = useState('all'); // Filter for certificates: all, valid, expired, pending
  const [officersCrewFilter, setOfficersCrewFilter] = useState('all'); // Filter for crew: all, valid, expired
  const [licensesFilter, setLicensesFilter] = useState('all'); // Filter for licenses: all, valid, expired, pending
  const [lastUpdateTime, setLastUpdateTime] = useState(null); // Track last real-time update
  const [isRealtimeActive, setIsRealtimeActive] = useState(false); // Track if real-time listener is active
  const [showRealtimeUpdateNotification, setShowRealtimeUpdateNotification] = useState(false); // Show notification when selected submission is updated
  const [highlightedCrewMemberId, setHighlightedCrewMemberId] = useState(null); // Track which crew member to highlight
  const [highlightedCertificateId, setHighlightedCertificateId] = useState(null); // Track which certificate to highlight
  const [highlightedLicenseId, setHighlightedLicenseId] = useState(null); // Track which license to highlight
  const archivedVesselIdsRef = useRef(new Set()); // Store archived vessel IDs in a ref
  const previousOfficersCrewRef = useRef(null); // Track previous officersCrew array to detect changes
  const previousCompetencyCertificatesRef = useRef(null); // Track previous competencyCertificates array to detect changes
  const previousCompetencyLicensesRef = useRef(null); // Track previous competencyLicenses array to detect changes

  // Helper function to normalize status class names for CSS
  const getStatusClassName = (status) => {
    if (!status) return '';
    // Convert to lowercase and replace spaces with hyphens
    let className = status.toLowerCase().replace(/\s+/g, '-');
    // Handle special cases with parentheses: "VALID (WARNING)" -> "valid-warning"
    className = className.replace(/\(/g, '-').replace(/\)/g, '').replace(/-+/g, '-');
    // Remove trailing hyphens
    className = className.replace(/-$/, '');
    return className;
  };

  const getCertificateFileUrl = (certificate) => {
    if (!certificate) return null;

    // First check for photoUrls array (multiple photos support)
    if (Array.isArray(certificate.photoUrls) && certificate.photoUrls.length > 0) {
      return certificate.photoUrls[0]; // Return first photo for backward compatibility
    }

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

  // Helper function to get expiry date from competency certificate (checking all possible fields)
  const getCompetencyCertificateExpiryDate = (cert) => {
    if (!cert) return null;
    // Check all possible expiry date fields (matching mobile app behavior)
    return cert.certificateExpiry || 
           cert.seafarerIdExpiry || 
           cert.expiryDate || 
           cert.dateExpiry || 
           cert.dateExpiration || 
           cert.expirationDate || 
           null;
  };

  // Helper function to get expiry date from Officers & Crew (checking all possible fields)
  const getOfficerCrewExpiryDate = (member) => {
    if (!member) return null;
    // Check all possible expiry date fields (matching mobile app behavior)
    // For SIRB: seafarerIdExpiry is primary, but also check other fields
    return member.seafarerIdExpiry || 
           member.expiryDate || 
           member.dateExpiry || 
           member.dateExpiration || 
           member.expirationDate || 
           null;
  };

  // Helper function to get expiry date from License (checking all possible fields)
  const getLicenseExpiryDate = (license) => {
    if (!license) return null;
    // Check licenseExpiry FIRST (what mobile app primarily uses), then other fields
    // Mobile app saves to licenseExpiry and expiryDate, but NOT dateExpiry
    return license.licenseExpiry || 
           license.expiryDate || 
           license.dateExpiry || 
           license.dateExpiration || 
           license.expirationDate || 
           null;
  };

  const fetchSubmissions = useCallback(async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      
      // Initialize archived vessel IDs ref
      archivedVesselIdsRef.current.clear();
      
      // First, fetch archived vessels once to populate the ref
      const archivedSnapshot = await getDocs(collection(db, 'archivedVessels'));
      archivedSnapshot.docs.forEach(doc => {
        const data = doc.data();
        if (data.status === 'archived') {
          // Check both field names - declined vessels use originalVesselId, others use originalEntityId
          const originalId = data.originalEntityId || data.originalVesselId;
          if (originalId) {
            archivedVesselIdsRef.current.add(originalId);
          }
        }
      });
      console.log('📊 AdminReview - Initial archived vessel IDs:', Array.from(archivedVesselIdsRef.current));
      
      // Set up real-time listener for archived vessels
      const archivedQuery = query(collection(db, 'archivedVessels'));
      const archivedUnsubscribe = onSnapshot(
        archivedQuery,
        (archivedSnapshot) => {
          archivedVesselIdsRef.current.clear();
          archivedSnapshot.docs.forEach(doc => {
            const data = doc.data();
            if (data.status === 'archived') {
              // Check both field names - declined vessels use originalVesselId, others use originalEntityId
              const originalId = data.originalEntityId || data.originalVesselId;
              if (originalId) {
                archivedVesselIdsRef.current.add(originalId);
              }
            }
          });
          console.log('📊 AdminReview - Updated archived vessel IDs:', Array.from(archivedVesselIdsRef.current));
        },
        (error) => {
          console.error('Error in archived vessels listener:', error);
        }
      );
      
      // Set up real-time listener for vessels
      const vesselsQuery = query(
        collection(db, 'vessels'), 
        orderBy('submittedAt', 'desc')
      );
      
      const unsubscribe = onSnapshot(
        vesselsQuery,
        (vesselsSnapshot) => {
          console.log('🔄 Real-time vessel update received in AdminReview');
          
          const submissionsData = [];
          vesselsSnapshot.forEach((doc) => {
            const vessel = doc.data();
            
            // Skip archived vessels using the ref
            if (archivedVesselIdsRef.current.has(doc.id) || vessel.isSoftDeleted) {
              console.log(`🚫 AdminReview - Filtering out archived vessel: ${vessel.vesselName} (${doc.id})`);
              return;
            }
            
            submissionsData.push({
              id: doc.id,
              ...vessel
            });
          });
          
          setSubmissions(submissionsData);
          setLastUpdateTime(new Date());
          setIsRealtimeActive(true);
          setLoading(false);
          
          console.log(`✅ AdminReview - Updated ${submissionsData.length} submissions at ${new Date().toLocaleTimeString()}`);
        },
        (error) => {
          console.error('Error in real-time vessel listener:', error);
          setIsRealtimeActive(false);
          setLoading(false);
        }
      );
      
      // Return cleanup function for both listeners
      return () => {
        if (unsubscribe) unsubscribe();
        if (archivedUnsubscribe) archivedUnsubscribe();
      };
    } catch (error) {
      console.error('Error setting up submissions listener:', error);
      setIsRealtimeActive(false);
      setLoading(false);
      return null;
    }
  }, [user]);

  useEffect(() => {
    let unsubscribe = null;
    
    if (user) {
      fetchSubmissions().then((unsub) => {
        unsubscribe = unsub;
      });
    }
    
    // Cleanup listener on unmount or when user changes
    return () => {
      if (unsubscribe) {
        console.log('🧹 Cleaning up AdminReview vessel listener');
        unsubscribe();
      }
    };
  }, [user, fetchSubmissions]);

  // Reset tab and search when a new submission is selected
  useEffect(() => {
    if (selectedSubmission) {
      setActiveReviewTab('vessel-info');
      setCertificatesSearch('');
      setOfficersCrewSearch('');
      setLicensesSearch('');
      setCertificatesFilter('all');
      setOfficersCrewFilter('all');
      setLicensesFilter('all');
      
      // Initialize previous arrays references
      previousOfficersCrewRef.current = selectedSubmission.officersCrew ? 
        JSON.parse(JSON.stringify(selectedSubmission.officersCrew)) : null;
      previousCompetencyCertificatesRef.current = selectedSubmission.competencyCertificates ? 
        JSON.parse(JSON.stringify(selectedSubmission.competencyCertificates)) : null;
      previousCompetencyLicensesRef.current = selectedSubmission.competencyLicenses ? 
        JSON.parse(JSON.stringify(selectedSubmission.competencyLicenses)) : null;
      setHighlightedCrewMemberId(null); // Reset highlights
      setHighlightedCertificateId(null);
      setHighlightedLicenseId(null);
    }
  }, [selectedSubmission?.id]); // Only reset when vessel ID changes, not on every update

  // Helper function to safely get timestamp value (handles Firestore Timestamp or string)
  const getTimestampValue = (timestamp) => {
    if (!timestamp) return null;
    // If it's a Firestore Timestamp, use toMillis()
    if (typeof timestamp.toMillis === 'function') {
      return timestamp.toMillis();
    }
    // If it's a string, convert to milliseconds
    if (typeof timestamp === 'string') {
      return new Date(timestamp).getTime();
    }
    // If it's already a number (milliseconds), return as is
    if (typeof timestamp === 'number') {
      return timestamp;
    }
    return null;
  };

  // Update selectedSubmission in real-time when submissions array is updated
  useEffect(() => {
    if (selectedSubmission && submissions.length > 0) {
      const updatedSubmission = submissions.find(sub => sub.id === selectedSubmission.id);
      if (updatedSubmission) {
        // Check if relevant data has changed (officersCrew, competencyCertificates, competencyLicenses, etc.)
        const officersCrewChanged = JSON.stringify(updatedSubmission.officersCrew) !== JSON.stringify(selectedSubmission.officersCrew);
        const competencyCertificatesChanged = JSON.stringify(updatedSubmission.competencyCertificates) !== JSON.stringify(selectedSubmission.competencyCertificates);
        const competencyLicensesChanged = JSON.stringify(updatedSubmission.competencyLicenses) !== JSON.stringify(selectedSubmission.competencyLicenses);
        const expiryCertificatesChanged = JSON.stringify(updatedSubmission.expiryCertificates) !== JSON.stringify(selectedSubmission.expiryCertificates);
        const lastUpdatedChanged = getTimestampValue(updatedSubmission.lastUpdated) !== getTimestampValue(selectedSubmission.lastUpdated);
        
        if (officersCrewChanged || competencyCertificatesChanged || competencyLicensesChanged || 
            expiryCertificatesChanged || lastUpdatedChanged) {
          console.log('🔄 AdminReview - Updating selectedSubmission with real-time data');
          console.log('   Changes detected:', {
            officersCrew: officersCrewChanged,
            competencyCertificates: competencyCertificatesChanged,
            competencyLicenses: competencyLicensesChanged,
            expiryCertificates: expiryCertificatesChanged,
            lastUpdated: lastUpdatedChanged
          });
          
          // Helper function to find changed/added items in an array
          const findChangedItem = (previousArray, newArray, getIdFn, getMatchFn) => {
            if (!previousArray || !newArray) return null;
            
            // Check for new additions
            const newItems = newArray.filter(newItem => {
              const exists = previousArray.some(oldItem => getMatchFn(oldItem, newItem));
              return !exists;
            });
            
            if (newItems.length > 0) {
              // Return the newest item (highest ID)
              return newItems.reduce((latest, current) => {
                const latestId = getIdFn(latest) || 0;
                const currentId = getIdFn(current) || 0;
                return currentId > latestId ? current : latest;
              });
            }
            
            // Check for updates (same ID but different content)
            for (const newItem of newArray) {
              const oldItem = previousArray.find(old => getMatchFn(old, newItem));
              if (oldItem) {
                // Compare content to see if it was updated
                const oldContent = JSON.stringify(oldItem);
                const newContent = JSON.stringify(newItem);
                if (oldContent !== newContent) {
                  return newItem; // This item was updated
                }
              }
            }
            
            return null;
          };
          
          // Detect changes in Officers & Crew (SIRB)
          if (officersCrewChanged && previousOfficersCrewRef.current) {
            const changedMember = findChangedItem(
              previousOfficersCrewRef.current,
              updatedSubmission.officersCrew || [],
              (member) => member.id,
              (oldMember, newMember) => {
                if (oldMember.id && newMember.id) {
                  return oldMember.id === newMember.id;
                }
                return oldMember.name === newMember.name && 
                       oldMember.position === newMember.position;
              }
            );
            
            if (changedMember) {
              const memberId = changedMember.id || `crew_${(updatedSubmission.officersCrew || []).indexOf(changedMember)}`;
              setHighlightedCrewMemberId(memberId);
              
              // Switch to Officers & Crew tab if not already there
              if (activeReviewTab !== 'officers-crew') {
                setActiveReviewTab('officers-crew');
              }
              
              // Clear any search/filter that might hide the member
              setOfficersCrewSearch('');
              setOfficersCrewFilter('all');
              
              // Scroll to the member after a short delay
              setTimeout(() => {
                const element = document.getElementById(`crew-member-${memberId}`);
                if (element) {
                  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => {
                    setHighlightedCrewMemberId(null);
                  }, 5000);
                }
              }, 300);
              
              console.log('📍 AdminReview - Crew member changed, scrolling to:', memberId);
            }
          }
          
          // Detect changes in Competency Certificates (COC)
          if (competencyCertificatesChanged && previousCompetencyCertificatesRef.current) {
            const changedCert = findChangedItem(
              previousCompetencyCertificatesRef.current,
              updatedSubmission.competencyCertificates || [],
              (cert) => cert.id,
              (oldCert, newCert) => {
                if (oldCert.id && newCert.id) {
                  return oldCert.id === newCert.id;
                }
                return oldCert.name === newCert.name && 
                       oldCert.position === newCert.position;
              }
            );
            
            if (changedCert) {
              const certId = changedCert.id || `competency_cert_${(updatedSubmission.competencyCertificates || []).indexOf(changedCert)}`;
              setHighlightedCertificateId(certId);
              
              // Switch to Officers & Crew tab (COC is shown there)
              if (activeReviewTab !== 'officers-crew') {
                setActiveReviewTab('officers-crew');
              }
              
              // Clear any search/filter
              setOfficersCrewSearch('');
              setOfficersCrewFilter('all');
              
              // Scroll to the certificate after a short delay
              setTimeout(() => {
                const element = document.getElementById(`cert-${updatedSubmission.id}-competency_${certId}`);
                if (!element) {
                  // Try alternative ID format
                  const altElement = document.getElementById(`cert-${updatedSubmission.id}-competency_cert_${(updatedSubmission.competencyCertificates || []).indexOf(changedCert)}`);
                  if (altElement) {
                    altElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => {
                      setHighlightedCertificateId(null);
                    }, 5000);
                  }
                } else {
                  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => {
                    setHighlightedCertificateId(null);
                  }, 5000);
                }
              }, 300);
              
              console.log('📍 AdminReview - COC certificate changed, scrolling to:', certId);
            }
          }
          
          // Detect changes in Competency Licenses
          if (competencyLicensesChanged && previousCompetencyLicensesRef.current) {
            const changedLicense = findChangedItem(
              previousCompetencyLicensesRef.current,
              updatedSubmission.competencyLicenses || [],
              (license) => license.id,
              (oldLicense, newLicense) => {
                if (oldLicense.id && newLicense.id) {
                  return oldLicense.id === newLicense.id;
                }
                return oldLicense.name === newLicense.name && 
                       oldLicense.licenseType === newLicense.licenseType;
              }
            );
            
            if (changedLicense) {
              const licenseId = changedLicense.id || `competency_license_${(updatedSubmission.competencyLicenses || []).indexOf(changedLicense)}`;
              setHighlightedLicenseId(licenseId);
              
              // Switch to Licenses tab if not already there
              if (activeReviewTab !== 'licenses') {
                setActiveReviewTab('licenses');
              }
              
              // Clear any search/filter
              setLicensesSearch('');
              setLicensesFilter('all');
              
              // Scroll to the license after a short delay
              setTimeout(() => {
                const element = document.getElementById(`license-${updatedSubmission.id}-license_${licenseId}`);
                if (!element) {
                  // Try alternative ID format
                  const altElement = document.getElementById(`license-${updatedSubmission.id}-competency_license_${(updatedSubmission.competencyLicenses || []).indexOf(changedLicense)}`);
                  if (altElement) {
                    altElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => {
                      setHighlightedLicenseId(null);
                    }, 5000);
                  }
                } else {
                  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => {
                    setHighlightedLicenseId(null);
                  }, 5000);
                }
              }, 300);
              
              console.log('📍 AdminReview - License changed, scrolling to:', licenseId);
            }
          }
          
          // Update previous arrays references
          previousOfficersCrewRef.current = updatedSubmission.officersCrew ? 
            JSON.parse(JSON.stringify(updatedSubmission.officersCrew)) : null;
          previousCompetencyCertificatesRef.current = updatedSubmission.competencyCertificates ? 
            JSON.parse(JSON.stringify(updatedSubmission.competencyCertificates)) : null;
          previousCompetencyLicensesRef.current = updatedSubmission.competencyLicenses ? 
            JSON.parse(JSON.stringify(updatedSubmission.competencyLicenses)) : null;
          
          setSelectedSubmission(updatedSubmission);
          
          // Show notification that data was updated
          setShowRealtimeUpdateNotification(true);
          setTimeout(() => {
            setShowRealtimeUpdateNotification(false);
          }, 3000); // Hide after 3 seconds
        }
      }
    }
  }, [submissions, selectedSubmission?.id]);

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
        // Debug: Log submission structure to check for photoUrls
        console.log('📋 Selected submission:', targetSubmission.vesselName);
        console.log('📋 Submission ID:', targetSubmission.id);
        console.log('📋 All submission keys:', Object.keys(targetSubmission));
        
        // Check for photoUrls in various arrays
        if (targetSubmission.expiryCertificates) {
          console.log('📋 expiryCertificates:', targetSubmission.expiryCertificates.length, 'items');
          targetSubmission.expiryCertificates.forEach((cert, idx) => {
            if (cert.photoUrls) {
              console.log(`   ✅ Certificate ${idx} (${cert.certificateType || cert.name}) has photoUrls:`, cert.photoUrls);
            }
          });
        }
        if (targetSubmission.competencyCertificates) {
          console.log('📋 competencyCertificates:', targetSubmission.competencyCertificates.length, 'items');
          targetSubmission.competencyCertificates.forEach((cert, idx) => {
            if (cert.photoUrls) {
              console.log(`   ✅ Certificate ${idx} (${cert.name || cert.position}) has photoUrls:`, cert.photoUrls);
            }
          });
        }
        if (targetSubmission.officersCrew) {
          console.log('📋 officersCrew:', targetSubmission.officersCrew.length, 'items');
          targetSubmission.officersCrew.forEach((member, idx) => {
            if (member.photoUrls) {
              console.log(`   ✅ Crew ${idx} (${member.name || member.position}) has photoUrls:`, member.photoUrls);
            }
          });
        }
        if (targetSubmission.competencyLicenses) {
          console.log('📋 competencyLicenses:', targetSubmission.competencyLicenses.length, 'items');
          targetSubmission.competencyLicenses.forEach((license, idx) => {
            if (license.photoUrls) {
              console.log(`   ✅ License ${idx} (${license.name || license.licenseType}) has photoUrls:`, license.photoUrls);
            }
          });
        }
        
        setSelectedSubmission(targetSubmission);
        // Clear URL parameter to avoid auto-selecting again
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [submissions]);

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

        // Send email notification when vessel is approved
        if (newStatus === 'approved') {
          try {
            const vesselName = submission.vesselName || 'Unknown Vessel';
            const userId = submission.userId;

            if (userId) {
              // Fetch client email from client collection
              let clientEmail = null;
              let clientName = null;

              try {
                // Try to get from 'client' collection first
                const clientDoc = await getDoc(doc(db, 'client', userId));
                if (clientDoc.exists()) {
                  const clientData = clientDoc.data();
                  clientEmail = clientData.email;
                  clientName = clientData.name || clientData.displayName || clientData.username;
                } else {
                  // Try 'users' collection as fallback
                  const userDoc = await getDoc(doc(db, 'users', userId));
                  if (userDoc.exists()) {
                    const userData = userDoc.data();
                    clientEmail = userData.email;
                    clientName = userData.name || userData.displayName || userData.username;
                  }
                }
              } catch (emailFetchError) {
                console.error('❌ Error fetching client email:', emailFetchError);
              }

              if (clientEmail) {
                console.log('📧 Sending approval email notification to:', clientEmail);
                const emailResult = await sendVesselApprovalEmail(
                  submissionId,
                  vesselName,
                  clientEmail,
                  clientName
                );

                if (emailResult.success) {
                  console.log('✅ Approval email notification sent successfully');
                } else {
                  console.warn('⚠️ Failed to send approval email notification:', emailResult.error);
                  // Don't fail the approval process if email fails
                }
              } else {
                console.warn('⚠️ Client email not found for userId:', userId);
              }
            } else {
              console.warn('⚠️ No userId found for vessel:', submissionId);
            }
          } catch (emailError) {
            console.error('❌ Error sending approval email notification:', emailError);
            // Don't fail the approval process if email fails
          }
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

      // Log admin action - always use 'admin' role for audit logs
      // This ensures the action appears in admin audit logs
      await loggingService.logAdminEvent(
        newStatus === 'approved' ? 'VESSEL_APPROVED' : 'VESSEL_REJECTED',
        user?.uid,
        user?.email,
        'admin', // Always use 'admin' for regular admin actions (not super_admin)
        `${newStatus === 'approved' ? 'Approved' : 'Rejected'} vessel submission: ${submission?.vesselName || 'Unknown Vessel'}`,
        {
          submissionId,
          vesselId: submissionId,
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

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterStatus, searchQuery, startDate, endDate, sortBy]);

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
      
      // Date filter
      let dateMatch = true;
      if (startDate || endDate) {
        const submissionDate = submission.submittedAt ? new Date(submission.submittedAt) : null;
        if (!submissionDate) {
          dateMatch = false;
        } else {
          const submissionDateOnly = new Date(submissionDate.getFullYear(), submissionDate.getMonth(), submissionDate.getDate());
          
          if (startDate && endDate) {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const startDateOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
            const endDateOnly = new Date(end.getFullYear(), end.getMonth(), end.getDate());
            dateMatch = submissionDateOnly >= startDateOnly && submissionDateOnly <= endDateOnly;
          } else if (startDate) {
            const start = new Date(startDate);
            const startDateOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
            dateMatch = submissionDateOnly >= startDateOnly;
          } else if (endDate) {
            const end = new Date(endDate);
            const endDateOnly = new Date(end.getFullYear(), end.getMonth(), end.getDate());
            dateMatch = submissionDateOnly <= endDateOnly;
          }
        }
      }
      
      return statusMatch && searchMatch && dateMatch;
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

  // Pagination calculations
  const totalPages = Math.ceil(filteredSubmissions.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedSubmissions = filteredSubmissions.slice(startIndex, endIndex);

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
    console.log('Certificate being viewed:', {
      name: certificate.name,
      certificateType: certificate.certificateType,
      id: certificate.id,
      position: certificate.position,
      licenseType: certificate.licenseType,
      photoUrls: certificate.photoUrls
    });
    console.log('Full certificate object:', certificate);
    console.log('photoUrls in passed certificate:', certificate.photoUrls);
    console.log('photoUrls type:', typeof certificate.photoUrls);
    console.log('photoUrls is array?', Array.isArray(certificate.photoUrls));
    
    // Find the full certificate data from the submission to get photoUrls
    const submission = submissions.find(s => s.id === submissionId);
    let enrichedCertificate = { ...certificate };
    
    // First, check if the certificate already has photoUrls (it should if coming from arrays)
    if (certificate.photoUrls && Array.isArray(certificate.photoUrls) && certificate.photoUrls.length > 0) {
      console.log('✅ Certificate already has photoUrls:', certificate.photoUrls);
      enrichedCertificate.photoUrls = certificate.photoUrls;
    } else if (submission) {
      // If not, search in all certificate arrays to find the full certificate data
      console.log('🔍 Certificate does not have photoUrls, searching in submission arrays...');
      const searchArrays = [
        { name: 'expiryDocs', array: submission.expiryDocs },
        { name: 'noExpiryDocs', array: submission.noExpiryDocs },
        { name: 'endorsementDocs', array: submission.endorsementDocs },
        { name: 'expiryCertificates', array: submission.expiryCertificates },
        { name: 'competencyCertificates', array: submission.competencyCertificates },
        { name: 'competencyLicenses', array: submission.competencyLicenses },
        { name: 'licenses', array: submission.licenses },
        { name: 'officersCrew', array: submission.officersCrew },
        { name: 'certificates', array: submission.certificates }
      ];
      
      for (const searchArray of searchArrays) {
        if (searchArray.array && Array.isArray(searchArray.array)) {
          const fullCert = searchArray.array.find(item => {
            const typeMatch = item.certificateType === certificate.certificateType;
            const nameMatch = item.name === certificate.certificateType || item.name === certificate.name;
            const idMatch = item.id === certificate.id;
            const licenseTypeMatch = item.licenseType === certificate.certificateType;
            const positionMatch = item.position === certificate.certificateType || item.position === certificate.name;
            // Also check if names match (case-insensitive)
            const nameMatchCI = item.name?.toLowerCase() === certificate.name?.toLowerCase() || 
                               item.name?.toLowerCase() === certificate.certificateType?.toLowerCase();
            return typeMatch || nameMatch || idMatch || licenseTypeMatch || positionMatch || nameMatchCI;
          });
          
          if (fullCert) {
            console.log(`✅ Found full certificate in ${searchArray.name}:`, fullCert);
            console.log(`   Certificate name: ${fullCert.name || fullCert.certificateType || fullCert.position}`);
            console.log(`   photoUrls:`, fullCert.photoUrls);
            console.log(`   photoUrls length:`, fullCert.photoUrls?.length);
            // Merge the full certificate data with the passed certificate, prioritizing fullCert data
            enrichedCertificate = { ...certificate, ...fullCert };
            // Ensure photoUrls from fullCert takes precedence
            if (fullCert.photoUrls && Array.isArray(fullCert.photoUrls)) {
              enrichedCertificate.photoUrls = fullCert.photoUrls;
            }
            break;
          }
        }
      }
      
      // If still no photoUrls found, log all certificates for debugging
      if (!enrichedCertificate.photoUrls || !Array.isArray(enrichedCertificate.photoUrls) || enrichedCertificate.photoUrls.length === 0) {
        console.log('⚠️ No photoUrls found after search. Checking all arrays...');
        for (const searchArray of searchArrays) {
          if (searchArray.array && Array.isArray(searchArray.array)) {
            console.log(`${searchArray.name} has ${searchArray.array.length} items`);
            searchArray.array.forEach((item, idx) => {
              if (item.photoUrls) {
                console.log(`   Item ${idx}: ${item.name || item.certificateType || item.position} has photoUrls:`, item.photoUrls);
              }
            });
          }
        }
      }
    }
    
    // Check all possible URL sources
    const urlSources = {
      directUrl: enrichedCertificate.url,
      fileUrl: enrichedCertificate.file?.url,
      fileUrlPath: enrichedCertificate.file?.file?.url,
      cloudinaryUrl: enrichedCertificate.cloudinaryUrl,
      downloadURL: enrichedCertificate.downloadURL,
      fileDownloadURL: enrichedCertificate.file?.downloadURL,
      uploadUrl: enrichedCertificate.uploadUrl,
      documentUrl: enrichedCertificate.documentUrl,
      attachmentUrl: enrichedCertificate.attachmentUrl,
      photoUrls: enrichedCertificate.photoUrls
    };
    
    console.log('All possible URL sources:', urlSources);
    console.log('Enriched certificate photoUrls:', enrichedCertificate.photoUrls);
    console.log('=== END DEBUG INFO ===');
    
    setSelectedCertificate({ ...enrichedCertificate, submissionId });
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


  const getCrewValidationStatus = (crewMemberId, submissionId) => {
    const validationKey = `${submissionId}_crew_${crewMemberId}`;
    const validation = certificateValidation[validationKey];
    
    if (validation) {
      return validation;
    }

    return { status: 'pending' };
  };

  // Helper function to render Manning tab content
  const renderManningTab = () => {
    // Check if this is a mobile format submission (has deckDepartment/engineDepartment arrays with valid data)
    // Mobile format has arrays with entries that have valid positions and numbers (license can be empty)
    const hasMobileDeckData = selectedSubmission.deckDepartment && 
      Array.isArray(selectedSubmission.deckDepartment) && 
      selectedSubmission.deckDepartment.length > 0 &&
      selectedSubmission.deckDepartment.some(entry => {
        const position = (entry.position || '').toString().trim();
        const number = (entry.number || '').toString().trim();
        const numberUpper = number.toUpperCase();
        // Valid entry if it has position and valid number (license can be empty in mobile)
        return position !== '' && number !== '' && number !== '0' && numberUpper !== 'N/A' && numberUpper !== 'NULL';
      });
    
    const hasMobileEngineData = selectedSubmission.engineDepartment && 
      Array.isArray(selectedSubmission.engineDepartment) && 
      selectedSubmission.engineDepartment.length > 0 &&
      selectedSubmission.engineDepartment.some(entry => {
        const position = (entry.position || '').toString().trim();
        const number = (entry.number || '').toString().trim();
        const numberUpper = number.toUpperCase();
        // Valid entry if it has position and valid number (license can be empty in mobile)
        return position !== '' && number !== '' && number !== '0' && numberUpper !== 'N/A' && numberUpper !== 'NULL';
      });

    // Filter out invalid entries from mobile format (N/A, empty, etc.)
    // Keep entries that have valid position and number, even if license is empty
    const filterValidEntries = (entries) => {
      if (!entries || !Array.isArray(entries)) return [];
      return entries.filter(entry => {
        const license = (entry.license || '').toString().trim();
        const licenseUpper = license.toUpperCase();
        const number = (entry.number || '').toString().trim();
        const numberUpper = number.toUpperCase();
        const position = (entry.position || '').toString().trim();
        
        // Skip entries with empty positions
        if (position === '') {
          return false;
        }
        
        // Skip entries with empty/invalid numbers
        if (number === '' || number === '0' || numberUpper === 'N/A' || numberUpper === 'NULL') {
          return false;
        }
        
        // Skip entries with explicitly invalid licenses (N/A, NULL, UNDEFINED)
        // BUT allow empty licenses if number is valid (mobile allows blank licenses)
        // AND allow "N.A" for RATINGS position
        if (license !== '') {
          const positionUpper = position.toUpperCase();
          // Allow "N.A" for RATINGS position
          if (licenseUpper === 'N.A' && positionUpper === 'RATINGS') {
            // Keep this entry
          } 
          // Filter out invalid license values
          else if (licenseUpper === 'N/A' || licenseUpper === 'NULL' || licenseUpper === 'UNDEFINED') {
            return false;
          }
          // Other non-empty licenses are valid, keep the entry
        }
        // Empty license is also valid if number is valid (already checked above)
        
        // Entry is valid if it has position and valid number
        return true;
      });
    };

    const validDeckEntries = hasMobileDeckData ? filterValidEntries(selectedSubmission.deckDepartment) : [];
    const validEngineEntries = hasMobileEngineData ? filterValidEntries(selectedSubmission.engineDepartment) : [];

    return (
      <div className="vessel-details-sections">
        {/* Departments - 2 Column Layout */}
        <div className="departments-container">
          {/* Deck Department */}
          <div className="detail-section department-section">
            <h4><i className="fas fa-anchor"></i> Deck Department</h4>
            <table className="department-table">
              <thead>
                <tr>
                  <th>POSITION</th>
                  <th>LICENSE</th>
                  <th>NUMBER</th>
                </tr>
              </thead>
              <tbody>
                {hasMobileDeckData ? (
                  // Mobile format: Display only array entries
                  <>
                    {validDeckEntries.map((member, index) => (
                      <tr key={member.id || index}>
                        <td>{member.position || 'N/A'}</td>
                        <td>{member.license || (member.position?.toUpperCase() === 'RATINGS' ? 'N.A' : '')}</td>
                        <td>{member.number || 'N/A'}</td>
                      </tr>
                    ))}
                    <tr className="department-total-row">
                      <td><strong>TOTAL</strong></td>
                      <td></td>
                      <td><strong>
                        {validDeckEntries.reduce((sum, member) => sum + parseInt(member.number || 0), 0)}
                      </strong></td>
                    </tr>
                  </>
                ) : (
                  // Web format: Display hardcoded entries
                  <>
                    {/* Master */}
                    <tr>
                      <td>MASTER</td>
                      <td>{selectedSubmission.masterLicense || 'N/A'}</td>
                      <td>{selectedSubmission.masterNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Chief Officer */}
                    <tr>
                      <td>CHIEF OFFICER</td>
                      <td>{selectedSubmission.chiefOfficerLicense || 'N/A'}</td>
                      <td>{selectedSubmission.chiefOfficerNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Ratings */}
                    <tr>
                      <td>RATINGS</td>
                      <td>N.A</td>
                      <td>{selectedSubmission.deckRatingsNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Total Row */}
                    <tr className="department-total-row">
                      <td><strong>TOTAL</strong></td>
                      <td></td>
                      <td><strong>
                        {(parseInt(selectedSubmission.masterNumber || 0) + 
                          parseInt(selectedSubmission.chiefOfficerNumber || 0) + 
                          parseInt(selectedSubmission.deckRatingsNumber || 0))}
                      </strong></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          {/* Engine Department */}
          <div className="detail-section department-section">
            <h4><i className="fas fa-engine"></i> Engine Department</h4>
            <table className="department-table">
              <thead>
                <tr>
                  <th>POSITION</th>
                  <th>LICENSE</th>
                  <th>NUMBER</th>
                </tr>
              </thead>
              <tbody>
                {hasMobileEngineData ? (
                  // Mobile format: Display only array entries
                  <>
                    {validEngineEntries.map((member, index) => (
                      <tr key={member.id || index}>
                        <td>{member.position || 'N/A'}</td>
                        <td>{member.license || (member.position?.toUpperCase() === 'RATINGS' ? 'N.A' : '')}</td>
                        <td>{member.number || 'N/A'}</td>
                      </tr>
                    ))}
                    <tr className="department-total-row">
                      <td><strong>TOTAL</strong></td>
                      <td></td>
                      <td><strong>
                        {validEngineEntries.reduce((sum, member) => sum + parseInt(member.number || 0), 0)}
                      </strong></td>
                    </tr>
                  </>
                ) : (
                  // Web format: Display hardcoded entries
                  <>
                    {/* Chief Engine Officer */}
                    <tr>
                      <td>CHIEF ENGINE OFFICER</td>
                      <td>{selectedSubmission.chiefEngineOfficerLicense || 'N/A'}</td>
                      <td>{selectedSubmission.chiefEngineOfficerNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Engine Officer */}
                    <tr>
                      <td>ENGINE OFFICER</td>
                      <td>{selectedSubmission.engineOfficerLicense || 'N/A'}</td>
                      <td>{selectedSubmission.engineOfficerNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Ratings */}
                    <tr>
                      <td>RATINGS</td>
                      <td>N.A</td>
                      <td>{selectedSubmission.engineRatingsNumber || 'N/A'}</td>
                    </tr>
                    
                    {/* Total Row */}
                    <tr className="department-total-row">
                      <td><strong>TOTAL</strong></td>
                      <td></td>
                      <td><strong>
                        {(parseInt(selectedSubmission.chiefEngineOfficerNumber || 0) + 
                          parseInt(selectedSubmission.engineOfficerNumber || 0) + 
                          parseInt(selectedSubmission.engineRatingsNumber || 0))}
                      </strong></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Total Number of Persons Allowed Onboard (PSSC) */}
        <div className="detail-section">
          <h4><i className="fas fa-clipboard-list"></i> Total Number of Persons Allowed Onboard (PSSC)</h4>
          <table className="pssc-table">
            <thead>
              <tr>
                <th>CATEGORY</th>
                <th>NUMBER</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Passenger with Accommodation:</td>
                <td>{selectedSubmission.passengerAccommodation || 'N.A'}</td>
              </tr>
              <tr>
                <td>Authorized Number of Crew:</td>
                <td>{selectedSubmission.authorizedCrew || 'N/A'}</td>
              </tr>
              <tr>
                <td>Others (Support/Ancillaries etc.):</td>
                <td>{selectedSubmission.othersNumber || 'N/A'}</td>
              </tr>
              <tr className="pssc-total-row">
                <td><strong>TOTAL</strong></td>
                <td><strong>
                  {(parseInt(selectedSubmission.authorizedCrew || 0) + parseInt(selectedSubmission.othersNumber || 0)) || 'N/A'}
                </strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Helper function to render document viewer content
  const renderDocumentViewer = () => {
    if (!selectedCertificate || !selectedSubmission) return null;
    
    // Debug: Log the full submission to see all arrays
    console.log('📋 Full submission data:', selectedSubmission);
    console.log('📋 Submission keys:', Object.keys(selectedSubmission));
    console.log('📋 expiryCertificates:', selectedSubmission.expiryCertificates);
    console.log('📋 competencyCertificates:', selectedSubmission.competencyCertificates);
    console.log('📋 officersCrew:', selectedSubmission.officersCrew);
    console.log('📋 Selected certificate:', selectedCertificate);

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
    
    // COMPREHENSIVE FILE SEARCH across all possible arrays
    let foundFileUrl = null;
    let foundFileName = null;
    
    // Search in all file-containing arrays for matching certificate type
    const searchArrays = [
      { name: 'expiryDocs', array: selectedSubmission?.expiryDocs },
      { name: 'noExpiryDocs', array: selectedSubmission?.noExpiryDocs },
      { name: 'endorsementDocs', array: selectedSubmission?.endorsementDocs },
      { name: 'expiryCertificates', array: selectedSubmission?.expiryCertificates },
      { name: 'competencyCertificates', array: selectedSubmission?.competencyCertificates },
      { name: 'competencyLicenses', array: selectedSubmission?.competencyLicenses },
      { name: 'licenses', array: selectedSubmission?.licenses },
      { name: 'deckDepartment', array: selectedSubmission?.deckDepartment },
      { name: 'officersCrew', array: selectedSubmission?.officersCrew },
      { name: 'certificates', array: selectedSubmission?.certificates }
    ];
    
    for (const searchArray of searchArrays) {
      if (searchArray.array && Array.isArray(searchArray.array)) {
        const foundFile = searchArray.array.find(item => {
          const typeMatch = item.certificateType === selectedCertificate.certificateType;
          const nameMatch = item.name === selectedCertificate.certificateType;
          const idMatch = item.id === selectedCertificate.id;
          const licenseTypeMatch = item.licenseType === selectedCertificate.certificateType;
          return typeMatch || nameMatch || idMatch || licenseTypeMatch;
        });
        
        if (foundFile) {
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
          
          if (foundFileUrl) break;
        }
      }
    }
    
    // Check for photoUrls array first (multiple photos support)
    // PRIORITY: Use selectedCertificate.photoUrls first (set by handleViewCertificate)
    let photoUrls = null;
    
    // Debug logging
    console.log('🔍 Searching for photoUrls...');
    console.log('selectedCertificate:', selectedCertificate);
    console.log('selectedCertificate.photoUrls:', selectedCertificate.photoUrls);
    console.log('selectedCertificate.photoUrls type:', typeof selectedCertificate.photoUrls);
    console.log('selectedCertificate.photoUrls is array?', Array.isArray(selectedCertificate.photoUrls));
    console.log('selectedCertificate.photoUrls length:', selectedCertificate.photoUrls?.length);
    
    // First priority: photoUrls from selectedCertificate (set by handleViewCertificate)
    if (selectedCertificate.photoUrls && Array.isArray(selectedCertificate.photoUrls) && selectedCertificate.photoUrls.length > 0) {
      photoUrls = selectedCertificate.photoUrls;
      console.log('✅ Using photoUrls from selectedCertificate:', photoUrls);
    } else {
      // Fallback: search in matching documents
      photoUrls = matchingExpiryDoc?.photoUrls || 
                   matchingNoExpiryDoc?.photoUrls ||
                   matchingExpiryCert?.photoUrls;
      console.log('matchingExpiryDoc?.photoUrls:', matchingExpiryDoc?.photoUrls);
      console.log('matchingNoExpiryDoc?.photoUrls:', matchingNoExpiryDoc?.photoUrls);
      console.log('matchingExpiryCert?.photoUrls:', matchingExpiryCert?.photoUrls);
    }
    
    // Also search in the search arrays for photoUrls
    if (!photoUrls || !Array.isArray(photoUrls) || photoUrls.length === 0) {
      console.log('🔍 photoUrls not found in direct matches, searching in arrays...');
      for (const searchArray of searchArrays) {
        if (searchArray.array && Array.isArray(searchArray.array)) {
          const foundFile = searchArray.array.find(item => {
            const typeMatch = item.certificateType === selectedCertificate.certificateType;
            const nameMatch = item.name === selectedCertificate.certificateType;
            const idMatch = item.id === selectedCertificate.id;
            const licenseTypeMatch = item.licenseType === selectedCertificate.certificateType;
            const positionMatch = item.position === selectedCertificate.certificateType;
            return typeMatch || nameMatch || idMatch || licenseTypeMatch || positionMatch;
          });
          
          if (foundFile) {
            console.log(`✅ Found file in ${searchArray.name}:`, foundFile);
            console.log(`   photoUrls:`, foundFile.photoUrls);
            
            if (foundFile.photoUrls && Array.isArray(foundFile.photoUrls) && foundFile.photoUrls.length > 0) {
              photoUrls = foundFile.photoUrls;
              console.log(`✅ Using photoUrls from ${searchArray.name}:`, photoUrls);
              break;
            }
          }
        }
      }
    } else {
      console.log('✅ Found photoUrls in direct matches:', photoUrls);
    }
    
    // Final check - if still no photoUrls, try to get from the certificate object itself more thoroughly
    if (!photoUrls || !Array.isArray(photoUrls) || photoUrls.length === 0) {
      console.log('🔍 Still no photoUrls, checking selectedCertificate more thoroughly...');
      console.log('selectedCertificate keys:', Object.keys(selectedCertificate));
      
      // Try to find photoUrls in nested objects
      if (selectedCertificate.file && selectedCertificate.file.photoUrls) {
        photoUrls = selectedCertificate.file.photoUrls;
        console.log('✅ Found photoUrls in selectedCertificate.file.photoUrls:', photoUrls);
      } else if (selectedCertificate.certificate && selectedCertificate.certificate.photoUrls) {
        photoUrls = selectedCertificate.certificate.photoUrls;
        console.log('✅ Found photoUrls in selectedCertificate.certificate.photoUrls:', photoUrls);
      }
    }
    
    console.log('📸 Final photoUrls:', photoUrls);
    
    // Try multiple URL sources - comprehensive search including all possible property names
    // Use photoUrls[0] as fallback if no foundFileUrl, but prefer photoUrls for display
    const docUrl = foundFileUrl ||
                  (photoUrls && Array.isArray(photoUrls) && photoUrls.length > 0 ? photoUrls[0] : null) ||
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
                  matchingExpiryDoc?.url ||
                  matchingNoExpiryDoc?.url ||
                  matchingExpiryDoc?.file?.url ||
                  matchingNoExpiryDoc?.file?.url ||
                  matchingExpiryDoc?.downloadURL ||
                  matchingNoExpiryDoc?.downloadURL ||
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
    
    // Return early if no document URL found and no photoUrls
    if (!docUrl && (!photoUrls || !Array.isArray(photoUrls) || photoUrls.length === 0)) {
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
        </div>
      );
    }
    
    return (
      <div className="document-preview">
        {/* PRIORITY: Check for photoUrls FIRST - if they exist, show them regardless of file extension */}
        {photoUrls && Array.isArray(photoUrls) && photoUrls.length > 0 ? (
          <div className="image-viewer-multiple">
            {/* Photo Count Header */}
            <div style={{
              marginBottom: '12px',
              padding: '10px 12px',
              background: '#e8f4fd',
              borderRadius: '6px',
              border: '1px solid #b3d9f2'
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: '#0066cc'
                }}>
                  <i className="fas fa-images"></i>
                  <span>Certificate Photos: <strong>{photoUrls.length}</strong> {photoUrls.length === 1 ? 'photo' : 'photos'} available</span>
                </div>
                {photoUrls.length > 1 && (
                  <div style={{
                    fontSize: '12px',
                    color: '#0066cc',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <i className="fas fa-mouse-pointer"></i>
                    <span>Click any photo thumbnail to view full size</span>
                  </div>
                )}
              </div>
            </div>
            
            {/* Photos Grid */}
            <div className="photos-grid" style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '12px',
              marginBottom: '16px'
            }}>
              {photoUrls.map((photoUrl, index) => (
                <div key={index} className="photo-item" style={{
                  position: 'relative',
                  border: '2px solid #ddd',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  background: '#fff'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#0066cc';
                  e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,102,204,0.2)';
                  const overlay = e.currentTarget.querySelector('.photo-hover-overlay');
                  if (overlay) overlay.style.opacity = '1';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '#ddd';
                  e.currentTarget.style.boxShadow = 'none';
                  const overlay = e.currentTarget.querySelector('.photo-hover-overlay');
                  if (overlay) overlay.style.opacity = '0';
                }}
                onClick={() => window.open(photoUrl, '_blank')}
                title={`Click to view Photo ${index + 1} in full size`}>
                  <img
                    src={photoUrl}
                    alt={`Certificate Photo ${index + 1} of ${photoUrls.length}`}
                    style={{
                      width: '100%',
                      height: '200px',
                      objectFit: 'cover',
                      display: 'block'
                    }}
                    onError={(e) => {
                      e.target.style.display = 'none';
                      e.target.nextSibling.style.display = 'flex';
                    }}
                  />
                  <div className="image-error" style={{
                    display: 'none',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '200px',
                    background: '#f5f5f5',
                    padding: '16px',
                    textAlign: 'center'
                  }}>
                    <i className="fas fa-exclamation-triangle" style={{color: '#ff6b35', marginBottom: '8px'}}></i>
                    <p style={{margin: '0 0 8px 0', fontSize: '12px'}}>Unable to load image</p>
                    <a href={photoUrl} target="_blank" rel="noopener noreferrer" style={{fontSize: '12px'}}>View Original</a>
                  </div>
                  {photoUrls.length > 1 && (
                    <div className="photo-number" style={{
                      position: 'absolute',
                      top: '8px',
                      right: '8px',
                      background: 'rgba(0,0,0,0.75)',
                      color: 'white',
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: 'bold',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                    }}>
                      Photo {index + 1} of {photoUrls.length}
                    </div>
                  )}
                  {/* Hover overlay */}
                  <div style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background: 'linear-gradient(to top, rgba(0,0,0,0.7), transparent)',
                    padding: '8px',
                    color: 'white',
                    fontSize: '11px',
                    opacity: 0,
                    transition: 'opacity 0.2s ease',
                    pointerEvents: 'none'
                  }}
                  className="photo-hover-overlay">
                    Click to view full size
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : fileExtension === 'pdf' ? (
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
        ) : ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(fileExtension) ? (
          // Single image viewer (when no photoUrls but file extension is an image)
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
        ) : (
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
        )}
        
        <div className="document-actions">
          {/* If photoUrls exist, use first photo for download/open, otherwise use docUrl */}
          {(photoUrls && Array.isArray(photoUrls) && photoUrls.length > 0) ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
                alignItems: 'center'
              }}>
                {photoUrls.length === 1 ? (
                  <a
                    href={photoUrls[0]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-open-external"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '10px 16px',
                      textDecoration: 'none',
                      borderRadius: '6px',
                      fontWeight: '500'
                    }}
                  >
                    <i className="fas fa-external-link-alt"></i> 
                    <span>Open Photo in New Tab</span>
                  </a>
                ) : (
                  <>
                    <a
                      href={photoUrls[0]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-open-external"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '10px 16px',
                        textDecoration: 'none',
                        borderRadius: '6px',
                        fontWeight: '500'
                      }}
                    >
                      <i className="fas fa-image"></i> 
                      <span>Open Photo 1</span>
                    </a>
                    <button
                      onClick={() => {
                        // Open all photos in separate tabs
                        photoUrls.forEach((photoUrl, index) => {
                          setTimeout(() => {
                            window.open(photoUrl, '_blank');
                          }, index * 100); // Small delay to avoid popup blockers
                        });
                      }}
                      style={{
                        cursor: 'pointer',
                        border: '2px solid #0066cc',
                        background: '#0066cc',
                        color: 'white',
                        padding: '10px 18px',
                        borderRadius: '6px',
                        fontSize: '14px',
                        fontWeight: '500',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#0052a3';
                        e.currentTarget.style.borderColor = '#0052a3';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = '#0066cc';
                        e.currentTarget.style.borderColor = '#0066cc';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      <i className="fas fa-images"></i> 
                      <span>Open All {photoUrls.length} Photos</span>
                    </button>
                    <div style={{
                      padding: '8px 12px',
                      background: '#fff3cd',
                      borderRadius: '6px',
                      fontSize: '13px',
                      color: '#856404',
                      border: '1px solid #ffeaa7',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <i className="fas fa-lightbulb" style={{fontSize: '14px'}}></i>
                      <span><strong>Tip:</strong> You can also click directly on any photo thumbnail above to view it individually</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : docUrl ? (
            <>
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
              {['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(fileExtension) && (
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
              )}
            </>
          ) : null}
        </div>
      </div>
    );
  };

  // Compute filtered crew data (must be before any early returns)
  const filteredOfficersCrew = useMemo(() => {
    if (!selectedSubmission?.officersCrew || selectedSubmission.officersCrew.length === 0) {
      return [];
    }
    return selectedSubmission.officersCrew.filter((member) => {
      // Get expiry date from all possible fields
      const expiryDateField = getOfficerCrewExpiryDate(member);
      
      // Apply status filter
      if (officersCrewFilter !== 'all') {
        if (!expiryDateField) return false;
        const expiryInfo = calculateTimeUntilExpiry(expiryDateField);
        if (officersCrewFilter === 'valid' && expiryInfo && expiryInfo.days < 0) return false;
        if (officersCrewFilter === 'expired' && (!expiryInfo || expiryInfo.days >= 0)) return false;
      }
      
      // Apply search filter
      if (!officersCrewSearch) return true;
      const searchLower = officersCrewSearch.toLowerCase();
      const name = (member.name || '').toLowerCase();
      const position = (member.position || '').toLowerCase();
      const expiryDate = (expiryDateField || '').toLowerCase();
      return name.includes(searchLower) || position.includes(searchLower) || expiryDate.includes(searchLower);
    });
  }, [selectedSubmission?.officersCrew, officersCrewFilter, officersCrewSearch]);

  // Compute filtered licenses data (must be before any early returns)
  const filteredLicenses = useMemo(() => {
    if (!selectedSubmission?.competencyLicenses || selectedSubmission.competencyLicenses.length === 0) {
      return [];
    }
    return selectedSubmission.competencyLicenses.filter((license) => {
      const expiryDateField = getLicenseExpiryDate(license);
      
      // Apply status filter
      if (licensesFilter !== 'all') {
        if (!expiryDateField) return false;
        const expiryInfo = calculateTimeUntilExpiry(expiryDateField);
        if (licensesFilter === 'valid' && expiryInfo && expiryInfo.days < 0) return false;
        if (licensesFilter === 'expired' && (!expiryInfo || expiryInfo.days >= 0)) return false;
      }
      
      // Apply search filter
      if (!licensesSearch) return true;
      const searchLower = licensesSearch.toLowerCase();
      const name = (license.name || '').toLowerCase();
      const licenseType = (license.licenseType || '').toLowerCase();
      const expiryDate = (expiryDateField || '').toLowerCase();
      const status = (license.status || '').toLowerCase();
      return name.includes(searchLower) || licenseType.includes(searchLower) || expiryDate.includes(searchLower) || status.includes(searchLower);
    });
  }, [selectedSubmission?.competencyLicenses, licensesFilter, licensesSearch]);

  // Compute filtered expiry certificates data
  const filteredExpiryCertificates = useMemo(() => {
    if (!selectedSubmission?.expiryCertificates || selectedSubmission.expiryCertificates.length === 0) {
      return [];
    }
    return selectedSubmission.expiryCertificates.filter((cert) => {
      // Apply status filter
      if (certificatesFilter !== 'all') {
        if (!cert.dateExpiry) {
          if (certificatesFilter !== 'valid') return false; // No expiry certs are considered valid
        } else {
          const expiryInfo = calculateTimeUntilExpiry(cert.dateExpiry);
          if (certificatesFilter === 'valid' && expiryInfo && expiryInfo.days < 0) return false;
          if (certificatesFilter === 'expired' && (!expiryInfo || expiryInfo.days >= 0)) return false;
        }
      }
      
      // Apply search filter
      if (!certificatesSearch) return true;
      const searchLower = certificatesSearch.toLowerCase();
      const certType = (cert.certificateType || cert.licenseType || cert.name || '').toLowerCase();
      const expiryDate = (cert.dateExpiry || '').toLowerCase();
      const status = (cert.status || '').toLowerCase();
      return certType.includes(searchLower) || expiryDate.includes(searchLower) || status.includes(searchLower);
    });
  }, [selectedSubmission?.expiryCertificates, certificatesFilter, certificatesSearch]);

  // Compute filtered competency certificates data
  const filteredCompetencyCertificates = useMemo(() => {
    if (!selectedSubmission?.competencyCertificates || selectedSubmission.competencyCertificates.length === 0) {
      return [];
    }
    return selectedSubmission.competencyCertificates.filter((cert) => {
      // Apply status filter
      if (certificatesFilter !== 'all') {
        if (!cert.dateExpiry) {
          if (certificatesFilter !== 'valid') return false; // No expiry certs are considered valid
        } else {
          const expiryInfo = calculateTimeUntilExpiry(cert.dateExpiry);
          if (certificatesFilter === 'valid' && expiryInfo && expiryInfo.days < 0) return false;
          if (certificatesFilter === 'expired' && (!expiryInfo || expiryInfo.days >= 0)) return false;
        }
      }
      
      // Apply search filter
      if (!certificatesSearch) return true;
      const searchLower = certificatesSearch.toLowerCase();
      const name = (cert.name || '').toLowerCase();
      const position = (cert.position || '').toLowerCase();
      const expiryDateField = getCompetencyCertificateExpiryDate(cert);
      const expiryDate = (expiryDateField || '').toLowerCase();
      const status = (cert.status || '').toLowerCase();
      return name.includes(searchLower) || position.includes(searchLower) || expiryDate.includes(searchLower) || status.includes(searchLower);
    });
  }, [selectedSubmission?.competencyCertificates, certificatesFilter, certificatesSearch]);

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
      <AdminMenu />
      <div className="admin-header">
        <div className="admin-header-content">
          <div className="admin-title">
            <h1>Vessel Submissions Review</h1>
            <p>Review and approve vessel registration submissions</p>
            
            {/* Real-time Update Indicator */}
            <div className="realtime-status-indicator">
              {isRealtimeActive ? (
                <span className="realtime-active" title="Real-time updates are active">
                  <i className="fas fa-circle" style={{ color: '#4CAF50', fontSize: '8px', marginRight: '6px' }}></i>
                  Live Updates Active
                  {lastUpdateTime && (
                    <span className="last-update-time" style={{ marginLeft: '8px', fontSize: '0.85em', opacity: 0.7 }}>
                      (Last updated: {lastUpdateTime.toLocaleTimeString()})
                    </span>
                  )}
                </span>
              ) : (
                <span className="realtime-inactive" title="Real-time updates are not active">
                  <i className="fas fa-circle" style={{ color: '#ff9800', fontSize: '8px', marginRight: '6px' }}></i>
                  Connecting...
                </span>
              )}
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
              placeholder="Search vessels, official number, company, or master..."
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

        {/* Date Filter */}
        <div className="date-filter-section">
          <span className="filter-label">Filter by Date:</span>
          <div className="date-filters">
            <div className="date-input-group">
              <label htmlFor="start-date">Start Date:</label>
              <input
                type="date"
                id="start-date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="date-input"
              />
            </div>
            <div className="date-input-group">
              <label htmlFor="end-date">End Date:</label>
              <input
                type="date"
                id="end-date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="date-input"
                min={startDate || undefined}
              />
            </div>
            {(startDate || endDate) && (
              <button 
                className="clear-date-filter"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                title="Clear date filter"
              >
                <i className="fas fa-times"></i> Clear
              </button>
            )}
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
              Pending ({submissions.filter(s => (s.submissionStatus || 'pending') === 'pending' && !s.isDraft).length})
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
            Showing {startIndex + 1}-{Math.min(endIndex, filteredSubmissions.length)} of {filteredSubmissions.length} submissions
            {searchQuery && ` for "${searchQuery}"`}
            {(startDate || endDate) && (
              <span className="date-filter-indicator">
                {' '}• Filtered by date range
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Submissions Table */}
      <div className="submissions-table-container">
        {filteredSubmissions.length === 0 ? (
          <div className="no-submissions">
            <i className="fas fa-inbox"></i>
            <h3>No submissions found</h3>
            <p>No vessel submissions match the current filter.</p>
          </div>
        ) : (
          <>
            <div className="table-wrapper">
              <table className="submissions-table">
                <thead>
                  <tr>
                    <th>Vessel Name</th>
                    <th>Type</th>
                    <th>Master</th>
                    <th>Contact</th>
                    <th>Gross Tonnage</th>
                    <th>Submitted</th>
                    <th>Reviewed</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedSubmissions.map((submission) => (
                  <tr key={submission.id} className="submission-row" data-vessel-id={submission.id}>
                    <td className="vessel-name-cell">
                      <strong>{submission.vesselName || 'Unnamed Vessel'}</strong>
                    </td>
                    <td>{submission.vesselType || 'N/A'}</td>
                    <td>{submission.master || 'N/A'}</td>
                    <td>{submission.contactNumber || 'N/A'}</td>
                    <td>{submission.grossTonnage || 'N/A'}</td>
                    <td className="date-cell">
                      {submission.submittedAt ? formatDate(submission.submittedAt) : 'N/A'}
                    </td>
                    <td className="date-cell">
                      {submission.reviewedAt ? formatDate(submission.reviewedAt) : '-'}
                    </td>
                    <td>
                      <span 
                        className="status-badge-table"
                        style={{ backgroundColor: getStatusColor(submission.submissionStatus) }}
                      >
                        {(submission.submissionStatus || 'pending').toUpperCase()}
                      </span>
                    </td>
                    <td className="actions-cell">
                      <div className="table-actions">
                        <button 
                          className="btn-view-table"
                          onClick={() => {
                            // Debug: Log submission structure when clicked
                            console.log('📋 Clicked submission:', submission.vesselName);
                            console.log('📋 Submission ID:', submission.id);
                            
                            // Check each array for photoUrls and log details
                            console.log('=== PHOTOURLS CHECK ===');
                            
                            if (submission.expiryCertificates) {
                              const withPhotoUrls = submission.expiryCertificates.filter(c => c.photoUrls && Array.isArray(c.photoUrls) && c.photoUrls.length > 0);
                              console.log(`📋 expiryCertificates: ${submission.expiryCertificates.length} total, ${withPhotoUrls.length} with photoUrls`);
                              withPhotoUrls.forEach((cert, idx) => {
                                console.log(`   ✅ Certificate ${idx}: ${cert.certificateType || cert.name}`, cert.photoUrls);
                              });
                            }
                            
                            if (submission.competencyCertificates) {
                              const withPhotoUrls = submission.competencyCertificates.filter(c => c.photoUrls && Array.isArray(c.photoUrls) && c.photoUrls.length > 0);
                              console.log(`📋 competencyCertificates: ${submission.competencyCertificates.length} total, ${withPhotoUrls.length} with photoUrls`);
                              withPhotoUrls.forEach((cert, idx) => {
                                console.log(`   ✅ Certificate ${idx}: ${cert.name || cert.position}`, cert.photoUrls);
                              });
                            }
                            
                            if (submission.officersCrew) {
                              const withPhotoUrls = submission.officersCrew.filter(c => c.photoUrls && Array.isArray(c.photoUrls) && c.photoUrls.length > 0);
                              console.log(`📋 officersCrew: ${submission.officersCrew.length} total, ${withPhotoUrls.length} with photoUrls`);
                              withPhotoUrls.forEach((member, idx) => {
                                console.log(`   ✅ Crew ${idx}: ${member.name || member.position}`, member.photoUrls);
                              });
                            }
                            
                            if (submission.competencyLicenses) {
                              const withPhotoUrls = submission.competencyLicenses.filter(c => c.photoUrls && Array.isArray(c.photoUrls) && c.photoUrls.length > 0);
                              console.log(`📋 competencyLicenses: ${submission.competencyLicenses.length} total, ${withPhotoUrls.length} with photoUrls`);
                              withPhotoUrls.forEach((license, idx) => {
                                console.log(`   ✅ License ${idx}: ${license.name || license.licenseType}`, license.photoUrls);
                              });
                            }
                            
                            console.log('=== END PHOTOURLS CHECK ===');
                            
                            setSelectedSubmission(submission);
                          }}
                          title="Review Details"
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                        {submission.submissionStatus === 'pending' && (
                          <>
                            <button 
                              className="btn-approve-table"
                              onClick={() => {
                                setSelectedSubmission(submission);
                                setReviewComments('');
                              }}
                              title="Quick Approve"
                            >
                              <i className="fas fa-check"></i>
                            </button>
                            <button 
                              className="btn-decline-table"
                              onClick={() => {
                                setSelectedSubmission(submission);
                                setReviewComments('');
                              }}
                              title="Decline"
                            >
                              <i className="fas fa-times"></i>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Pagination Controls */}
            {filteredSubmissions.length > 0 && (
              <div className="pagination-controls">
                <button
                  className="pagination-btn"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  title="Previous page"
                >
                  <i className="fas fa-chevron-left"></i>
                  Previous
                </button>
                
                <div className="pagination-info">
                  <span>Page {currentPage} of {totalPages}</span>
                </div>
                
                {totalPages > 1 && (
                  <div className="pagination-numbers">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => {
                      // Show first page, last page, current page, and pages around current
                      if (
                        pageNum === 1 ||
                        pageNum === totalPages ||
                        (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                      ) {
                        return (
                          <button
                            key={pageNum}
                            className={`pagination-number ${currentPage === pageNum ? 'active' : ''}`}
                            onClick={() => setCurrentPage(pageNum)}
                          >
                            {pageNum}
                          </button>
                        );
                      } else if (
                        pageNum === currentPage - 2 ||
                        pageNum === currentPage + 2
                      ) {
                        return <span key={pageNum} className="pagination-ellipsis">...</span>;
                      }
                      return null;
                    })}
                  </div>
                )}
                
                <button
                  className="pagination-btn"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  title="Next page"
                >
                  Next
                  <i className="fas fa-chevron-right"></i>
                </button>
              </div>
            )}
          </>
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

            {/* Real-time Update Notification */}
            {showRealtimeUpdateNotification && (
              <div style={{
                background: '#10b981',
                color: 'white',
                padding: '0.75rem 1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.875rem',
                fontWeight: '500',
                animation: 'slideDown 0.3s ease-out'
              }}>
                <i className="fas fa-sync-alt" style={{ animation: 'spin 1s linear infinite' }}></i>
                <span>Vessel data updated in real-time</span>
              </div>
            )}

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

                {/* Tab Navigation */}
                <div className="review-tabs-container">
                  <div className="review-tabs">
                    <button
                      className={`review-tab ${activeReviewTab === 'vessel-info' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('vessel-info')}
                    >
                      <i className="fas fa-ship"></i> Vessel Info
                    </button>
                    <button
                      className={`review-tab ${activeReviewTab === 'manning' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('manning')}
                    >
                      <i className="fas fa-users"></i> Manning
                    </button>
                    <button
                      className={`review-tab ${activeReviewTab === 'certificates' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('certificates')}
                    >
                      <i className="fas fa-certificate"></i> Certificates
                    </button>
                    <button
                      className={`review-tab ${activeReviewTab === 'officers-crew' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('officers-crew')}
                    >
                      <i className="fas fa-id-card"></i> Officers & Crew
                    </button>
                    <button
                      className={`review-tab ${activeReviewTab === 'licenses' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('licenses')}
                    >
                      <i className="fas fa-file-alt"></i> Licenses
                    </button>
                    <button
                      className={`review-tab ${activeReviewTab === 'review' ? 'active' : ''}`}
                      onClick={() => setActiveReviewTab('review')}
                    >
                      <i className="fas fa-clipboard-check"></i> Review
                    </button>
                  </div>
                </div>

                {/* Tab Content */}
                <div className="review-tab-content">
                  {/* Vessel Information Tab */}
                  {activeReviewTab === 'vessel-info' && (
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
                      <strong><i className="fas fa-hashtag"></i> Official Number:</strong>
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
                    </div>
                  )}

                  {/* Manning Tab */}
                  {activeReviewTab === 'manning' && renderManningTab()}

                  {/* Certificates Tab */}
                  {activeReviewTab === 'certificates' && (
                    <div className="vessel-details-sections">
                      {/* Certificates Search and Summary */}
                      <div className="certificates-search-section">
                        <div className="search-bar-container">
                          <div className="search-input-wrapper">
                            <i className="fas fa-search"></i>
                            <input
                              type="text"
                              placeholder="Search certificates by type, status, or expiry date..."
                              value={certificatesSearch}
                              onChange={(e) => setCertificatesSearch(e.target.value)}
                              className="certificates-search-input"
                            />
                            {certificatesSearch && (
                              <button
                                className="clear-search-btn"
                                onClick={() => setCertificatesSearch('')}
                                title="Clear search"
                              >
                                <i className="fas fa-times"></i>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="certificates-summary-badges">
                          <div 
                            className={`summary-badge ${certificatesFilter === 'all' ? 'active' : ''}`}
                            onClick={() => setCertificatesFilter('all')}
                            style={{cursor: 'pointer'}}
                            title="Show all certificates"
                          >
                            <span className="badge-label">Total:</span>
                            <span className="badge-value">
                              {(selectedSubmission.expiryCertificates?.length || 0) + 
                               (selectedSubmission.competencyCertificates?.length || 0) + 
                               (selectedSubmission.noExpiryDocs?.length || 0)}
                            </span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-valid ${certificatesFilter === 'valid' ? 'active' : ''}`}
                            onClick={() => setCertificatesFilter('valid')}
                            style={{cursor: 'pointer'}}
                            title="Show only valid certificates"
                          >
                            <span className="badge-label">Valid:</span>
                            <span className="badge-value">
                              {[...(selectedSubmission.expiryCertificates || []), ...(selectedSubmission.competencyCertificates || [])].filter(cert => {
                                if (!cert.dateExpiry) return false;
                                const expiryInfo = calculateTimeUntilExpiry(cert.dateExpiry);
                                return expiryInfo && expiryInfo.days >= 0;
                              }).length}
                            </span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-expired ${certificatesFilter === 'expired' ? 'active' : ''}`}
                            onClick={() => setCertificatesFilter('expired')}
                            style={{cursor: 'pointer'}}
                            title="Show only expired certificates"
                          >
                            <span className="badge-label">Expired:</span>
                            <span className="badge-value">
                              {[...(selectedSubmission.expiryCertificates || []), ...(selectedSubmission.competencyCertificates || [])].filter(cert => {
                                if (!cert.dateExpiry) return false;
                                const expiryInfo = calculateTimeUntilExpiry(cert.dateExpiry);
                                return expiryInfo && expiryInfo.days < 0;
                              }).length}
                            </span>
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
                      <div className="no-expiry-remarks">STATUS</div>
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
                                className={`btn-view ${fileUrl || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                onClick={() => {
                                  if (fileUrl || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) {
                                    handleViewCertificate(cert, selectedSubmission.id);
                                  }
                                }}
                                disabled={!fileUrl && (!cert.photoUrls || !Array.isArray(cert.photoUrls) || cert.photoUrls.length === 0)}
                                title={fileUrl || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? "View File" : "No file attached"}
                              >
                                View
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <>
                        {[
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
                        ].map((cert, index) => {
                              const fileUrl = getCertificateFileUrl(cert.fileData);
                              const hasFile = !!fileUrl;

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
                                      className={`btn-view ${hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                      onClick={() => {
                                        if (hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) {
                                          handleViewCertificate(cert, selectedSubmission.id);
                                        }
                                      }}
                                      disabled={!hasFile && (!cert.photoUrls || !Array.isArray(cert.photoUrls) || cert.photoUrls.length === 0)}
                                      title={hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? "View File" : "No file attached"}
                                    >
                                      View
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                    )}
                  </div>
                </div>

                {/* Standalone Expiry Certificates section removed */}

                {/* Certificates & Shipping Company - Table Layout */}
                {(selectedSubmission.certificates?.length > 0 || 
                          selectedSubmission.expiryCertificates?.length > 0 || 
                          selectedSubmission.noExpiryDocs?.length > 0 ||
                          selectedSubmission.expiryDocs?.length > 0 ||
                          selectedSubmission.endorsementDocs?.length > 0 ||
                  selectedSubmission.competencyCertificates?.length > 0) && (
                  <div className="detail-section">
                    <h4><i className="fas fa-certificate"></i> Certificates & Shipping Company</h4>
                    
                    {/* Expiry Certificates Table */}
                    {selectedSubmission.expiryCertificates?.length > 0 && (
                      <div className="cert-category">
                        <h5>Expiry Certificates ({filteredExpiryCertificates.length} of {selectedSubmission.expiryCertificates.length} documents):</h5>
                        <div className="certificates-table-container">
                          <table className="certificates-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Certificate Type</th>
                                <th>Expiry Date</th>
                                <th>Status</th>
                                <th>File</th>
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredExpiryCertificates.length === 0 ? (
                                <tr>
                                  <td colSpan="6" style={{textAlign: 'center', padding: '40px', color: '#6c757d'}}>
                                    <i className="fas fa-search" style={{fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5}}></i>
                                    No certificates found matching "{certificatesSearch}"
                                  </td>
                                </tr>
                              ) : (
                              filteredExpiryCertificates.map((cert, index) => {
                                const certId = cert.id ? `expiry_${cert.id}` : `expiry_cert_${index}`;
                                const fileUrl = getCertificateFileUrl(cert);
                                const hasFile = !!fileUrl || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0);
                                const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                                const expiryInfo = cert.dateExpiry ? calculateTimeUntilExpiry(cert.dateExpiry) : null;
                                const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                                // Use calculated status from expiryInfo if available, otherwise fall back to cert.status
                                const displayStatus = expiryInfo?.status || cert.status;
                                
                                return (
                                  <tr key={index} id={`cert-${selectedSubmission.id}-${certId}`}>
                                    <td>{index + 1}</td>
                                    <td className="cert-type-cell">
                                      {cert.certificateType || cert.licenseType || cert.name || 'Unknown Certificate'}
                                    </td>
                                    <td>
                                      {cert.dateExpiry ? (
                                        <div>
                                          <div>{cert.dateExpiry}</div>
                                          {expiryDisplay && (
                                            <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                              {expiryDisplay.displayText}
                                            </span>
                                          )}
                                        </div>
                                      ) : 'N/A'}
                                    </td>
                                    <td>
                                      {displayStatus && (
                                        <span className={`cert-status-badge ${getStatusClassName(displayStatus)}`}>
                                          {displayStatus}
                                        </span>
                                      )}
                                    </td>
                                    <td>
                                      <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                        <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                        {hasFile ? 'File attached' : 'No file'}
                                      </span>
                                    </td>
                                    <td className="actions-cell">
                                      <div className="table-actions">
                                        <button
                                          className={`btn-view ${hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                          onClick={() => {
                                        if (hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) {
                                          handleViewCertificate(cert, selectedSubmission.id);
                                        }
                                      }}
                                          disabled={!hasFile && (!cert.photoUrls || !Array.isArray(cert.photoUrls) || cert.photoUrls.length === 0)}
                                          title={hasFile ? "View File" : "No file attached"}
                                        >
                                          View
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Competency Certificates Table */}
                    {selectedSubmission.competencyCertificates?.length > 0 && (
                      <div className="cert-category">
                        <h5><strong>Competency Certificates ({filteredCompetencyCertificates.length} of {selectedSubmission.competencyCertificates.length} documents):</strong></h5>
                        <div className="certificates-table-container">
                          <table className="certificates-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Name</th>
                                <th>Position</th>
                                <th>Expiry Date</th>
                                <th>Status</th>
                                <th>File</th>
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredCompetencyCertificates.length === 0 ? (
                                <tr>
                                  <td colSpan="7" style={{textAlign: 'center', padding: '40px', color: '#6c757d'}}>
                                    <i className="fas fa-search" style={{fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5}}></i>
                                    No certificates found matching "{certificatesSearch}"
                                  </td>
                                </tr>
                              ) : (
                              filteredCompetencyCertificates.map((cert, index) => {
                                const certId = cert.id ? `competency_${cert.id}` : `competency_cert_${index}`;
                                const fileUrl = getCertificateFileUrl(cert);
                                const hasFile = !!fileUrl;
                                const validation = getCertificateValidationStatus(certId, selectedSubmission.id);
                                // Get expiry date from all possible fields (matching mobile app)
                                const expiryDateField = getCompetencyCertificateExpiryDate(cert);
                                const expiryInfo = expiryDateField ? calculateTimeUntilExpiry(expiryDateField) : null;
                                const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                                // Use calculated status from expiryInfo if available, otherwise fall back to cert.status
                                const displayStatus = expiryInfo?.status || cert.status;
                                
                                // Check if this certificate should be highlighted
                                const isHighlighted = highlightedCertificateId === certId || 
                                                      highlightedCertificateId === cert.id ||
                                                      highlightedCertificateId === `competency_${cert.id}` ||
                                                      highlightedCertificateId === `competency_cert_${index}`;
                                
                                return (
                                  <tr 
                                    key={index} 
                                    id={`cert-${selectedSubmission.id}-${certId}`}
                                    className={isHighlighted ? 'certificate-highlighted' : ''}
                                  >
                                    <td>{index + 1}</td>
                                    <td className="cert-name-cell">
                                      {cert.name || 'N/A'}
                                    </td>
                                    <td className="cert-position-cell">
                                      {cert.position || 'N/A'}
                                    </td>
                                    <td>
                                      {expiryDateField ? (
                                        <div>
                                          <div>{expiryDateField}</div>
                                          {expiryDisplay && (
                                            <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                              {expiryDisplay.displayText}
                                            </span>
                                          )}
                                        </div>
                                      ) : 'N/A'}
                                    </td>
                                    <td>
                                      {displayStatus && (
                                        <span className={`cert-status-badge ${getStatusClassName(displayStatus)}`}>
                                          {displayStatus}
                                        </span>
                                      )}
                                    </td>
                                    <td>
                                      <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                        <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                        {hasFile ? 'File attached' : 'No file'}
                                      </span>
                                    </td>
                                    <td className="actions-cell">
                                      <div className="table-actions">
                                        <button
                                          className={`btn-view ${hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                          onClick={() => {
                                            if (hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) {
                                              handleViewCertificate(cert, selectedSubmission.id);
                                            }
                                          }}
                                          disabled={!hasFile && (!cert.photoUrls || !Array.isArray(cert.photoUrls) || cert.photoUrls.length === 0)}
                                          title={hasFile || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0) ? "View File" : "No file attached"}
                                        >
                                          View
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                              )}
                            </tbody>
                          </table>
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
                                      {(cert.url || cert.file?.url || cert.file?.file?.url || cert.cloudinaryUrl || cert.downloadURL || cert.file?.downloadURL || cert.fileUrl || cert.uploadUrl || cert.documentUrl || cert.attachmentUrl || cert.certificateUrl || cert.docUrl || cert.imageUrl || cert.pdfUrl || cert.document?.url || cert.attachment?.url || cert.upload?.url || cert.certificate?.url || cert.certificateFile?.url || cert.certificateDocument?.url || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) && (
                                        <button
                                          className="btn-view-document"
                                          onClick={() => handleViewCertificate(cert, selectedSubmission.id)}
                                        >
                                          <i className="fas fa-file-image"></i> View Document
                                        </button>
                                      )}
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
                    
                    {/* No Expiry Documents - Removed duplicate card view since table view already displays this data */}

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
                                      {(cert.url || (cert.photoUrls && Array.isArray(cert.photoUrls) && cert.photoUrls.length > 0)) && (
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
                  </div>
                )}

                  {/* Officers & Crew Tab */}
                  {activeReviewTab === 'officers-crew' && (
                    <div className="vessel-details-sections">
                      {/* Officers & Crew Search and Summary */}
                      <div className="certificates-search-section">
                        <div className="search-bar-container">
                          <div className="search-input-wrapper">
                            <i className="fas fa-search"></i>
                            <input
                              type="text"
                              placeholder="Search by name, position, or expiry date..."
                              value={officersCrewSearch}
                              onChange={(e) => setOfficersCrewSearch(e.target.value)}
                              className="certificates-search-input"
                            />
                            {officersCrewSearch && (
                              <button
                                className="clear-search-btn"
                                onClick={() => setOfficersCrewSearch('')}
                                title="Clear search"
                              >
                                <i className="fas fa-times"></i>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="certificates-summary-badges">
                          <div 
                            className={`summary-badge ${officersCrewFilter === 'all' ? 'active' : ''}`}
                            onClick={() => setOfficersCrewFilter('all')}
                            style={{cursor: 'pointer'}}
                            title="Show all crew members"
                          >
                            <span className="badge-label">Total Crew:</span>
                            <span className="badge-value">{selectedSubmission.officersCrew?.length || 0}</span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-valid ${officersCrewFilter === 'valid' ? 'active' : ''}`}
                            onClick={() => setOfficersCrewFilter('valid')}
                            style={{cursor: 'pointer'}}
                            title="Show only valid crew members"
                          >
                            <span className="badge-label">Valid:</span>
                            <span className="badge-value">
                              {selectedSubmission.officersCrew?.filter(m => {
                                if (!m.dateExpiry) return false;
                                const expiryInfo = calculateTimeUntilExpiry(m.dateExpiry);
                                return expiryInfo && expiryInfo.days >= 0;
                              }).length || 0}
                            </span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-expired ${officersCrewFilter === 'expired' ? 'active' : ''}`}
                            onClick={() => setOfficersCrewFilter('expired')}
                            style={{cursor: 'pointer'}}
                            title="Show only expired crew members"
                          >
                            <span className="badge-label">Expired:</span>
                            <span className="badge-value">
                              {selectedSubmission.officersCrew?.filter(m => {
                                if (!m.dateExpiry) return false;
                                const expiryInfo = calculateTimeUntilExpiry(m.dateExpiry);
                                return expiryInfo && expiryInfo.days < 0;
                              }).length || 0}
                            </span>
                          </div>
                        </div>
                      </div>

                {/* Officers & Crew - Table Layout */}
                {selectedSubmission.officersCrew && selectedSubmission.officersCrew.length > 0 && (
                  <div className="detail-section">
                    <h4><i className="fas fa-id-card"></i> Officers & Crew (Seafarer's ID) ({filteredOfficersCrew.length} of {selectedSubmission.officersCrew.length})</h4>
                    <div className="crew-table-container">
                      <table className="crew-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Name</th>
                            <th>Position</th>
                            <th>Expiry Date</th>
                            <th>Status</th>
                            <th>File</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOfficersCrew.length === 0 ? (
                            <tr>
                              <td colSpan="7" style={{textAlign: 'center', padding: '40px', color: '#6c757d'}}>
                                <i className="fas fa-search" style={{fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5}}></i>
                                No crew members found matching "{officersCrewSearch}"
                              </td>
                            </tr>
                          ) : (
                          filteredOfficersCrew.map((member, index) => {
                            // Get expiry date from all possible fields (matching mobile app)
                            const expiryDateField = getOfficerCrewExpiryDate(member);
                            const expiryInfo = expiryDateField ? calculateTimeUntilExpiry(expiryDateField) : null;
                            const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                            
                            // Get crew member validation status
                            const crewMemberId = member.id || `crew_${index}`;
                            const validation = getCrewValidationStatus(crewMemberId, selectedSubmission.id);
                            
                            // Get file URL for officer/crew member
                            const fileUrl = getCertificateFileUrl(member);
                            const hasFile = !!fileUrl || (member.photoUrls && Array.isArray(member.photoUrls) && member.photoUrls.length > 0);
                            
                            // Use calculated status from expiryInfo if available, otherwise fall back to member.status or default
                            const displayStatus = expiryInfo?.status || member.status || (expiryDateField ? 'VALID' : 'NOT SET');
                            const statusClass = displayStatus.toLowerCase().replace(/\s+/g, '-');
                            
                            // Check if this member should be highlighted
                            const isHighlighted = highlightedCrewMemberId === crewMemberId;
                            
                            return (
                              <tr 
                                key={index}
                                id={`crew-member-${crewMemberId}`}
                                className={isHighlighted ? 'crew-member-highlighted' : ''}
                              >
                                <td>{index + 1}</td>
                                <td className="crew-name-cell">{member.name || 'N/A'}</td>
                                <td>{member.position || 'N/A'}</td>
                                <td>
                                  {expiryDateField ? (
                                    <div>
                                      <div>{expiryDateField}</div>
                                      {expiryDisplay && (
                                        <span className={`crew-remaining-days ${expiryDisplay.cssClass}`}>
                                          {expiryDisplay.displayText}
                                        </span>
                                      )}
                                    </div>
                                  ) : 'N/A'}
                                </td>
                                <td>
                                  {displayStatus && (
                                    <span className={`crew-status-badge ${getStatusClassName(displayStatus)}`}>
                                      {displayStatus}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                    <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                    {hasFile ? 'File attached' : 'No file'}
                                  </span>
                                </td>
                                <td className="actions-cell">
                                  <div className="table-actions">
                                    <button
                                      className={`btn-view ${hasFile || (member.photoUrls && Array.isArray(member.photoUrls) && member.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                      onClick={() => {
                                        if (hasFile || (member.photoUrls && Array.isArray(member.photoUrls) && member.photoUrls.length > 0)) {
                                          handleViewCertificate(member, selectedSubmission.id);
                                        }
                                      }}
                                      disabled={!hasFile && (!member.photoUrls || !Array.isArray(member.photoUrls) || member.photoUrls.length === 0)}
                                      title={hasFile || (member.photoUrls && Array.isArray(member.photoUrls) && member.photoUrls.length > 0) ? "View File" : "No file attached"}
                                    >
                                      View
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                  </div>
                )}

                  {/* Licenses Tab */}
                  {activeReviewTab === 'licenses' && (
                    <div className="vessel-details-sections">
                      {/* Licenses Search and Summary */}
                      <div className="certificates-search-section">
                        <div className="search-bar-container">
                          <div className="search-input-wrapper">
                            <i className="fas fa-search"></i>
                            <input
                              type="text"
                              placeholder="Search licenses by type, status, or expiry date..."
                              value={licensesSearch}
                              onChange={(e) => setLicensesSearch(e.target.value)}
                              className="certificates-search-input"
                            />
                            {licensesSearch && (
                              <button
                                className="clear-search-btn"
                                onClick={() => setLicensesSearch('')}
                                title="Clear search"
                              >
                                <i className="fas fa-times"></i>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="certificates-summary-badges">
                          <div 
                            className={`summary-badge ${licensesFilter === 'all' ? 'active' : ''}`}
                            onClick={() => setLicensesFilter('all')}
                            style={{cursor: 'pointer'}}
                            title="Show all licenses"
                          >
                            <span className="badge-label">Total Licenses:</span>
                            <span className="badge-value">{selectedSubmission.competencyLicenses?.length || 0}</span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-valid ${licensesFilter === 'valid' ? 'active' : ''}`}
                            onClick={() => setLicensesFilter('valid')}
                            style={{cursor: 'pointer'}}
                            title="Show only valid licenses"
                          >
                            <span className="badge-label">Valid:</span>
                            <span className="badge-value">
                              {selectedSubmission.competencyLicenses?.filter(license => {
                                const expiryDateField = getLicenseExpiryDate(license);
                                if (!expiryDateField) return false;
                                const expiryInfo = calculateTimeUntilExpiry(expiryDateField);
                                return expiryInfo && expiryInfo.days >= 0;
                              }).length || 0}
                            </span>
                          </div>
                          <div 
                            className={`summary-badge summary-badge-expired ${licensesFilter === 'expired' ? 'active' : ''}`}
                            onClick={() => setLicensesFilter('expired')}
                            style={{cursor: 'pointer'}}
                            title="Show only expired licenses"
                          >
                            <span className="badge-label">Expired:</span>
                            <span className="badge-value">
                              {selectedSubmission.competencyLicenses?.filter(license => {
                                const expiryDateField = getLicenseExpiryDate(license);
                                if (!expiryDateField) return false;
                                const expiryInfo = calculateTimeUntilExpiry(expiryDateField);
                                return expiryInfo && expiryInfo.days < 0;
                              }).length || 0}
                            </span>
                          </div>
                        </div>
                      </div>

                {/* Competency Licenses Table */}
                {selectedSubmission.competencyLicenses && selectedSubmission.competencyLicenses.length > 0 && (
                  <div className="detail-section">
                    <h4><i className="fas fa-certificate"></i> Competency Licenses ({filteredLicenses.length} of {selectedSubmission.competencyLicenses.length})</h4>
                    <div className="certificates-table-container">
                      <table className="certificates-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Name</th>
                            <th>License Type</th>
                            <th>Expiry Date</th>
                            <th>Status</th>
                            <th>File</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLicenses.length === 0 ? (
                            <tr>
                              <td colSpan="7" style={{textAlign: 'center', padding: '40px', color: '#6c757d'}}>
                                <i className="fas fa-search" style={{fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5}}></i>
                                No licenses found matching "{licensesSearch}"
                              </td>
                            </tr>
                          ) : (
                          filteredLicenses.map((license, index) => {
                            const licenseId = license.id ? `license_${license.id}` : `competency_license_${index}`;
                            const fileUrl = getCertificateFileUrl(license);
                            const hasFile = !!fileUrl || (license.photoUrls && Array.isArray(license.photoUrls) && license.photoUrls.length > 0);
                            // Get expiry date field - check licenseExpiry FIRST (mobile app's primary field), then expiryDate, then dateExpiry
                            const expiryDateField = getLicenseExpiryDate(license);
                            const expiryInfo = expiryDateField ? calculateTimeUntilExpiry(expiryDateField) : null;
                            const expiryDisplay = expiryInfo ? formatExpiryDisplay(expiryInfo) : null;
                            // Use calculated status from expiryInfo if available, otherwise fall back to license.status
                            const displayStatus = expiryInfo?.status || license.status;
                            
                            // Check if this license should be highlighted
                            const isHighlighted = highlightedLicenseId === licenseId || 
                                                  highlightedLicenseId === license.id ||
                                                  highlightedLicenseId === `license_${license.id}` ||
                                                  highlightedLicenseId === `competency_license_${index}`;
                            
                            return (
                              <tr 
                                key={index} 
                                id={`license-${selectedSubmission.id}-${licenseId}`}
                                className={isHighlighted ? 'license-highlighted' : ''}
                              >
                                <td>{index + 1}</td>
                                <td className="cert-type-cell">
                                  {license.name || 'N/A'}
                                </td>
                                <td className="cert-type-cell">
                                  {license.licenseType || 'Competency License'}
                                </td>
                                <td>
                                  {expiryDateField ? (
                                    <div>
                                      <div>{expiryDateField}</div>
                                      {expiryDisplay && (
                                        <span className={`cert-remaining-days ${expiryDisplay.cssClass}`}>
                                          {expiryDisplay.displayText}
                                        </span>
                                      )}
                                    </div>
                                  ) : 'N/A'}
                                </td>
                                <td>
                                  {displayStatus && (
                                    <span className={`cert-status-badge ${getStatusClassName(displayStatus)}`}>
                                      {displayStatus}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <span className={`cert-file-indicator ${hasFile ? 'has-file' : 'no-file'}`}>
                                    <i className={`fas ${hasFile ? 'fa-paperclip' : 'fa-exclamation-circle'}`}></i>
                                    {hasFile ? 'File attached' : 'No file'}
                                  </span>
                                </td>
                                <td className="actions-cell">
                                  <div className="table-actions">
                                    <button
                                      className={`btn-view ${hasFile || (license.photoUrls && Array.isArray(license.photoUrls) && license.photoUrls.length > 0) ? 'enabled' : 'disabled'}`}
                                      onClick={() => {
                                        if (hasFile || (license.photoUrls && Array.isArray(license.photoUrls) && license.photoUrls.length > 0)) {
                                          handleViewCertificate(license, selectedSubmission.id);
                                        }
                                      }}
                                      disabled={!hasFile && (!license.photoUrls || !Array.isArray(license.photoUrls) || license.photoUrls.length === 0)}
                                      title={hasFile || (license.photoUrls && Array.isArray(license.photoUrls) && license.photoUrls.length > 0) ? "View File" : "No file attached"}
                                    >
                                      View
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                  </div>
                )}

                  {/* Review Tab */}
                  {activeReviewTab === 'review' && (
                    <div className="vessel-details-sections">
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
                )}
                </div>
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
              <button 
                className="modal-close"
                onClick={() => setShowCertificateViewer(false)}
                style={{
                  background: '#fff',
                  border: '2px solid #dc3545',
                  color: '#dc3545',
                  fontSize: '1.5rem',
                  cursor: 'pointer',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  transition: 'all 0.2s ease',
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: '40px',
                  height: '40px'
                }}
                onMouseEnter={(e) => {
                  e.target.style.background = '#dc3545';
                  e.target.style.color = '#fff';
                }}
                onMouseLeave={(e) => {
                  e.target.style.background = '#fff';
                  e.target.style.color = '#dc3545';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="certificate-viewer-content">
              {/* Document Viewer */}
              <div className="document-viewer-panel">
                <h3><i className="fas fa-file-alt"></i> Certificate Document</h3>
                <div className="document-viewer">
                  {renderDocumentViewer()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminReview;

