import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { collection, query, where, getDocs, doc, updateDoc, getDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import archiveService from '../../services/archiveService';
import ClientLayout from '../ClientLayout';
import '../../styles/vessel-list.css';

function ClientVesselInfo() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [vessels, setVessels] = useState([]);
  const [selectedVessel, setSelectedVessel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expiredCertificates, setExpiredCertificates] = useState([]);
  const [expiringCertificates, setExpiringCertificates] = useState([]);
  const [validCertificates, setValidCertificates] = useState([]);
  const [showExpiredTable, setShowExpiredTable] = useState(false);
  const [showExpiringTable, setShowExpiringTable] = useState(false);
  const [showValidTable, setShowValidTable] = useState(false);
  const [showMainTable, setShowMainTable] = useState(true);
  const [showOfficersCrewTable, setShowOfficersCrewTable] = useState(false);
  const [archivedCertificates, setArchivedCertificates] = useState([]);
  const [showArchivedNotification, setShowArchivedNotification] = useState(false);
  const [lastArchivedCert, setLastArchivedCert] = useState(null);
  
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [expiredSearchTerm, setExpiredSearchTerm] = useState('');
  const [expiredFilterType, setExpiredFilterType] = useState('all');
  const [expiringSearchTerm, setExpiringSearchTerm] = useState('');
  const [expiringFilterType, setExpiringFilterType] = useState('all');
  const [validSearchTerm, setValidSearchTerm] = useState('');
  const [validFilterType, setValidFilterType] = useState('all');
  const [officersCrewSearchTerm, setOfficersCrewSearchTerm] = useState('');
  const [officersCrewFilterType, setOfficersCrewFilterType] = useState('all');
  
  // Filtered data states
  const [filteredExpiredCertificates, setFilteredExpiredCertificates] = useState([]);
  const [filteredExpiringCertificates, setFilteredExpiringCertificates] = useState([]);
  const [filteredValidCertificates, setFilteredValidCertificates] = useState([]);
  const [filteredOfficersCrew, setFilteredOfficersCrew] = useState([]);
  
  // Refs for scroll targets
  const mainTableRef = useRef(null);
  const expiredTableRef = useRef(null);
  const expiringTableRef = useRef(null);
  const validTableRef = useRef(null);
  const officersCrewTableRef = useRef(null);

  // Define fetchUserVessel before useEffect hooks to avoid initialization errors
  const fetchUserVessel = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const allVessels = [];
      
      // First, get owned vessels
      const vesselsQuery = query(collection(db, 'vessels'), where('userId', '==', user.uid));
      const vesselsSnapshot = await getDocs(vesselsQuery);
      
      vesselsSnapshot.forEach(doc => {
        allVessels.push({
          id: doc.id,
          ...doc.data(),
          isOwned: true
        });
      });

      // Then, get accessible vessels
      const userDoc = await getDoc(doc(db, 'client', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const vesselAccess = userData.vesselAccess || [];
        
        for (const access of vesselAccess) {
          if (access.isActive && access.vesselId) {
            try {
              const vesselDoc = await getDoc(doc(db, 'vessels', access.vesselId));
              if (vesselDoc.exists()) {
                const vesselData = {
                  id: vesselDoc.id,
                  ...vesselDoc.data(),
                  isOwned: false,
                  isAccessGranted: true,
                  accessLevel: access.accessLevel,
                  grantedAt: access.grantedAt,
                  validUntil: access.validUntil
                };
                // Only add if not already in the list (avoid duplicates)
                if (!allVessels.find(v => v.id === vesselData.id)) {
                  allVessels.push(vesselData);
                }
              }
            } catch (error) {
              console.error('Error fetching accessible vessel:', access.vesselId, error);
            }
          }
        }
      }

      if (allVessels.length > 0) {
        setVessels(allVessels);
        setSelectedVessel(allVessels[0]); // Select first vessel by default
      } else {
        setVessels([]);
        setSelectedVessel(null);
        setError('No vessel found. You can register a new vessel or request access to an existing one.');
      }
      
    } catch (error) {
      console.error('Error fetching vessels:', error);
      setError('Failed to load vessel information. Please try again.');
      toast.error('Failed to load vessel information');
      setVessels([]);
      setSelectedVessel(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchUserVessel();
  }, [user, fetchUserVessel]);

  useEffect(() => {
    if (selectedVessel) {
      calculateCertificateStatus();
    }
  }, [selectedVessel]);

  // Filter expired certificates
  useEffect(() => {
    let filtered = expiredCertificates;

    if (expiredSearchTerm) {
      filtered = filtered.filter(cert =>
        cert.name.toLowerCase().includes(expiredSearchTerm.toLowerCase()) ||
        cert.type.toLowerCase().includes(expiredSearchTerm.toLowerCase())
      );
    }

    if (expiredFilterType !== 'all') {
      if (expiredFilterType === 'with-expiry') {
        filtered = filtered.filter(cert => cert.source === 'expiry');
      } else if (expiredFilterType === 'competency-certificates') {
        filtered = filtered.filter(cert => cert.source === 'competency');
      } else if (expiredFilterType === 'competency-licenses') {
        filtered = filtered.filter(cert => cert.source === 'license');
      } else {
        filtered = filtered.filter(cert => cert.type.toLowerCase() === expiredFilterType.toLowerCase());
      }
    }

    setFilteredExpiredCertificates(filtered);
  }, [expiredCertificates, expiredSearchTerm, expiredFilterType]);

  // Filter expiring certificates
  useEffect(() => {
    let filtered = expiringCertificates;

    if (expiringSearchTerm) {
      filtered = filtered.filter(cert =>
        cert.name.toLowerCase().includes(expiringSearchTerm.toLowerCase()) ||
        cert.type.toLowerCase().includes(expiringSearchTerm.toLowerCase())
      );
    }

    if (expiringFilterType !== 'all') {
      if (expiringFilterType === 'with-expiry') {
        filtered = filtered.filter(cert => cert.source === 'expiry');
      } else if (expiringFilterType === 'competency-certificates') {
        filtered = filtered.filter(cert => cert.source === 'competency');
      } else if (expiringFilterType === 'competency-licenses') {
        filtered = filtered.filter(cert => cert.source === 'license');
      } else {
        filtered = filtered.filter(cert => cert.type.toLowerCase() === expiringFilterType.toLowerCase());
      }
    }

    setFilteredExpiringCertificates(filtered);
  }, [expiringCertificates, expiringSearchTerm, expiringFilterType]);

  // Filter valid certificates
  useEffect(() => {
    let filtered = validCertificates;

    if (validSearchTerm) {
      filtered = filtered.filter(cert =>
        cert.name.toLowerCase().includes(validSearchTerm.toLowerCase()) ||
        cert.type.toLowerCase().includes(validSearchTerm.toLowerCase())
      );
    }

    if (validFilterType !== 'all') {
      if (validFilterType === 'with-expiry') {
        filtered = filtered.filter(cert => cert.source === 'expiry');
      } else if (validFilterType === 'competency-certificates') {
        filtered = filtered.filter(cert => cert.source === 'competency');
      } else if (validFilterType === 'competency-licenses') {
        filtered = filtered.filter(cert => cert.source === 'license');
      } else {
        filtered = filtered.filter(cert => cert.type.toLowerCase() === validFilterType.toLowerCase());
      }
    }

    setFilteredValidCertificates(filtered);
  }, [validCertificates, validSearchTerm, validFilterType]);

  // Filter officers and crew
  useEffect(() => {
    if (!selectedVessel?.officersCrew) {
      setFilteredOfficersCrew([]);
      return;
    }

    let filtered = selectedVessel.officersCrew;

    if (officersCrewSearchTerm) {
      filtered = filtered.filter(officer =>
        officer.name?.toLowerCase().includes(officersCrewSearchTerm.toLowerCase()) ||
        officer.position?.toLowerCase().includes(officersCrewSearchTerm.toLowerCase()) ||
        officer.licenseType?.toLowerCase().includes(officersCrewSearchTerm.toLowerCase())
      );
    }

      if (officersCrewFilterType !== 'all') {
        if (officersCrewFilterType === 'valid') {
          filtered = filtered.filter(officer => {
            const expiryDateField = getOfficerExpiryDate(officer);
            if (!expiryDateField) return false;
            const parsedDate = parseExpiryDate(expiryDateField);
            return parsedDate && parsedDate > new Date();
          });
        } else if (officersCrewFilterType === 'expired') {
          filtered = filtered.filter(officer => {
            const expiryDateField = getOfficerExpiryDate(officer);
            if (!expiryDateField) return false;
            const parsedDate = parseExpiryDate(expiryDateField);
            return parsedDate && parsedDate <= new Date();
          });
        }
      }

    setFilteredOfficersCrew(filtered);
  }, [selectedVessel?.officersCrew, officersCrewSearchTerm, officersCrewFilterType]);

  // Helper function to extract file URL from certificate object
  const getCertificateFileUrl = (cert) => {
    if (!cert) return null;
    
    // Try multiple possible URL field names
    return cert.certificateFileUrl || 
           cert.fileUrl || 
           cert.url || 
           cert.downloadURL ||
           cert.certificateFile?.url ||
           cert.file?.url ||
           cert.documentUrl ||
           cert.attachmentUrl ||
           cert.cloudinaryUrl ||
           null;
  };

  const getOfficerFileUrl = (officer) => {
    if (!officer) return null;

    const possibleUrls = [
      officer.certificateFileUrl,
      officer.certificateCloudinaryUrl,
      officer.certificateFile?.secure_url,
      officer.certificateFile?.url,
      officer.certificateFile?.downloadURL,
      officer.certificateFile?.fileUrl,
      officer.fileUrl,
      officer.url,
      officer.downloadURL,
      officer.scannedFileUrl,
      officer.scannedFile?.url,
      officer.documentUrl,
      officer.attachmentUrl,
      officer.uploadedPhotoUrl,
      officer.uploadedPhoto?.url,
      officer.sirbFileUrl,
      officer.seafarerCertificateUrl,
      officer.seafarerDocumentUrl,
      officer.seafarerIdFileUrl
    ];

    for (const url of possibleUrls) {
      if (typeof url === 'string' && url.trim() !== '') {
        return url;
      }
    }

    if (typeof officer.certificateFile === 'string' && officer.certificateFile.trim() !== '') {
      if (officer.certificateFile.startsWith('http') || officer.certificateFile.startsWith('data:')) {
        return officer.certificateFile;
      }
    }

    if (officer.certificateFile && typeof officer.certificateFile === 'object') {
      const nestedUrl =
        officer.certificateFile.secure_url ||
        officer.certificateFile.downloadURL ||
        officer.certificateFile.link ||
        officer.certificateFile.fileUrl ||
        officer.certificateFile.path;

      if (nestedUrl && typeof nestedUrl === 'string' && nestedUrl.trim() !== '') {
        return nestedUrl;
      }
    }

    return null;
  };

  // Helper function to get expiry date from officer/crew member
  // Checks multiple possible field names in order of preference
  const getOfficerExpiryDate = (officer) => {
    // Check all possible expiry date fields in order of preference
    // dateExpiry is the primary field used in VesselForm
    return officer.dateExpiry || 
           officer.expiryDate || 
           officer.licenseExpiry || 
           officer.seafarerIdExpiry ||
           null;
  };

  // Helper function to parse dates in various formats (ISO, dd/MM/yyyy, etc.)
  const parseExpiryDate = (dateField) => {
    if (!dateField) return null;
    
    // If it's a Firestore timestamp, convert it
    if (dateField.toDate) {
      return dateField.toDate();
    }
    
    // If it's already a Date object
    if (dateField instanceof Date) {
      return dateField;
    }
    
    // If it's a string, try to parse it
    if (typeof dateField === 'string') {
      // First, try ISO format (yyyy-MM-dd) - this is the preferred format
      let parsed = new Date(dateField);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
      
      // Try parsing dd/MM/yyyy format (legacy format from mobile app)
      const ddMMyyyyMatch = dateField.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (ddMMyyyyMatch) {
        const [, day, month, year] = ddMMyyyyMatch;
        parsed = new Date(parseInt(year), parseInt(month) - 1, parseInt(day)); // month is 0-indexed
        if (!isNaN(parsed.getTime())) {
          return parsed;
        }
      }
      
      // Try MM/dd/yyyy format (US format)
      const mmDDyyyyMatch = dateField.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (mmDDyyyyMatch) {
        const [, month, day, year] = mmDDyyyyMatch;
        parsed = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        if (!isNaN(parsed.getTime())) {
          return parsed;
        }
      }
      
      // Last attempt: try parsing as-is
      parsed = new Date(dateField);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    
    return null;
  };

  const calculateCertificateStatus = () => {
    if (!selectedVessel) return;

    // Normalize dates to start of day for accurate comparison
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
    
    const expiredCerts = [];
    const expiringCerts = [];
    const validCerts = [];

    // Check all certificate types for expired and expiring certificates
    const certificates = [
      ...(selectedVessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
      ...(selectedVessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
      ...(selectedVessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
      ...(selectedVessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
      ...(selectedVessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
    ];

    certificates.forEach(cert => {
      // Check different expiry fields based on certificate source/type
      // For COC (competencyCertificates): certificateExpiry, seafarerIdExpiry, expiryDate, dateExpiry
      // For License: licenseExpiry, expiryDate, dateExpiry
      // For SIRB (officersCrew): seafarerIdExpiry, dateExpiry
      // For other certificates: dateExpiry, expiryDate, dateExpiration, expirationDate
      let expiryDateField;
      if (cert.source === 'competency') {
        // COC certificates - check certificateExpiry first (what mobile app saves)
        expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
      } else if (cert.source === 'license') {
        // License certificates
        expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
      } else if (cert.source === 'officersCrew' || cert.source === 'sirb') {
        // SIRB certificates
        expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
      } else {
        // Other certificates (ship certificates)
        expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
      }
      
      if (!expiryDateField) return;

      // Use the helper function to parse the date
      let expiryDate = parseExpiryDate(expiryDateField);

      // Skip invalid dates
      if (!expiryDate || isNaN(expiryDate.getTime())) {
        console.warn('Invalid date detected for certificate:', cert, 'Date field:', expiryDateField);
        return;
      }

      // Normalize expiry date to start of day for accurate comparison
      expiryDate = new Date(expiryDate.getFullYear(), expiryDate.getMonth(), expiryDate.getDate());

      // Determine certificate name and type
      let certName = 'Unknown Certificate';
      let certType = 'Certificate';
      
      if (cert.source === 'officersCrew') {
        // For officersCrew, use position as the certificate name
        certName = cert.position || cert.name || 'Unknown Position';
        certType = 'SIRB';
      } else {
        const nameField = cert.certificateType || cert.name || cert.licenseType || cert.certificateName || cert.title || cert.certName;
        
        if (nameField) {
          certName = nameField;
          if (cert.source === 'license') {
            certType = 'License';
          } else {
            certType = 'Certificate';
          }
        }
      }

      // Extract file URL from certificate
      const fileUrl = cert.source === 'officersCrew' 
        ? getOfficerFileUrl(cert) 
        : getCertificateFileUrl(cert);

      const certData = {
        name: certName,
        expiryDate: expiryDate.toISOString().split('T')[0],
        type: certType,
        source: cert.source,
        fileUrl: fileUrl,
        originalCert: cert // Keep reference to original cert for finding it later
      };

      if (expiryDate < today) {
        // Certificate has expired
        const daysExpired = Math.floor((today - expiryDate) / (1000 * 60 * 60 * 24));
        expiredCerts.push({
          ...certData,
          daysExpired: daysExpired
        });
      } else if (expiryDate >= today && expiryDate <= thirtyDaysFromNow) {
        // Certificate is expiring within 30 days
        const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
        expiringCerts.push({
          ...certData,
          daysUntilExpiry: daysUntilExpiry
        });
      } else {
        // Certificate is valid (not expired and not expiring soon)
        const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
        validCerts.push({
          ...certData,
          daysUntilExpiry: daysUntilExpiry
        });
      }
    });

    setExpiredCertificates(expiredCerts);
    setExpiringCertificates(expiringCerts);
    setValidCertificates(validCerts);
  };

  const getExpiredCertificatesCount = () => {
    return expiredCertificates.length;
  };

  const getExpiringCertificatesCount = () => {
    return expiringCertificates.length;
  };

  const getValidCertificatesCount = () => {
    return validCertificates.length;
  };

  const getOfficersCrewCount = () => {
    return selectedVessel?.officersCrew?.length || 0;
  };

  const getValidOfficersCrewCount = () => {
    if (!selectedVessel?.officersCrew) return 0;
    return selectedVessel.officersCrew.filter(officer => {
      const expiryDateField = getOfficerExpiryDate(officer);
      if (!expiryDateField) return false;
      const expiryDate = parseExpiryDate(expiryDateField);
      return expiryDate && expiryDate > new Date();
    }).length;
  };

  const getExpiredOfficersCrewCount = () => {
    if (!selectedVessel?.officersCrew) return 0;
    return selectedVessel.officersCrew.filter(officer => {
      const expiryDateField = getOfficerExpiryDate(officer);
      if (!expiryDateField) return false;
      const expiryDate = parseExpiryDate(expiryDateField);
      return expiryDate && expiryDate <= new Date();
    }).length;
  };

  // Smooth scroll function with highlight effect
  const smoothScrollTo = (ref, offset = 80) => {
    if (ref.current) {
      const elementPosition = ref.current.offsetTop;
      const offsetPosition = elementPosition - offset;
      
      // Add highlight class for visual feedback
      ref.current.classList.add('scroll-highlight');
      
      // Remove highlight class after animation
      setTimeout(() => {
        if (ref.current) {
          ref.current.classList.remove('scroll-highlight');
        }
      }, 2000);
      
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  const handleExpiredCardClick = () => {
    setShowExpiredTable(true);
    setShowExpiringTable(false);
    setShowValidTable(false);
    setShowMainTable(false);
    setShowOfficersCrewTable(false);
    
    // Scroll to expired table after state update
    setTimeout(() => {
      smoothScrollTo(expiredTableRef);
    }, 100);
  };

  const handleExpiringCardClick = () => {
    setShowExpiredTable(false);
    setShowExpiringTable(true);
    setShowValidTable(false);
    setShowMainTable(false);
    setShowOfficersCrewTable(false);
    
    // Scroll to expiring table after state update
    setTimeout(() => {
      smoothScrollTo(expiringTableRef);
    }, 100);
  };

  const handleValidCardClick = () => {
    setShowExpiredTable(false);
    setShowExpiringTable(false);
    setShowValidTable(true);
    setShowMainTable(false);
    setShowOfficersCrewTable(false);
    
    // Scroll to valid table after state update
    setTimeout(() => {
      smoothScrollTo(validTableRef);
    }, 100);
  };

  const handleMainCardClick = () => {
    setShowExpiredTable(false);
    setShowExpiringTable(false);
    setShowValidTable(false);
    setShowMainTable(true);
    setShowOfficersCrewTable(false);
    
    // Scroll to main table after state update
    setTimeout(() => {
      smoothScrollTo(mainTableRef);
    }, 100);
  };

  const handleOfficersCrewCardClick = () => {
    setShowExpiredTable(false);
    setShowExpiringTable(false);
    setShowValidTable(false);
    setShowMainTable(false);
    setShowOfficersCrewTable(true);
    
    // Scroll to officers and crew table after state update
    setTimeout(() => {
      smoothScrollTo(officersCrewTableRef);
    }, 100);
  };

  const handleViewOfficer = (officer) => {
    const fileUrl = getOfficerFileUrl(officer);

    if (fileUrl) {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    toast.info('No file attached to this officer or crew member.', { autoClose: 3000 });
  };

  const handleUpdateOfficer = (officerIndex) => {
    navigate(`/vessels/edit/${selectedVessel.id}?section=officers-crew&officer=${officerIndex}`);
  };

  const handleDeleteOfficer = async (officerIndex) => {
    const officerToDelete = selectedVessel.officersCrew[officerIndex];
    
    if (!window.confirm(`Are you sure you want to delete ${officerToDelete.name || 'this officer/crew member'}?\n\nThis will be moved to Trash and can be recovered anytime from there.`)) {
      return;
    }

    try {
      const { db } = await import('../../firebase');
      const { doc, updateDoc } = await import('firebase/firestore');
      const archiveService = (await import('../../services/archiveService')).default;
      
      // Archive the officer/crew first
      console.log('📦 Archiving officer/crew before deletion');
      await archiveService.archiveOfficerCrew(
        officerToDelete,
        selectedVessel.id,
        selectedVessel.vesselName || 'Unknown Vessel',
        {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email
        },
        'Deleted by client'
      );
      
      // Now remove from vessel's array
      const updatedOfficersCrew = selectedVessel.officersCrew.filter((_, index) => index !== officerIndex);
      
      await updateDoc(doc(db, 'vessels', selectedVessel.id), {
        officersCrew: updatedOfficersCrew,
        lastUpdated: new Date().toISOString()
      });
      
      // Update local state
      setVessels(prevVessels => 
        prevVessels.map(v => 
          v.id === selectedVessel.id 
            ? { ...v, officersCrew: updatedOfficersCrew }
            : v
        )
      );
      setSelectedVessel(prev => ({
        ...prev,
        officersCrew: updatedOfficersCrew
      }));
      
      toast.success(`${officerToDelete.name || 'Officer/crew member'} moved to Trash successfully. You can restore it from Trash anytime.`);
    } catch (error) {
      console.error('Error archiving officer:', error);
      toast.error('Failed to archive officer/crew member. Please try again.');
    }
  };

  const handleUpdateCertificate = async (certificate) => {
    // Send admin notification for certificate update attempt
    try {
      const { createCertificateUpdateNotification, sendAdminCertificateNotification } = await import('../../utils/notificationUtils');
      const { db } = await import('../../firebase');
      const { addDoc, collection, query, where, getDocs, setDoc, doc } = await import('firebase/firestore');
      
      const vesselData = {
        id: selectedVessel.id,
        vesselName: selectedVessel.vesselName || 'Unknown Vessel',
        userId: user?.uid
      };
      
      const certificateData = {
        certificateType: certificate.name,
        name: certificate.name,
        dateExpiry: certificate.expiryDate
      };
      
      // Create notification for certificate update attempt
      const notificationData = createCertificateUpdateNotification(
        vesselData, 
        certificateData, 
        'update_attempt', 
        user
      );
      
      // Send to all admins
      await sendAdminCertificateNotification(
        notificationData, 
        db, 
        setDoc, 
        doc, 
        collection, 
        query, 
        where, 
        getDocs
      );
      
      console.log('🔔 Admin notification sent for certificate update attempt');
    } catch (notificationError) {
      console.error('❌ Error sending admin notification:', notificationError);
      // Don't fail the navigation if notification fails
    }
    
    // Redirect to vessel form in edit mode with specific certificate highlighted
    if (selectedVessel) {
      navigate(`/vessels/edit/${selectedVessel.id}?certificate=${encodeURIComponent(certificate.name)}`);
    }
  };

  const handleViewDetails = () => {
    if (selectedVessel) {
      navigate(`/vessels/edit/${selectedVessel.id}?mode=review`);
    }
  };

  const handleEditVessel = () => {
    if (selectedVessel) {
      navigate(`/vessels/edit/${selectedVessel.id}`);
    }
  };

  const handleViewCertificate = (certificate) => {
    const fileUrl = certificate.fileUrl || getCertificateFileUrl(certificate);
    
    if (fileUrl) {
      // Open file in new tab
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    } else {
      toast.info('No file attached to this certificate.');
    }
  };

  const handleDeleteCertificate = async (certificate) => {
    // Confirm deletion
    const confirmed = window.confirm(
      `Are you sure you want to delete the certificate "${certificate.name}"?\n\nThis certificate will be archived and can be recovered by an administrator anytime.`
    );
    
    if (!confirmed) return;

    try {
      toast.info('Archiving certificate...');
      
      // Find the original certificate from vessel data
      let originalCert = null;
      let sourceArray = null;
      let certIndex = -1;
      
      // Search in all certificate arrays
      const certificateArrays = [
        { name: 'certificates', array: selectedVessel.certificates },
        { name: 'expiryCertificates', array: selectedVessel.expiryCertificates },
        { name: 'competencyCertificates', array: selectedVessel.competencyCertificates },
        { name: 'competencyLicenses', array: selectedVessel.competencyLicenses }
      ];
      
      for (const source of certificateArrays) {
        if (!source.array) continue;
        
        certIndex = source.array.findIndex(cert => {
          const expiryField = cert.dateExpiry || cert.expiryDate;
          const certName = cert.certificateType || cert.name || cert.licenseType;
          
          return certName === certificate.name && 
                 (expiryField?.toString().includes(certificate.expiryDate) || 
                  new Date(expiryField).toISOString().split('T')[0] === certificate.expiryDate);
        });
        
        if (certIndex !== -1) {
          originalCert = source.array[certIndex];
          sourceArray = source.name;
          break;
        }
      }
      
      if (!originalCert || !sourceArray) {
        toast.error('Certificate not found in vessel data');
        return;
      }

      // Prepare certificate data for archiving
      const certificateData = {
        ...originalCert,
        certificateType: certificate.name,
        vesselId: selectedVessel.id,
        vesselName: selectedVessel.vesselName,
        source: certificate.source,
        archivedFrom: sourceArray
      };

      // Archive the certificate using archiveService (embedded entity)
      const adminInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email
      };

      // Remove certificate from vessel document first
      const updatedArray = selectedVessel[sourceArray].filter((_, index) => index !== certIndex);
      const vesselRef = doc(db, 'vessels', selectedVessel.id);
      
      await updateDoc(vesselRef, {
        [sourceArray]: updatedArray
      });

      // Then archive the certificate (use archiveEmbeddedEntity for certificates stored in vessel arrays)
      await archiveService.archiveEmbeddedEntity(
        'certificates',
        `${selectedVessel.id}_${sourceArray}_${certIndex}`, // Create a unique ID
        certificateData,
        'User deleted valid certificate',
        adminInfo,
        { vesselId: selectedVessel.id, vesselName: selectedVessel.vesselName }
      );

      // Update local vessel state
      setVessels(prevVessels => 
        prevVessels.map(v => 
          v.id === selectedVessel.id 
            ? { ...v, [sourceArray]: updatedArray }
            : v
        )
      );
      setSelectedVessel(prev => ({
        ...prev,
        [sourceArray]: updatedArray
      }));

      // Immediately recalculate certificate status with the updated vessel
      // Calculate with the new vessel data directly
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
      
      // Create updated vessel data for calculation
      const updatedVesselData = {
        ...selectedVessel,
        [sourceArray]: updatedArray
      };
      
      // Combine all certificates from the updated vessel
      const allCertificates = [
        ...(updatedVesselData.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiryCertificates' })),
        ...(updatedVesselData.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
        ...(updatedVesselData.competencyCertificates || []).map(cert => ({ ...cert, source: 'competencyCertificates' })),
        ...(updatedVesselData.safetyDocuments || []).map(cert => ({ ...cert, source: 'safetyDocuments' }))
      ];

      const expiredCerts = [];
      const expiringCerts = [];
      const validCerts = [];

      allCertificates.forEach(cert => {
        const expiryDateField = cert.dateExpiry || cert.expiryDate;
        if (!expiryDateField) return;

        // Use the helper function to parse the date
        const expiryDate = parseExpiryDate(expiryDateField);

        if (!expiryDate || isNaN(expiryDate.getTime())) return;

        const certData = {
          id: cert.id || `${cert.certificateName}_${Math.random()}`,
          name: cert.certificateName || cert.name,
          expiryDate: expiryDate,
          source: cert.source
        };

        if (expiryDate < today) {
          const daysExpired = Math.floor((today - expiryDate) / (1000 * 60 * 60 * 24));
          expiredCerts.push({ ...certData, daysExpired });
        } else if (expiryDate >= today && expiryDate <= thirtyDaysFromNow) {
          const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
          expiringCerts.push({ ...certData, daysUntilExpiry });
        } else {
          const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
          validCerts.push({ ...certData, daysUntilExpiry });
        }
      });

      // Update all certificate states immediately
      setExpiredCertificates(expiredCerts);
      setExpiringCertificates(expiringCerts);
      setValidCertificates(validCerts);

      // Add to archived certificates list
      setArchivedCertificates(prev => [...prev, certificate]);
      setLastArchivedCert(certificate);
      setShowArchivedNotification(true);

      // Auto-hide notification after 5 seconds
      setTimeout(() => {
        setShowArchivedNotification(false);
      }, 5000);

      toast.success('Certificate archived successfully! It can be recovered by an administrator anytime.');
      
    } catch (error) {
      console.error('Error archiving certificate:', error);
      toast.error('Failed to archive certificate. Please try again.');
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      'approved': { class: 'status-approved', text: 'APPROVED', icon: 'fas fa-check-circle' },
      'pending': { class: 'status-pending', text: 'PENDING', icon: 'fas fa-clock' },
      'declined': { class: 'status-declined', text: 'DECLINED', icon: 'fas fa-times-circle' }
    };

    const config = statusConfig[status] || statusConfig['pending'];
    
    return (
      <span className={`status-badge ${config.class}`}>
        <i className={config.icon}></i>
        {config.text}
      </span>
    );
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    } catch (error) {
      return 'N/A';
    }
  };

  const content = loading ? (
    <div className="vessel-list-container">
      <div className="loading">Loading your vessel information...</div>
    </div>
  ) : error ? (
    <div className="vessel-list-container">
      <div className="vessel-list-header">
        <h2>My Vessel Information</h2>
        <p>View details of your registered vessel</p>
      </div>
      <div className="no-vessels">
        <div className="error-message">
          <i className="fas fa-exclamation-triangle"></i>
          <p>{error}</p>
          <div className="action-buttons">
            <button 
              className="action-btn primary"
              onClick={() => navigate('/vessels/new')}
            >
              <i className="fas fa-ship"></i>
              Register Vessel
            </button>
            <button 
              className="action-btn secondary"
              onClick={() => navigate('/request-vessel-access')}
            >
              <i className="fas fa-hand-paper"></i>
              Request Access
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : !selectedVessel ? (
    <div className="vessel-list-container">
      <div className="vessel-list-header">
        <h2>My Vessel Information</h2>
        <p>View details of your registered vessel</p>
      </div>
      <div className="no-vessels">
        <div className="no-vessel-message">
          <i className="fas fa-ship"></i>
          <p>No vessel registered yet.</p>
          <div className="action-buttons">
            <button 
              className="action-btn primary"
              onClick={() => navigate('/vessels/new')}
            >
              <i className="fas fa-plus"></i>
              Register Your First Vessel
            </button>
            <button 
              className="action-btn secondary"
              onClick={() => navigate('/request-vessel-access')}
            >
              <i className="fas fa-hand-paper"></i>
              Request Access
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="vessel-list-container">
      <div className="vessel-list-header">
        <h2>My Vessel Information</h2>
        <p>View details of your registered vessels</p>
      </div>

      {/* Vessel Tabs */}
      {vessels.length > 1 && (
        <div className="vessel-tabs">
          {vessels.map(v => (
            <button
              key={v.id}
              className={`vessel-tab ${selectedVessel?.id === v.id ? 'active' : ''}`}
              onClick={() => setSelectedVessel(v)}
            >
              <i className="fas fa-ship"></i>
              <span className="vessel-name">{v.vesselName || 'Unknown Vessel'}</span>
              <span className="vessel-type">{v.isOwned ? '(Owned)' : '(Access Granted)'}</span>
            </button>
          ))}
        </div>
      )}

      {/* Vessel Summary Card */}
      {selectedVessel && (
        <div className="vessel-summary-card">
        <div className="summary-header">
          <div className="vessel-icon">
            <i className="fas fa-ship"></i>
          </div>
          <div className="vessel-title">
            <h3>{selectedVessel?.vesselName || 'Unknown Vessel'}</h3>
            <p>{selectedVessel?.isOwned ? 'Your Owned Vessel' : 'Vessel Access Granted'}</p>
          </div>
          <div className="vessel-status">
            {getStatusBadge(selectedVessel?.submissionStatus)}
          </div>
        </div>
        
        <div className="summary-details">
          <div className="detail-row">
            <span className="detail-label">Vessel Type:</span>
            <span className="detail-value">{selectedVessel?.vesselType || 'N/A'}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Master:</span>
            <span className="detail-value">{selectedVessel?.master || 'N/A'}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Contact:</span>
            <span className="detail-value">{selectedVessel?.contactNumber || 'N/A'}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Submitted:</span>
            <span className="detail-value">{formatDate(selectedVessel?.submittedAt)}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Last Updated:</span>
            <span className="detail-value">{formatDate(selectedVessel?.updatedAt)}</span>
          </div>
        </div>
      </div>
      )}

      {/* Certificate Status Cards */}
      {selectedVessel && (
        <>
          <div className="vessel-stats-filter">
        <div className="stats-cards">
          <div className="stat-card total-approved-card" onClick={handleValidCardClick} title="Click to view valid certificates">
            <div className="stat-icon">
              <i className="fas fa-check-circle"></i>
            </div>
            <div className="stat-content">
              <div className="stat-number">{getValidCertificatesCount()}</div>
              <div className="stat-label">Valid Certificates</div>
            </div>
          </div>
          
          <div className="stat-card expired-cert-card" onClick={handleExpiredCardClick} title="Click to view expired certificates">
            <div className="stat-icon">
              <i className="fas fa-times-circle"></i>
            </div>
            <div className="stat-content">
              <div className="stat-number">{getExpiredCertificatesCount()}</div>
              <div className="stat-label">Expired Certificates</div>
            </div>
          </div>
          
          <div className="stat-card expiring-cert-card" onClick={handleExpiringCardClick} title="Click to view certificates expiring soon">
            <div className="stat-icon">
              <i className="fas fa-exclamation-triangle"></i>
            </div>
            <div className="stat-content">
              <div className="stat-number">{getExpiringCertificatesCount()}</div>
              <div className="stat-label">Expiring Soon</div>
            </div>
          </div>
          
          <div className="stat-card officers-crew-card" onClick={handleOfficersCrewCardClick} title="Click to view officers and crew">
            <div className="stat-icon">
              <i className="fas fa-users"></i>
            </div>
            <div className="stat-content">
              <div className="stat-number">{getOfficersCrewCount()}</div>
              <div className="stat-label">Officers and Crew</div>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filter Controls */}
      {showMainTable && (
        <div className="combined-search-filter-section">
          <div className="search-filter-controls">
            <div className="search-group">
              <div className="search-container">
                <input
                  type="text"
                  placeholder="Search vessel details..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
                {searchTerm && (
                  <button
                    className="clear-search-btn"
                    onClick={() => setSearchTerm('')}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            
            <div className="filter-group">
              <label htmlFor="dateFilter" className="filter-label">
                <i className="fas fa-calendar-alt"></i>
                Filter by Registration Date
              </label>
              <input
                type="date"
                id="dateFilter"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="date-filter-input"
              />
              {dateFilter && (
                <button
                  className="clear-date-filter"
                  onClick={() => setDateFilter('')}
                  title="Clear date filter"
                >
                  <i className="fas fa-times"></i>
                </button>
              )}
            </div>
          </div>
          
          {(searchTerm || dateFilter) && (
            <div className="active-filters">
              <span className="filter-info">
                Showing vessel information
                {searchTerm && <span className="filter-tag">Search: "{searchTerm}"</span>}
                {dateFilter && <span className="filter-tag">Date: {dateFilter}</span>}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Expired Certificates Search and Filter */}
      {showExpiredTable && (
        <div className="combined-search-filter-section">
          <div className="search-filter-controls">
            <div className="search-group">
              <div className="search-container">
                <input
                  type="text"
                  placeholder="Search vessels or certificates..."
                  value={expiredSearchTerm}
                  onChange={(e) => setExpiredSearchTerm(e.target.value)}
                  className="search-input"
                />
                {expiredSearchTerm && (
                  <button
                    className="clear-search-btn"
                    onClick={() => setExpiredSearchTerm('')}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            
            <div className="filter-group">
              <label htmlFor="expiredFilterType" className="filter-label">
                <i className="fas fa-filter"></i>
                Filter by Type
              </label>
              <select
                id="expiredFilterType"
                value={expiredFilterType}
                onChange={(e) => setExpiredFilterType(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Types</option>
                <option value="with-expiry">With Expiry Certificates</option>
                <option value="competency-certificates">Competency Certificates</option>
                <option value="competency-licenses">Competency Licenses</option>
              </select>
            </div>
          </div>
          
          {(expiredSearchTerm || expiredFilterType !== 'all') && (
            <div className="active-filters">
              <span className="filter-info">
                Showing {filteredExpiredCertificates.length} of {expiredCertificates.length} expired certificates
                {expiredSearchTerm && <span className="filter-tag">Search: "{expiredSearchTerm}"</span>}
                {expiredFilterType !== 'all' && (
                  <span className="filter-tag">
                    Type: {
                      expiredFilterType === 'with-expiry' ? 'With Expiry Certificates' :
                      expiredFilterType === 'competency-certificates' ? 'Competency Certificates' :
                      expiredFilterType === 'competency-licenses' ? 'Competency Licenses' :
                      expiredFilterType
                    }
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Valid Certificates Search and Filter */}
      {showValidTable && (
        <div className="combined-search-filter-section">
          <div className="search-filter-controls">
            <div className="search-group">
              <div className="search-container">
                <input
                  type="text"
                  placeholder="Search vessels or certificates..."
                  value={validSearchTerm}
                  onChange={(e) => setValidSearchTerm(e.target.value)}
                  className="search-input"
                />
                {validSearchTerm && (
                  <button
                    className="clear-search-btn"
                    onClick={() => setValidSearchTerm('')}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            
            <div className="filter-group">
              <label htmlFor="validFilterType" className="filter-label">
                <i className="fas fa-filter"></i>
                Filter by Type
              </label>
              <select
                id="validFilterType"
                value={validFilterType}
                onChange={(e) => setValidFilterType(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Types</option>
                <option value="with-expiry">With Expiry Certificates</option>
                <option value="competency-certificates">Competency Certificates</option>
                <option value="competency-licenses">Competency Licenses</option>
              </select>
            </div>
          </div>
          
          {(validSearchTerm || validFilterType !== 'all') && (
            <div className="active-filters">
              <span className="filter-info">
                Showing {filteredValidCertificates.length} of {validCertificates.length} valid certificates
                {validSearchTerm && <span className="filter-tag">Search: "{validSearchTerm}"</span>}
                {validFilterType !== 'all' && (
                  <span className="filter-tag">
                    Type: {
                      validFilterType === 'with-expiry' ? 'With Expiry Certificates' :
                      validFilterType === 'competency-certificates' ? 'Competency Certificates' :
                      validFilterType === 'competency-licenses' ? 'Competency Licenses' :
                      validFilterType
                    }
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Expiring Certificates Search and Filter */}
      {showExpiringTable && (
        <div className="combined-search-filter-section">
          <div className="search-filter-controls">
            <div className="search-group">
              <div className="search-container">
                <input
                  type="text"
                  placeholder="Search vessels or certificates..."
                  value={expiringSearchTerm}
                  onChange={(e) => setExpiringSearchTerm(e.target.value)}
                  className="search-input"
                />
                {expiringSearchTerm && (
                  <button
                    className="clear-search-btn"
                    onClick={() => setExpiringSearchTerm('')}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            
            <div className="filter-group">
              <label htmlFor="expiringFilterType" className="filter-label">
                <i className="fas fa-filter"></i>
                Filter by Type
              </label>
              <select
                id="expiringFilterType"
                value={expiringFilterType}
                onChange={(e) => setExpiringFilterType(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Types</option>
                <option value="with-expiry">With Expiry Certificates</option>
                <option value="competency-certificates">Competency Certificates</option>
                <option value="competency-licenses">Competency Licenses</option>
              </select>
            </div>
          </div>
          
          {(expiringSearchTerm || expiringFilterType !== 'all') && (
            <div className="active-filters">
              <span className="filter-info">
                Showing {filteredExpiringCertificates.length} of {expiringCertificates.length} expiring certificates
                {expiringSearchTerm && <span className="filter-tag">Search: "{expiringSearchTerm}"</span>}
                {expiringFilterType !== 'all' && (
                  <span className="filter-tag">
                    Type: {
                      expiringFilterType === 'with-expiry' ? 'With Expiry Certificates' :
                      expiringFilterType === 'competency-certificates' ? 'Competency Certificates' :
                      expiringFilterType === 'competency-licenses' ? 'Competency Licenses' :
                      expiringFilterType
                    }
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Vessel Details Table */}
      {showMainTable && (
        <div className="vessel-details-section" ref={mainTableRef}>
          <h3>Vessel Details</h3>
          <div className="vessel-table-container">
            <table className="vessel-table">
              <thead>
                <tr>
                  <th>STN</th>
                  <th>TYPE</th>
                  <th>NAME OF VESSEL</th>
                  <th>NAME OF MASTER</th>
                  <th>CONTACT NR</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                <tr className="vessel-row">
                  <td className="stn-col">
                    <span className="stn-value">{selectedVessel.station || 'N/A'}</span>
                  </td>
                  <td className="type-col">
                    <span className="type-value">{selectedVessel.vesselType || 'N/A'}</span>
                  </td>
                  <td className="name-col">
                    <span className="name-value">{selectedVessel.vesselName || 'N/A'}</span>
                  </td>
                  <td className="master-col">
                    <span className="master-value">{selectedVessel.master || 'N/A'}</span>
                  </td>
                  <td className="contact-col">
                    <span className="contact-value">{selectedVessel.contactNumber || 'N/A'}</span>
                  </td>
                  <td className="status-col">
                    {getStatusBadge(selectedVessel.submissionStatus)}
                  </td>
                  <td className="actions-col">
                    <div className="table-actions">
                      <button
                        className="table-view-cert-btn"
                        onClick={handleViewDetails}
                        title="View Vessel Details"
                      >
                        <i className="fas fa-eye"></i>
                        View
                      </button>
                      <button
                        className="table-update-btn"
                        onClick={handleEditVessel}
                        title="Edit Vessel"
                      >
                        <i className="fas fa-edit"></i>
                        Update
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Expired Certificates Table */}
      {showExpiredTable && (
        <div className="vessel-details-section" ref={expiredTableRef}>
          <h3>Expired Certificates</h3>
          <div className="vessel-table-container">
            {filteredExpiredCertificates.length > 0 ? (
              <table className="vessel-table">
                <thead>
                  <tr>
                    <th>CERTIFICATE NAME</th>
                    <th>TYPE</th>
                    <th>EXPIRY DATE</th>
                    <th>DAYS EXPIRED</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpiredCertificates.map((cert, index) => (
                    <tr key={index} className="vessel-row">
                      <td className="name-col">
                        <span className="name-value">{cert.name}</span>
                      </td>
                      <td className="type-col">
                        <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>{cert.type}</span>
                      </td>
                      <td className="date-col">
                        <span className="date-value">{cert.expiryDate}</span>
                      </td>
                      <td className="days-col">
                        <span className="days-expired">{cert.daysExpired} days</span>
                      </td>
                      <td className="status-col">
                        <span className="status-badge expired">EXPIRED</span>
                      </td>
                      <td className="actions-col">
                        <div className="table-actions">
                          <button
                            className={`table-view-cert-btn ${cert.fileUrl ? 'has-file' : 'no-file'}`}
                            onClick={() => handleViewCertificate(cert)}
                            disabled={!cert.fileUrl}
                            title={cert.fileUrl ? 'View attached file' : 'No file attached'}
                          >
                            <i className="fas fa-eye"></i>
                            View
                          </button>
                          <button
                            className="table-update-btn"
                            onClick={() => handleUpdateCertificate(cert)}
                            title="Update certificate in vessel form"
                          >
                            <i className="fas fa-edit"></i>
                            Update
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="no-vessels">
                <div className="no-vessel-message">
                  <i className="fas fa-check-circle"></i>
                  <p>
                    {expiredCertificates.length === 0 
                      ? "No expired certificates found. All certificates are up to date!"
                      : "No expired certificates found matching your search criteria."
                    }
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Valid Certificates Table */}
      {showValidTable && (
        <div className="vessel-details-section" ref={validTableRef}>
          <h3>Valid Certificates</h3>
          
          {/* Archived Certificate Notification */}
          {showArchivedNotification && lastArchivedCert && (
            <div className="archived-notification">
              <div className="archived-notification-content">
                <i className="fas fa-archive"></i>
                <div className="archived-notification-text">
                  <strong>Certificate Archived</strong>
                  <p>
                    "{lastArchivedCert.name}" has been archived and removed from your valid certificates.
                    It can be recovered by an administrator anytime.
                  </p>
                </div>
                <button 
                  className="close-notification-btn"
                  onClick={() => setShowArchivedNotification(false)}
                  title="Close notification"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            </div>
          )}
          
          <div className="vessel-table-container">
            {filteredValidCertificates.length > 0 ? (
              <table className="vessel-table">
                <thead>
                  <tr>
                    <th>CERTIFICATE NAME</th>
                    <th>TYPE</th>
                    <th>EXPIRY DATE</th>
                    <th>DAYS REMAINING</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredValidCertificates.map((cert, index) => (
                    <tr key={index} className="vessel-row">
                      <td className="name-col">
                        <span className="name-value">{cert.name}</span>
                      </td>
                      <td className="type-col">
                        <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>{cert.type}</span>
                      </td>
                      <td className="date-col">
                        <span className="date-value">{cert.expiryDate}</span>
                      </td>
                      <td className="days-col">
                        <span className="days-valid">{cert.daysUntilExpiry} days</span>
                      </td>
                      <td className="status-col">
                        <span className="status-badge valid">VALID</span>
                      </td>
                      <td className="actions-col">
                        <div className="table-actions">
                          <button
                            className={`table-view-cert-btn ${cert.fileUrl ? 'has-file' : 'no-file'}`}
                            onClick={() => handleViewCertificate(cert)}
                            disabled={!cert.fileUrl}
                            title={cert.fileUrl ? 'View attached file' : 'No file attached'}
                          >
                            <i className="fas fa-eye"></i>
                            View
                          </button>
                          <button
                            className="table-update-btn"
                            onClick={() => handleUpdateCertificate(cert)}
                            title="Update certificate in vessel form"
                          >
                            <i className="fas fa-edit"></i>
                            Update
                          </button>
                          <button
                            className="table-delete-btn"
                            onClick={() => handleDeleteCertificate(cert)}
                            title="Archive this certificate"
                          >
                            <i className="fas fa-archive"></i>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="no-vessels">
                <div className="no-vessel-message">
                  <i className="fas fa-exclamation-triangle"></i>
                  <p>
                    {validCertificates.length === 0 
                      ? "No valid certificates found. All certificates are either expired or expiring soon!"
                      : "No valid certificates found matching your search criteria."
                    }
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expiring Certificates Table */}
      {showExpiringTable && (
        <div className="vessel-details-section" ref={expiringTableRef}>
          <h3>Certificates Expiring Soon</h3>
          <div className="vessel-table-container">
            {filteredExpiringCertificates.length > 0 ? (
              <table className="vessel-table">
                <thead>
                  <tr>
                    <th>CERTIFICATE NAME</th>
                    <th>TYPE</th>
                    <th>EXPIRY DATE</th>
                    <th>DAYS REMAINING</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpiringCertificates.map((cert, index) => (
                    <tr key={index} className="vessel-row">
                      <td className="name-col">
                        <span className="name-value">{cert.name}</span>
                      </td>
                      <td className="type-col">
                        <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>{cert.type}</span>
                      </td>
                      <td className="date-col">
                        <span className="date-value">{cert.expiryDate}</span>
                      </td>
                      <td className="days-col">
                        <span className="days-expiring">{cert.daysUntilExpiry} days</span>
                      </td>
                      <td className="status-col">
                        <span className="status-badge expiring">EXPIRING SOON</span>
                      </td>
                      <td className="actions-col">
                        <div className="table-actions">
                          <button
                            className={`table-view-cert-btn ${cert.fileUrl ? 'has-file' : 'no-file'}`}
                            onClick={() => handleViewCertificate(cert)}
                            disabled={!cert.fileUrl}
                            title={cert.fileUrl ? 'View attached file' : 'No file attached'}
                          >
                            <i className="fas fa-eye"></i>
                            View
                          </button>
                          <button
                            className="table-update-btn"
                            onClick={() => handleUpdateCertificate(cert)}
                            title="Update certificate in vessel form"
                          >
                            <i className="fas fa-edit"></i>
                            Update
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="no-vessels">
                <div className="no-vessel-message">
                  <i className="fas fa-check-circle"></i>
                  <p>
                    {expiringCertificates.length === 0 
                      ? "No certificates expiring soon. All certificates are valid for more than 30 days!"
                      : "No certificates expiring soon found matching your search criteria."
                    }
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Officers and Crew Table */}
      {showOfficersCrewTable && (
        <div className="vessel-details-section" ref={officersCrewTableRef}>
          <h3>Officers and Crew</h3>
          
          {/* Search and Filter Controls */}
          <div className="combined-search-filter-section">
            <div className="search-filter-controls">
              <div className="search-group">
                <div className="search-input-container">
                  <i className="fas fa-search search-icon"></i>
                  <input
                    type="text"
                    placeholder="Search by name, position, or license type..."
                    value={officersCrewSearchTerm}
                    onChange={(e) => setOfficersCrewSearchTerm(e.target.value)}
                    className="search-input"
                  />
                </div>
              </div>
              
              <div className="filter-group">
                <div className="filter-label">
                  <i className="fas fa-filter"></i>
                  <span>FILTER BY STATUS</span>
                </div>
                <div className="filter-buttons">
                  <button
                    className={`filter-btn ${officersCrewFilterType === 'all' ? 'active' : ''}`}
                    onClick={() => setOfficersCrewFilterType('all')}
                  >
                    ALL ({getOfficersCrewCount()})
                  </button>
                  <button
                    className={`filter-btn ${officersCrewFilterType === 'valid' ? 'active' : ''}`}
                    onClick={() => setOfficersCrewFilterType('valid')}
                  >
                    VALID ({getValidOfficersCrewCount()})
                  </button>
                  <button
                    className={`filter-btn ${officersCrewFilterType === 'expired' ? 'active' : ''}`}
                    onClick={() => setOfficersCrewFilterType('expired')}
                  >
                    EXPIRED ({getExpiredOfficersCrewCount()})
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="vessel-table-container">
            {filteredOfficersCrew.length > 0 ? (
              <table className="vessel-table">
                <thead>
                  <tr>
                    <th>NAME</th>
                    <th>POSITION</th>
                    <th>LICENSE TYPE</th>
                    <th>EXPIRY DATE</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOfficersCrew.map((officer, index) => {
                    const expiryDateField = getOfficerExpiryDate(officer);
                    const expiryDate = parseExpiryDate(expiryDateField);
                    const now = new Date();
                    const isExpired = expiryDate ? expiryDate < now : false;
                    const isExpiringSoon = expiryDate && !isExpired && expiryDate >= now
                      ? Math.floor((expiryDate - now) / (1000 * 60 * 60 * 24)) <= 30
                      : false;
                    const daysExpired = expiryDate && isExpired 
                      ? Math.floor((now - expiryDate) / (1000 * 60 * 60 * 24))
                      : 0;
                    const daysUntilExpiry = expiryDate && !isExpired
                      ? Math.floor((expiryDate - now) / (1000 * 60 * 60 * 24))
                      : 0;
                    const officerFileUrl = getOfficerFileUrl(officer);
                    const hasFileAttachment = !!officerFileUrl;

                    return (
                      <tr key={index} className="vessel-row">
                        <td className="name-col">
                          <span className="name-value">{officer.name || 'N/A'}</span>
                        </td>
                        <td className="type-col">
                          <span className="type-value">{officer.position || 'N/A'}</span>
                        </td>
                        <td className="type-col">
                          <span className="type-value">{officer.licenseType || 'N/A'}</span>
                        </td>
                        <td className="date-col">
                          <span className="date-value">{expiryDateField || 'N/A'}</span>
                        </td>
                        <td className="status-col">
                          {expiryDate && !isNaN(expiryDate.getTime()) ? (
                            isExpired ? (
                              <span className="status-badge expired">
                                EXPIRED ({daysExpired} days)
                              </span>
                            ) : isExpiringSoon ? (
                              <span className="status-badge expiring">
                                EXPIRING SOON ({daysUntilExpiry} days)
                              </span>
                            ) : (
                              <span className="status-badge valid">
                                VALID ({daysUntilExpiry} days)
                              </span>
                            )
                          ) : (
                            <span className="status-badge unknown">NO EXPIRY</span>
                          )}
                        </td>
                        <td className="actions-col">
                          <div className="table-actions">
                            <button
                              className={`table-view-cert-btn ${hasFileAttachment ? 'has-file' : 'no-file'}`}
                              onClick={() => handleViewOfficer(officer)}
                              disabled={!hasFileAttachment}
                              title={hasFileAttachment ? 'View attached file' : 'No file attached'}
                            >
                              <i className="fas fa-eye"></i>
                              View
                            </button>
                            <button
                              className="table-update-btn"
                              onClick={() => handleUpdateOfficer(index)}
                              title="Update officer/crew member"
                            >
                              <i className="fas fa-edit"></i>
                              Update
                            </button>
                            <button
                              className="table-delete-btn"
                              onClick={() => handleDeleteOfficer(index)}
                              title="Delete officer/crew member"
                            >
                              <i className="fas fa-trash"></i>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="no-vessels">
                <div className="no-vessel-message">
                  <i className="fas fa-users"></i>
                  <p>
                    {!selectedVessel?.officersCrew || selectedVessel.officersCrew.length === 0
                      ? "No officers and crew members registered. Please add crew members to your vessel."
                      : "No officers and crew members found matching your search criteria."
                    }
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Additional Information */}
      {selectedVessel.submissionStatus === 'approved' && (
        <div className="vessel-info-notice">
          <div className="info-card">
            <i className="fas fa-info-circle"></i>
            <div className="info-content">
              <h4>Vessel Approved</h4>
              <p>Your vessel has been approved and is now active in the system. You can view detailed information and manage your vessel from this page.</p>
            </div>
          </div>
        </div>
      )}

      {selectedVessel.submissionStatus === 'pending' && (
        <div className="vessel-info-notice">
          <div className="info-card pending">
            <i className="fas fa-clock"></i>
            <div className="info-content">
              <h4>Under Review</h4>
              <p>Your vessel registration is currently under review by our administrators. You will be notified once the review is complete.</p>
            </div>
          </div>
        </div>
      )}

      {selectedVessel.submissionStatus === 'declined' && (
        <div className="vessel-info-notice">
          <div className="info-card declined">
            <i className="fas fa-exclamation-triangle"></i>
            <div className="info-content">
              <h4>Registration Declined</h4>
              <p>Your vessel registration was declined. Please review the feedback and submit a new registration with the required corrections.</p>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );

  return <ClientLayout>{content}</ClientLayout>;
}

export default ClientVesselInfo;
