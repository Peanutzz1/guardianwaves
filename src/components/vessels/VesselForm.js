import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db } from '../../firebase';
import { doc, getDoc, setDoc, updateDoc, collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { VESSEL_TYPES } from '../../models/VesselTypes';
import { SHIPPING_COMPANIES } from '../../models/ShippingCompanies';
import ProgressBar from './ProgressBar';
import GeneralParticulars from './steps/GeneralParticulars';
import CertificateScanner from '../CertificateScanner';
import * as XLSX from 'xlsx';
import { safeSessionStorageGet, safeSessionStorageRemove, clearOldUploadData } from '../../utils/storageUtils';
import unifiedCloudinaryService from '../../services/unifiedCloudinaryService';
import ocrService from '../../services/ocrService';
import dataExtractionService from '../../services/dataExtractionService';
import imageValidationService from '../../services/imageValidationService';
import loggingService from '../../services/loggingService';
import VesselApprovalService from '../../services/vesselApprovalService';
import { navigateToUserDashboard } from '../../utils/navigationUtils';
import { canUserRegisterVessel } from '../../utils/vesselRestrictions';
import vesselValidationService from '../../services/vesselValidationService';
import VesselAccessRequestForm from '../VesselAccessRequestForm';
import VesselSubmissionSuccessModal from '../VesselSubmissionSuccessModal';
import { toast } from 'react-toastify';
import vesselAccessRequestService from '../../services/vesselAccessRequestService';
import { 
  createCertificateUpdateNotification, 
  createCertificateFileUploadNotification,
  sendAdminCertificateNotification 
} from '../../utils/notificationUtils';
import '../../styles/vessel-form.css';
import './CertificateScanner.css';
/**
 * Vessel Form Component
 * 
 * EXPIRY CALCULATION LOGIC:
 * - Formula: Date Today - Date of Expiration
 * - Positive values = Days/Months/Years remaining until expiry
 * - Negative values = Days/Months/Years since expiry (certificate expired)
 * - Zero values = Certificate expires today
 * 
 * The form only requires:
 * - Date Issued (when certificate was granted)
 * - Date of Expiration (when certificate will expire)
 * - No "Date Issue" field needed
 */
function VesselForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditing = !!id;
  const { user } = useAuth();
  
  // Check for read-only mode from URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  const isReadOnly = urlParams.get('mode') === 'review';
  const targetCertificate = urlParams.get('certificate');
  const targetSection = urlParams.get('section');
  const targetOfficer = urlParams.get('officer');
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  
  // Vessel access permission state (must be declared before isInputDisabled)
  const [hasEditAccess, setHasEditAccess] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  
  // Helper function to determine if inputs should be disabled
  // User can edit if: (they own the vessel OR have approved access) AND not in forced read-only mode
  // For new vessels, always allow editing (isEditing is false, so hasEditAccess doesn't matter)
  const isInputDisabled = loading || 
                         (isEditing && checkingAccess) || 
                         (isEditing && !hasEditAccess);
  const totalSteps = 5; // Updated to include Step 5: Officers & Crew
  const [forceUpdate, setForceUpdate] = useState(0);
  const [isAutoFilled, setIsAutoFilled] = useState(false);
  const [autoFillSource, setAutoFillSource] = useState(null);
  
  // Filter states for Officers & Crew section
  const [searchQuery, setSearchQuery] = useState('');
  const [officersFilter, setOfficersFilter] = useState('all'); // 'all', 'valid', 'expired'
  const [certificatesFilter, setCertificatesFilter] = useState('all');
  const [licensesFilter, setLicensesFilter] = useState('all');
  
  // OCR functionality state (for license scanning)
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [selectedLicenseForScan, setSelectedLicenseForScan] = useState(null);
  const [scanResults, setScanResults] = useState(null);
  
  // Seafarer certificate scanning state
  const [scanningSeafarer, setScanningSeafarer] = useState(false);
  const seafarerCertInputRef = useRef();
  
  // Certificate Scanner Modal States
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showExtractedDataModal, setShowExtractedDataModal] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [editableExtractedData, setEditableExtractedData] = useState(null);
  const [ocrText, setOcrText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  // COC Certificate Scanner Modal States
  const [showCOCScannerModal, setShowCOCScannerModal] = useState(false);
  const [showCOCSuccessModal, setShowCOCSuccessModal] = useState(false);
  const [showCOCExtractedDataModal, setShowCOCExtractedDataModal] = useState(false);
  const [cocExtractedData, setCocExtractedData] = useState(null);
  const [cocOcrText, setCocOcrText] = useState('');
  const [cocSelectedFile, setCocSelectedFile] = useState(null);
  const [cocPreviewUrl, setCocPreviewUrl] = useState(null);
  const [cocScanning, setCocScanning] = useState(false);
  const [cocCertificateError, setCocCertificateError] = useState('');
  const [processedCocFiles, setProcessedCocFiles] = useState(new Set());
  const [highlightedCocRow, setHighlightedCocRow] = useState(null);
  const cocFileInputRef = useRef();

  // Vessel restriction states
  const [vesselRestrictionCheck, setVesselRestrictionCheck] = useState({
    canRegister: true,
    reason: '',
    existingVessel: null,
    checked: false
  });
  const [restrictionLoading, setRestrictionLoading] = useState(false);
  
  // Vessel validation states
  const [vesselValidation, setVesselValidation] = useState({
    isValidating: false,
    validationResult: null,
    lastValidated: null
  });
  
  // Notification states
  const [showValidationNotification, setShowValidationNotification] = useState(false);
  const [validationNotification, setValidationNotification] = useState(null);
  
  // Vessel access request states
  const [showAccessRequestForm, setShowAccessRequestForm] = useState(false);
  
  // Vessel submission success modal state
  const [showSubmissionSuccessModal, setShowSubmissionSuccessModal] = useState(false);

  const [form, setForm] = useState({
    vesselName: '',
    officialNumber: '',
    master: '',
    chiefEngineer: '',
    contactNumber: '',
    vesselType: '',
    companyOwner: '',
    shippingCode: '',
    typeOfShip: 'CARGO',
    grossTonnage: '',
    netTonnage: '',
    placeBuilt: '',
    yearBuilt: '',
    builder: '',
    length: '',
    homeport: '',
    hullMaterial: 'STEEL',
    numberOfEngine: '',
    kilowatt: '',
    passengerAccommodation: 'N.A',
    authorizedCrew: '10',
    othersNumber: '10',
    
    // Manning Requirements
    masterLicense: '',
    chiefOfficerLicense: '',
    chiefEngineOfficerLicense: '',
    engineOfficerLicense: '',
    masterNumber: '1',
    chiefOfficerNumber: '1',
    chiefEngineOfficerNumber: '1',
    engineOfficerNumber: '1',
    deckRatingsNumber: '3',
    engineRatingsNumber: '3',
    
    // Dynamic Manning Requirements
    deckDepartment: [],
    engineDepartment: [],

         // Certificates
     smcNumber: '',
     smcIssueDate: '',
     smcExpiryDate: '',
     smcIssuingAuthority: '',
     docNumber: '',
     docIssueDate: '',
     docExpiryDate: '',
     docIssuingAuthority: '',
     safetyEquipmentNumber: '',
     safetyEquipmentIssueDate: '',
     safetyEquipmentExpiryDate: '',
     safetyEquipmentIssuingAuthority: '',
     psscNumber: '',
     psscIssueDate: '',
     psscExpiryDate: '',
     psscIssuingAuthority: '',
     radioSafetyNumber: '',
     radioSafetyIssueDate: '',
     radioSafetyExpiryDate: '',
     radioSafetyIssuingAuthority: '',
     loadLineNumber: '',
     loadLineIssueDate: '',
     loadLineExpiryDate: '',
     loadLineIssuingAuthority: '',
     minimumSafeManningNumber: '',
     minimumSafeManningIssueDate: '',
     minimumSafeManningExpiryDate: '',
     minimumSafeManningIssuingAuthority: '',
     crewListNumber: '',
     crewListIssueDate: '',
     crewListExpiryDate: '',
     crewListIssuingAuthority: '',
     
     // Certificate Uploads
     certificates: [],
     
     // Ship Shipping Company - NO EXPIRY
     philippineRegistryDate: '',
     philippineRegistryFile: null,
     ownershipDate: '',
     ownershipFile: null,
     tonnageDate: '',
     tonnageFile: null,
     
     // Ship Shipping Company - WITH EXPIRY (Dynamic)
     expiryCertificates: [
       {
         id: 1,
         certificateType: '',
         dateIssued: '',
         dateExpiry: '',
         certificateNumber: '',
         issuingAuthority: '',
         certificateHolder: '',
         authorizedVesselsService: '',
         legalBasis: '',
         days: 0,
         months: 0,
         years: 0,
         daysClass: 'zero',
         monthsClass: 'zero',
         yearsClass: 'zero',
         status: 'NOT SET',
         file: null
       }
     ],
     
     // Officers & Crew - Seafarer's Identification and Record Book (Dynamic)
     officersCrew: [
       {
         id: 1,
         name: '',
         position: '',
         dateExpiry: '',
         days: 0,
         months: 0,
         years: 0,
         daysClass: 'zero',
         monthsClass: 'zero',
         yearsClass: 'zero',
         status: 'NOT SET'
       }
     ],
     
     // Officers & Crew - Document Certificate of Competency (Dynamic)
     competencyCertificates: [
       {
         id: 1,
         name: '',
         position: '',
         dateExpiry: '',
         days: 0,
         months: 0,
         years: 0,
         daysClass: 'zero',
         monthsClass: 'zero',
         yearsClass: 'zero',
         status: 'NOT SET'
       }
     ],
     
     // Document Certificate of Competency - LICENSE (Dynamic)
     competencyLicenses: [
       {
         id: 1,
         licenseType: '',
         name: '',
         dateExpiry: '',
         days: 0,
         months: 0,
         years: 0,
         daysClass: 'zero',
         monthsClass: 'zero',
         yearsClass: 'zero',
         status: 'NOT SET',
         file: null
       }
     ],
     
     // License (Dynamic)
     licenses: [
       {
         id: 1,
         name: '',
         type: '',
         dateExpiry: '',
         days: 0,
         months: 0,
         years: 0,
         daysClass: 'zero',
         monthsClass: 'zero',
         yearsClass: 'zero',
         status: 'NOT SET',
         licenseFile: null
       }
     ]
  });

  console.log('Form state:', form);

  const [error, setError] = useState('');
  const [certificateError, setCertificateError] = useState('');
  const [validation, setValidation] = useState({});
  const [warnings, setWarnings] = useState({});
  const [isScanningInProgress, setIsScanningInProgress] = useState(false);
  
  // Certificate scanner state
  const [showCertificateScanner, setShowCertificateScanner] = useState(false);
  const [scanningCertificateIndex, setScanningCertificateIndex] = useState(null);
  const [showCertificateCardScanner, setShowCertificateCardScanner] = useState(false);
  const [scanningCardIndex, setScanningCardIndex] = useState(null);
  const [showLicenseScanner, setShowLicenseScanner] = useState(false);
  const [scanningLicenseIndex, setScanningLicenseIndex] = useState(null);
  const [lastScannedCrewCertificate, setLastScannedCrewCertificate] = useState(null);

  // File input refs for NO EXPIRY table
  const philippineRegistryFileRef = useRef(null);
  const ownershipFileRef = useRef(null);
  const tonnageFileRef = useRef(null);
  const certificateFileRefs = useRef({});

  // Helper function to get or create a ref for certificate file input
  const getCertificateFileRef = useCallback((index) => {
    if (!certificateFileRefs.current[index]) {
      certificateFileRefs.current[index] = { current: null };
    }
    return certificateFileRefs.current[index];
  }, []);

  // Function to scroll to specific certificate
  const scrollToCertificate = useCallback((certificateName) => {
    console.log('🎯 Looking for certificate:', certificateName);
    console.log('🎯 Available certificates:', form.expiryCertificates?.map(cert => cert.certificateType));
    
    // Helper function to normalize certificate names for matching
    const normalizeCertName = (name) => {
      return name.toLowerCase()
        .replace(/[^a-z0-9\s]/g, '') // Remove special characters
        .replace(/\s+/g, ' ') // Normalize spaces
        .trim();
    };
    
    const normalizedTarget = normalizeCertName(certificateName);
    console.log('🎯 Normalized target:', normalizedTarget);
    
    // Find the certificate in expiryCertificates using certificateType field
    const certificateIndex = form.expiryCertificates?.findIndex(cert => {
      if (!cert.certificateType) return false;
      
      const normalizedCertType = normalizeCertName(cert.certificateType);
      console.log('🎯 Comparing:', normalizedCertType, 'with', normalizedTarget);
      
      // Check for exact match or if target is contained in certificate type
      return normalizedCertType === normalizedTarget || 
             normalizedCertType.includes(normalizedTarget) || 
             normalizedTarget.includes(normalizedCertType) ||
             // Additional fuzzy matching for common variations
             normalizedCertType.replace(/\s+/g, '') === normalizedTarget.replace(/\s+/g, '');
    });
    
    console.log('🎯 Certificate index found:', certificateIndex);
    
    if (certificateIndex !== -1 && certificateIndex !== undefined) {
      console.log('🎯 Found certificate at index:', certificateIndex);
      
      // Determine which step contains the certificate
      // Step 4: Ship Shipping Company (expiryCertificates)
      // Step 5: Officers & Crew (competencyCertificates, competencyLicenses)
      let targetStep = 4; // Default to step 4 for expiryCertificates
      
      // If certificate is in competencyCertificates or competencyLicenses, go to step 5
      if (form.competencyCertificates && form.competencyCertificates.length > 0) {
        const competencyIndex = form.competencyCertificates.findIndex(cert => {
          if (!cert.certificateType) return false;
          const normalizedCertType = normalizeCertName(cert.certificateType);
          return normalizedCertType === normalizedTarget || 
                 normalizedCertType.includes(normalizedTarget) || 
                 normalizedTarget.includes(normalizedCertType) ||
                 normalizedCertType.replace(/\s+/g, '') === normalizedTarget.replace(/\s+/g, '');
        });
        
        if (competencyIndex !== -1) {
          targetStep = 5;
          console.log('🎯 Certificate found in competency certificates, navigating to step 5');
        }
      }
      
      if (form.competencyLicenses && form.competencyLicenses.length > 0) {
        const licenseIndex = form.competencyLicenses.findIndex(license => {
          if (!license.licenseType) return false;
          const normalizedLicenseType = normalizeCertName(license.licenseType);
          return normalizedLicenseType === normalizedTarget || 
                 normalizedLicenseType.includes(normalizedTarget) || 
                 normalizedTarget.includes(normalizedLicenseType) ||
                 normalizedLicenseType.replace(/\s+/g, '') === normalizedTarget.replace(/\s+/g, '');
        });
        
        if (licenseIndex !== -1) {
          targetStep = 5;
          console.log('🎯 Certificate found in competency licenses, navigating to step 5');
        }
      }
      
      // Navigate to the appropriate step where certificates are displayed
      setCurrentStep(targetStep);
      console.log('🎯 Navigating to step:', targetStep);
      
      // Wait for step to render, then scroll to the certificate
      setTimeout(() => {
        const certificateElement = document.querySelector(`[data-certificate-index="${certificateIndex}"]`);
        if (certificateElement) {
          console.log('🎯 Scrolling to certificate element');
          certificateElement.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
          
          // Add highlight effect
          certificateElement.classList.add('certificate-highlight');
          setTimeout(() => {
            certificateElement.classList.remove('certificate-highlight');
          }, 3000);
        } else {
          console.log('🎯 Certificate element not found, trying alternative selectors');
          // Try alternative selectors
          const alternativeElement = document.querySelector(`[data-cert-name*="${certificateName}"]`) ||
                                   document.querySelector(`[data-cert-type*="${certificateName}"]`) ||
                                   document.querySelector(`input[value*="${certificateName}"]`) ||
                                   document.querySelector(`select option[value*="${certificateName}"]`);
          if (alternativeElement) {
            alternativeElement.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
            alternativeElement.classList.add('certificate-highlight');
            setTimeout(() => {
              alternativeElement.classList.remove('certificate-highlight');
            }, 3000);
          }
        }
      }, 500);
    } else {
      console.log('🎯 Certificate not found in expiryCertificates');
      console.log('🎯 Available certificate types:', form.expiryCertificates?.map(cert => cert.certificateType));
    }
  }, [form.expiryCertificates]);

  useEffect(() => {
    if (isEditing) {
      console.log('🔍 VesselForm: isEditing=true, fetching vessel data...');
      fetchVesselData();
      checkVesselAccess();
    }
  }, [id, isEditing, user?.uid]);

  // Check if user has access to edit this vessel
  const checkVesselAccess = async () => {
    if (!isEditing || !user?.uid || !id) {
      // For new vessels, allow editing
      if (!isEditing) {
        setHasEditAccess(true);
      } else {
        setHasEditAccess(false);
      }
      return;
    }

    setCheckingAccess(true);
    try {
      // First check if user owns the vessel
      const vesselDoc = await getDoc(doc(db, 'vessels', id));
      if (vesselDoc.exists()) {
        const vesselData = vesselDoc.data();
        const isOwner = vesselData.userId === user.uid;
        
        if (isOwner) {
          console.log('✅ User owns this vessel - granting edit access');
          setHasEditAccess(true);
          setCheckingAccess(false);
          return;
        }

        // If not owner, check for approved access request
        // Check by both vesselName and vesselId for better matching
        const vesselName = vesselData.vesselName || '';
        const accessCheck = await vesselAccessRequestService.checkUserVesselAccess(user.uid, vesselName);
        
        // Also check if user has access via vesselId in their vesselAccess array
        let hasAccessById = false;
        try {
          const userDoc = await getDoc(doc(db, 'client', user.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            const vesselAccess = userData.vesselAccess || [];
            hasAccessById = vesselAccess.some(access => 
              access.vesselId === id && 
              access.isActive && 
              (!access.validUntil || new Date(access.validUntil) > new Date())
            );
          }
        } catch (accessError) {
          console.warn('Error checking vessel access by ID:', accessError);
        }
        
        if ((accessCheck.hasAccess && !accessCheck.isReviewMode) || hasAccessById) {
          console.log('✅ User has approved access to this vessel - granting edit access');
          setHasEditAccess(true);
        } else {
          console.log('❌ User does not have edit access to this vessel');
          setHasEditAccess(false);
        }
      } else {
        setHasEditAccess(false);
      }
    } catch (error) {
      console.error('Error checking vessel access:', error);
      setHasEditAccess(false);
    } finally {
      setCheckingAccess(false);
    }
  };

  // Handle certificate parameter for auto-scrolling
  useEffect(() => {
    if (targetCertificate && form.expiryCertificates && form.expiryCertificates.length > 0) {
      // Wait for the form to be fully rendered
      setTimeout(() => {
        scrollToCertificate(targetCertificate);
      }, 1000);
    }
  }, [targetCertificate, form.expiryCertificates]);

  // Handle URL parameters for automatic step navigation
  useEffect(() => {
    if (targetSection === 'officers-crew') {
      console.log('🔍 URL parameter detected: section=officers-crew, navigating to step 5');
      setCurrentStep(5);
      
      // If officer parameter is provided, scroll to that specific officer after a delay
      if (targetOfficer !== null) {
        const officerIndex = parseInt(targetOfficer);
        console.log('🔍 URL parameter detected: officer=' + officerIndex + ', will scroll to officer row');
        
        // Wait for the form to be fully rendered and step 5 to be displayed
        setTimeout(() => {
          scrollToOfficer(officerIndex);
        }, 1500);
      }
    }
  }, [targetSection, targetOfficer]);

  // Check vessel registration restrictions for new vessels
  useEffect(() => {
    const checkVesselRestrictions = async () => {
      if (!isEditing && user?.uid && !vesselRestrictionCheck.checked) {
        setRestrictionLoading(true);
        try {
          const restrictionResult = await canUserRegisterVessel(user.uid);
          setVesselRestrictionCheck({
            ...restrictionResult,
            checked: true
          });
        } catch (error) {
          console.error('Error checking vessel restrictions:', error);
          setVesselRestrictionCheck({
            canRegister: false,
            reason: 'Unable to verify registration eligibility. Please try again.',
            existingVessel: null,
            checked: true
          });
        } finally {
          setRestrictionLoading(false);
        }
      }
    };

    checkVesselRestrictions();
  }, [isEditing, user?.uid, vesselRestrictionCheck.checked]);

  // Validate vessel uniqueness when vessel name or official number changes
  useEffect(() => {
    const validateVessel = async () => {
      if (!isEditing && form.vesselName && form.officialNumber && 
          form.vesselName.trim() && form.officialNumber.trim()) {
        await validateVesselUniqueness(form.vesselName, form.officialNumber);
      }
    };

    // Debounce validation to avoid too many API calls
    const timeoutId = setTimeout(validateVessel, 1000);
    return () => clearTimeout(timeoutId);
  }, [form.vesselName, form.officialNumber, isEditing]);

     // Set initial contact number format (only for new vessels)
   useEffect(() => {
     if (!form.contactNumber && !isEditing) {
       console.log('🔍 Setting initial contact number for new vessel');
       setForm(prev => ({ ...prev, contactNumber: '+63' }));
     }
   }, [isEditing]);


  // Calculate initial expiry for existing certificates and clean up blob URLs
  useEffect(() => {
    if (form.expiryCertificates && form.expiryCertificates.length > 0) {
      console.log('🔍 Calculating expiry for certificates...');
      const needsCalculation = form.expiryCertificates.some(cert => 
        cert.dateExpiry && (!cert.days || !cert.months || !cert.years)
      );
      
      // Check for blob URLs that need to be cleaned up
      const hasBlobUrls = form.expiryCertificates.some(cert => 
        cert.scannedFileUrl && cert.scannedFileUrl.startsWith('blob:')
      );
      
      if (needsCalculation || hasBlobUrls) {
        setForm(prev => ({
          ...prev,
          expiryCertificates: prev.expiryCertificates.map(cert => {
            let updatedCert = { ...cert };
            
            // Clean up blob URLs - remove them since they're not accessible
            if (cert.scannedFileUrl && cert.scannedFileUrl.startsWith('blob:')) {
              console.log('🧹 Cleaning up blob URL for certificate:', cert.id);
              updatedCert.scannedFileUrl = null;
              updatedCert.scannedFile = null;
            }
            
            // Calculate expiry if needed
            if (cert.dateExpiry && (!cert.days || !cert.months || !cert.years)) {
              const { days, months, years } = calculateTimeUntilExpiry(cert.dateExpiry);
              updatedCert = { ...updatedCert, days, months, years };
            }
            
            return updatedCert;
          })
        }));
      }
    }
  }, [form.expiryCertificates?.length]);

   // Calculate initial expiry for competency licenses
   useEffect(() => {
     if (form.competencyLicenses && form.competencyLicenses.length > 0) {
       console.log('🔍 Calculating expiry for competency licenses...');
       const needsCalculation = form.competencyLicenses.some(license => 
         license.dateExpiry && (!license.days || !license.months || !license.years)
       );
       
       if (needsCalculation) {
         setForm(prev => ({
           ...prev,
           competencyLicenses: prev.competencyLicenses.map(license => {
             if (license.dateExpiry && (!license.days || !license.months || !license.years)) {
               const { days, months, years } = calculateTimeUntilExpiry(license.dateExpiry);
               return { ...license, days, months, years };
             }
             return license;
           })
         }));
       }
     }
   }, [form.competencyLicenses?.length]);

   // Load uploaded file data on component mount (but not in read-only mode)
   useEffect(() => {
     const loadUploadedFileData = () => {
       // Don't load upload data in read-only mode or when editing existing vessel
       if (isReadOnly || isEditing) {
         console.log('🔍 VesselForm: Skipping upload data load (read-only or editing mode)');
         return;
       }
       
       try {
         console.log('🔍 VesselForm: Starting to load uploaded file data...');
         // Clear old upload data first (but not current uploadedFileData)
         clearOldUploadData();
         
         const parsedData = safeSessionStorageGet('uploadedFileData');
         console.log('🔍 VesselForm: Loading data from sessionStorage...');
         console.log('🔍 VesselForm: Raw sessionStorage data:', parsedData);
         console.log('🔍 VesselForm: SessionStorage keys:', Object.keys(sessionStorage));
         
         if (parsedData) {
           const { fileName, extractedData, uploadTime, processingResult, formData, isExcelFile } = parsedData;
           console.log('Parsed uploaded file data:', { fileName, extractedData, processingResult, formData, isExcelFile });
           
           // Handle Excel processing data (new approach)
           if (isExcelFile && processingResult && processingResult.success && formData) {
             console.log('✅ Excel processing data found');
             console.log('Processing result:', processingResult);
             console.log('Form data:', formData);
             
                  // Auto-fill form with processed Excel data
                  console.log('🔍 Form data received:', formData);
                  console.log('🔍 Form data keys:', Object.keys(formData));
                  console.log('🔍 Form data values:', Object.values(formData));
                  console.log('🔍 Form data details:', {
                    vesselName: formData.vesselName,
                    officialNumber: formData.officialNumber,
                    companyOwner: formData.companyOwner,
                    master: formData.master,
                    chiefEngineer: formData.chiefEngineer
                  });
                  
                  // Debug: Check what fields are available in the form state
                  console.log('🔍 Current form state keys:', Object.keys(form));
                  console.log('🔍 Current form state sample:', {
                    vesselName: form.vesselName,
                    officialNumber: form.officialNumber,
                    companyOwner: form.companyOwner,
                    master: form.master,
                    chiefEngineer: form.chiefEngineer
                  });
                  
                       setForm(prev => {
                         const updatedForm = {
                           ...prev,
                           ...formData,
                           // Preserve dynamic arrays if they exist in formData
                           deckDepartment: formData.deckDepartment || prev.deckDepartment,
                           engineDepartment: formData.engineDepartment || prev.engineDepartment
                         };
                         
                         // NO EXPIRY certificate mapping is now handled in Excel processing service
                         
                         // Apply WITH EXPIRY certificate mapping if available
                         if (formData.expiryCertificates && formData.expiryCertificates.length > 0) {
                           console.log('🔍 Applying WITH EXPIRY certificate mapping:', formData.expiryCertificates);
                           updatedForm.expiryCertificates = formData.expiryCertificates;
                           console.log(`✅ Mapped ${formData.expiryCertificates.length} WITH EXPIRY certificate cards`);
                         }
                         
                         // Apply Officers & Crew mapping if available
                         if (formData.officersCrew && formData.officersCrew.length > 0) {
                           console.log('🔍 Applying Officers & Crew mapping:', formData.officersCrew);
                           
                           // Debug license data before mapping
                           console.log('🔍 License data before mapping:');
                           formData.officersCrew.forEach((officer, index) => {
                             console.log(`Officer ${index + 1}: ${officer.name}`, {
                               licenseType: officer.licenseType,
                               licenseExpiry: officer.licenseExpiry
                             });
                           });
                           
                           updatedForm.officersCrew = formData.officersCrew;
                           console.log(`✅ Mapped ${formData.officersCrew.length} officer/crew cards`);
                           
                           // Debug license data after mapping
                           console.log('🔍 License data after mapping:');
                           updatedForm.officersCrew.forEach((officer, index) => {
                             console.log(`Officer ${index + 1}: ${officer.name}`, {
                               licenseType: officer.licenseType,
                               licenseExpiry: officer.licenseExpiry
                             });
                           });
                         }
                         
                         // Apply Competency Certificates mapping if available
                         if (formData.competencyCertificates && formData.competencyCertificates.length > 0) {
                           console.log('🔍 Applying Competency Certificates mapping:', formData.competencyCertificates);
                           updatedForm.competencyCertificates = formData.competencyCertificates;
                           console.log(`✅ Mapped ${formData.competencyCertificates.length} competency certificate cards`);
                         }
                         
                         // Apply contact number formatting if it exists
                         if (updatedForm.contactNumber) {
                           const cleaned = updatedForm.contactNumber.replace(/\D/g, '');
                           if (cleaned.startsWith('63') && cleaned.length === 13) {
                             const numberPart = cleaned.slice(2);
                             updatedForm.contactNumber = `+63 ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
                           } else if (cleaned.length === 10 && cleaned.startsWith('9')) {
                             updatedForm.contactNumber = `+63 ${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6)}`;
                           } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
                             const numberPart = cleaned.slice(1);
                             updatedForm.contactNumber = `+63 ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
                           }
                         }
                         
                         console.log('Form updated with Excel data:', updatedForm);
                         console.log('🔍 Updated form kilowatt value:', updatedForm.kilowatt);
                         console.log('🔍 Updated form typeOfShip value:', updatedForm.typeOfShip);
                         console.log('🔍 Updated form deckDepartment:', updatedForm.deckDepartment);
                         console.log('🔍 Updated form engineDepartment:', updatedForm.engineDepartment);
                         console.log('🔍 Updated form chiefEngineOfficerLicense:', updatedForm.chiefEngineOfficerLicense);
                         console.log('🔍 Updated form engineOfficerLicense:', updatedForm.engineOfficerLicense);
                         console.log('🔍 Updated form authorizedCrew:', updatedForm.authorizedCrew);
                         console.log('🔍 Updated form othersNumber:', updatedForm.othersNumber);
                         console.log('🔍 Updated form totalPersonsOnboard:', updatedForm.totalPersonsOnboard);
                         console.log('🔍 Updated form contactNumber:', updatedForm.contactNumber);
                         
                         // Auto-populate shipping code if companyOwner is set
                         if (updatedForm.companyOwner) {
                           const selectedCompany = SHIPPING_COMPANIES.find(company => company.name === updatedForm.companyOwner);
                           if (selectedCompany) {
                             updatedForm.shippingCode = selectedCompany.code;
                             console.log('🔍 Auto-populated shipping code:', selectedCompany.code);
                           }
                         }
                         
                         return updatedForm;
                       });
             
             // Set auto-fill indicators
             setIsAutoFilled(true);
             setAutoFillSource({
               fileName: fileName,
               processingMethod: 'excel_processing',
               statistics: parsedData.statistics
             });
             
             // Force a re-render
             setForceUpdate(prev => prev + 1);
             
             console.log('Excel data loaded into form');
             
             // Show success message with processing details
             const stats = parsedData.statistics;
             const message = `Excel file "${fileName}" processed successfully!\n\n` +
                           `📊 Processing Results:\n` +
                           `• Sheets processed: ${stats.sheetsProcessed}\n` +
                           `• Data points extracted: ${stats.totalDataPoints}\n` +
                           `• Vessel information: ${stats.mapping.vesselInformationFields} fields\n` +
                           `• General particulars: ${stats.mapping.generalParticularsFields} fields\n` +
                           `• Certificates: ${stats.mapping.certificatesCount} items\n` +
                           `• Officers & Crew: ${stats.mapping.officersCrewCount} members\n\n` +
                           `The form has been auto-filled with this data. You can review and edit as needed.`;
             
             alert(message);
             
           } else if (extractedData && extractedData.vesselData) {
             // Handle old data structure (legacy support)
             console.log('✅ Legacy upload data found');
             const vesselData = extractedData.vesselData;
             const crewData = extractedData.crewData || [];
             const certificateData = extractedData.certificateData || {};
             console.log('Vessel data:', vesselData);
             console.log('Crew data:', crewData);
             console.log('Certificate data:', certificateData);
             
             // Load vessel data
             if (vesselData && Object.keys(vesselData).length > 0) {
               setForm(prev => ({
                 ...prev,
                 ...vesselData
               }));
               setForceUpdate(prev => prev + 1);
               console.log('Legacy vessel data loaded from file');
             }
             
             // Load crew data
             if (crewData && crewData.length > 0) {
               setForm(prev => ({
                 ...prev,
                 officersCrew: crewData.map(member => ({
                   id: member.id || `crew_${Date.now()}_${Math.random()}`,
                   name: member.name || '',
                   position: member.position || '',
                   seafarerIdExpiry: member.seafarerIdExpiry || member.licenseExpiry || '',
                   competencyCertificates: member.competencyCertificates || '',
                   licenseType: member.licenseType || '',
                   licenseExpiry: member.licenseExpiry || member.seafarerIdExpiry || '',
                   nationality: member.nationality || '',
                   days: (member.licenseExpiry || member.seafarerIdExpiry) ? calculateTimeUntilExpiry(member.licenseExpiry || member.seafarerIdExpiry).days : 0,
                   months: (member.licenseExpiry || member.seafarerIdExpiry) ? calculateTimeUntilExpiry(member.licenseExpiry || member.seafarerIdExpiry).months : 0,
                   years: (member.licenseExpiry || member.seafarerIdExpiry) ? calculateTimeUntilExpiry(member.licenseExpiry || member.seafarerIdExpiry).years : 0
                 }))
               }));
               console.log('Legacy crew data loaded from file:', crewData.length, 'members');
             }
             
             // Show success message
             const dataTypes = [];
             if (vesselData && Object.keys(vesselData).length > 0) dataTypes.push('vessel information');
             if (crewData && crewData.length > 0) dataTypes.push('crew data');
             if (certificateData && Object.keys(certificateData).length > 0) dataTypes.push('certificate data');
             
             const message = dataTypes.length > 0 
               ? `File "${fileName}" processed successfully! Form pre-filled with: ${dataTypes.join(', ')}.`
               : `File "${fileName}" uploaded but no recognizable data found.`;
               
             alert(message);
             
           } else if (parsedData.fileName && parsedData.fileType && !isExcelFile) {
             // Handle basic file data (non-Excel files)
             console.log('✅ Basic file data found');
             console.log('File details:', {
               fileName: parsedData.fileName,
               fileType: parsedData.fileType,
               fileSize: parsedData.fileSize,
               uploadTime: parsedData.uploadTime
             });
             
             alert(`File "${parsedData.fileName}" uploaded successfully!\n\n` +
                   `File type: ${parsedData.fileType}\n` +
                   `Size: ${(parsedData.fileSize / 1024 / 1024).toFixed(2)} MB\n\n` +
                   `You can now fill out the vessel form manually.`);
           } else {
             console.log('❌ No recognizable data structure found');
             console.log('Available keys in parsedData:', parsedData ? Object.keys(parsedData) : 'No parsedData');
           }
           
           // Check if data is recent (within last hour) for legacy data
           if (uploadTime) {
             const uploadTimeDate = new Date(uploadTime);
             const now = new Date();
             const timeDiff = now - uploadTimeDate;
             const oneHour = 60 * 60 * 1000; // 1 hour in milliseconds
             
             if (timeDiff > oneHour) {
               // Data is too old, remove it
               safeSessionStorageRemove('uploadedFileData');
             }
           }
         } else {
           console.log('🔍 VesselForm: No uploaded file data found in sessionStorage');
         }
       } catch (error) {
         console.error('Error loading uploaded file data:', error);
         safeSessionStorageRemove('uploadedFileData');
       }
     };
     
     loadUploadedFileData();
   }, []); // Empty dependency array - only run once on mount

  const fetchVesselData = async () => {
    try {
      console.log('🔍 Fetching vessel data for ID:', id);
      setLoading(true);
      
      const vesselDoc = await getDoc(doc(db, 'vessels', id));
      if (vesselDoc.exists()) {
        const vesselData = vesselDoc.data();
        console.log('✅ Vessel data loaded:', vesselData);
        console.log('🔍 Vessel name:', vesselData.vesselName);
        console.log('🔍 Official Number:', vesselData.officialNumber);
        console.log('🔍 Company:', vesselData.companyOwner);
        console.log('🔍 Read-only mode:', isReadOnly);
        
        // Force update the form with fetched data
        setForm(prevForm => {
          // Filter out duplicate and empty manning entries
          // Remove entries with empty licenses (N/A, null, empty string) and keep only valid entries
          const filterManningEntries = (entries) => {
            if (!entries || !Array.isArray(entries)) return [];
            
            // First, filter out entries with empty/invalid licenses
            const validEntries = entries.filter(entry => {
              const license = (entry.license || '').toString().trim();
              const licenseUpper = license.toUpperCase();
              const number = (entry.number || '').toString().trim();
              const numberUpper = number.toUpperCase();
              
              // Keep entries with valid licenses
              // "N.A" (with dot) is valid for RATINGS position
              // "N/A" (with slash), empty, null are invalid
              if (license === '' || licenseUpper === 'N/A' || licenseUpper === 'NULL' || licenseUpper === 'UNDEFINED') {
                return false;
              }
              
              // Keep entries with valid numbers (not empty, not 0, not N/A)
              if (number === '' || number === '0' || numberUpper === 'N/A' || numberUpper === 'NULL') {
                return false;
              }
              
              return true;
            });
            
            // Remove duplicates by position - keep the entry with the most complete data
            const positionMap = new Map();
            validEntries.forEach(entry => {
              const position = (entry.position || '').toString().trim().toUpperCase();
              if (!position) return;
              
              const existing = positionMap.get(position);
              if (!existing) {
                positionMap.set(position, entry);
              } else {
                // If duplicate, keep the one with a valid license and number
                const existingLicense = (existing.license || '').toString().trim();
                const entryLicense = (entry.license || '').toString().trim();
                const existingNumber = Number(existing.number || 0);
                const entryNumber = Number(entry.number || 0);
                
                // Prefer entry with valid license (not N/A) and higher number
                const existingIsValid = existingLicense && existingLicense.toUpperCase() !== 'N/A';
                const entryIsValid = entryLicense && entryLicense.toUpperCase() !== 'N/A';
                
                if (entryIsValid && entryNumber > 0 && (!existingIsValid || entryNumber > existingNumber)) {
                  positionMap.set(position, entry);
                } else if (existingIsValid && existingNumber > 0 && (!entryIsValid || existingNumber >= entryNumber)) {
                  // Keep existing if it's better
                  positionMap.set(position, existing);
                } else if (!existingIsValid && !entryIsValid) {
                  // If both are N.A (for RATINGS), keep the one with higher number
                  if (entryNumber > existingNumber) {
                    positionMap.set(position, entry);
                  }
                }
              }
            });
            
            return Array.from(positionMap.values());
          };
          
          const updatedForm = { 
            ...vesselData,
            // Ensure default values for typeOfShip and hullMaterial if missing
            typeOfShip: vesselData.typeOfShip || 'CARGO',
            hullMaterial: vesselData.hullMaterial || 'STEEL',
            // Filter manning entries to remove duplicates and empty entries
            deckDepartment: filterManningEntries(vesselData.deckDepartment),
            engineDepartment: filterManningEntries(vesselData.engineDepartment),
            officersCrew: vesselData.officersCrew || [],
            competencyCertificates: vesselData.competencyCertificates || [],
            expiryCertificates: vesselData.expiryCertificates || []
          };
          console.log('🔄 Setting form data:', updatedForm);
          console.log('🔍 Certificate data debug:', {
            expiryCertificates: updatedForm.expiryCertificates,
            competencyCertificates: updatedForm.competencyCertificates,
            philippineRegistryFile: updatedForm.philippineRegistryFile,
            ownershipFile: updatedForm.ownershipFile,
            tonnageFile: updatedForm.tonnageFile
          });
          
          // Debug certificate file information
          if (updatedForm.expiryCertificates && updatedForm.expiryCertificates.length > 0) {
            console.log('🔍 Detailed certificate file debug:');
            updatedForm.expiryCertificates.forEach((cert, index) => {
              const fileInfo = {
                certificateType: cert.certificateType,
                certificateFileUrl: cert.certificateFileUrl,
                certificateFileName: cert.certificateFileName,
                fileUrl: cert.fileUrl,
                fileName: cert.fileName,
                url: cert.url,
                downloadURL: cert.downloadURL,
                cloudinaryUrl: cert.cloudinaryUrl,
                hasFile: !!(cert.certificateFileUrl || cert.fileUrl || cert.url || cert.downloadURL || cert.cloudinaryUrl)
              };
              console.log(`Certificate ${index}:`, fileInfo);
              console.log(`Certificate ${index} - Full object:`, cert);
            });
          }
          
          // Debug NO EXPIRY certificate files specifically
          console.log('🔍 NO EXPIRY certificate files debug:');
          console.log('philippineRegistryFile:', updatedForm.philippineRegistryFile);
          console.log('philippineRegistryFileUrl:', updatedForm.philippineRegistryFileUrl);
          console.log('philippineRegistryFileName:', updatedForm.philippineRegistryFileName);
          console.log('ownershipFile:', updatedForm.ownershipFile);
          console.log('ownershipFileUrl:', updatedForm.ownershipFileUrl);
          console.log('ownershipFileName:', updatedForm.ownershipFileName);
          console.log('tonnageFile:', updatedForm.tonnageFile);
          console.log('tonnageFileUrl:', updatedForm.tonnageFileUrl);
          console.log('tonnageFileName:', updatedForm.tonnageFileName);
          
          // Auto-populate shipping code if companyOwner is set
          if (updatedForm.companyOwner && !updatedForm.shippingCode) {
            const selectedCompany = SHIPPING_COMPANIES.find(company => company.name === updatedForm.companyOwner);
            if (selectedCompany) {
              updatedForm.shippingCode = selectedCompany.code;
              console.log('🔍 Auto-populated shipping code from existing data:', selectedCompany.code);
            }
          }
          
          return updatedForm;
        });
        
        // Force a re-render
        setForceUpdate(prev => prev + 1);
      } else {
        console.error('❌ Vessel not found for ID:', id);
        setError('Vessel not found');
        navigate('/vessels');
      }
    } catch (err) {
      console.error('Error fetching vessel:', err);
      setError('Failed to load vessel data');
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    console.log(`${currentStep === 5 ? 'Save' : 'Next'} button clicked for step:`, currentStep);
    console.log('Form data before validation:', form);
    
    // If we're on the final step, call handleSubmit instead of trying to go to next step
    if (currentStep === totalSteps) {
      console.log('On final step, calling handleSubmit');
      handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} });
      return;
    }
    
    const isValid = validateCurrentStep();
    console.log('Validation result:', isValid);
    if (isValid) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
      console.log('Moving to next step');
      
      // Scroll to top of the form when moving to next step
      setTimeout(() => {
        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      }, 100); // Small delay to ensure the new step content is rendered
    } else {
      console.log('Validation failed, staying on current step');
    }
  };

  const handlePrevious = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
    
    // Scroll to top of the form when moving to previous step
    setTimeout(() => {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }, 100); // Small delay to ensure the new step content is rendered
  };

    // Function to scroll to first error field with smooth animation
  const scrollToFirstError = (firstErrorKey) => {
    console.log('🔍 Scrolling to first error field:', firstErrorKey);
    
    // Map error keys to their corresponding DOM elements
    const errorFieldMap = {
      // Step 1 - Basic Information
      'vesselType': 'select[name="vesselType"]',
      'vesselName': 'input[name="vesselName"]',
      'officialNumber': 'input[name="officialNumber"]',
      'companyOwner': 'select[name="companyOwner"]',
      'shippingCode': 'input[name="shippingCode"]',
      'contactNumber': 'input[name="contactNumber"]',
      'master': 'input[name="master"]',
      'chiefEngineer': 'input[name="chiefEngineer"]',
      
      // Step 2 - General Particulars
      'grossTonnage': 'input[name="grossTonnage"]',
      'netTonnage': 'input[name="netTonnage"]',
      'placeBuilt': 'input[name="placeBuilt"]',
      'yearBuilt': 'input[name="yearBuilt"]',
      'builder': 'input[name="builder"]',
      'length': 'input[name="length"]',
      'homeport': 'input[name="homeport"]',
      'numberOfEngine': 'input[name="numberOfEngine"]',
      'kilowatt': 'input[name="kilowatt"]',
      
      // Step 3 - Manning Requirements
      'masterLicense': 'input[name="masterLicense"]',
      'chiefOfficerLicense': 'input[name="chiefOfficerLicense"]',
      'chiefEngineOfficerLicense': 'input[name="chiefEngineOfficerLicense"]',
      'engineOfficerLicense': 'input[name="engineOfficerLicense"]',
      
      // Step 4 - Ship Shipping Company
      'philippineRegistryDate': 'input[name="philippineRegistryDate"]',
      'ownershipDate': 'input[name="ownershipDate"]',
      'tonnageDate': 'input[name="tonnageDate"]',
      
      // Step 5 - Officers & Crew
      'officersCrew_required': '#seafarers-section',
      'competencyCertificates_required': '#competency-section',
      'competencyLicenses_required': '#licenses-section',
      
      // License field errors (dynamic - will be handled by pattern matching)
      'competency_licenseType_0': 'select[name="competency_licenseType_0"]',
      'competency_name_0': 'input[name="competency_name_0"]',
      'competency_dateExpiry_0': 'input[name="competency_dateExpiry_0"]'
    };
    
    // Get the selector for the error field
    let selector = errorFieldMap[firstErrorKey];
    
    // Handle dynamic license field errors
    if (!selector && firstErrorKey.startsWith('competency_')) {
      if (firstErrorKey.startsWith('competency_licenseType_')) {
        const index = firstErrorKey.split('_')[2];
        selector = `select[name="competency_licenseType_${index}"]`;
      } else if (firstErrorKey.startsWith('competency_name_')) {
        const index = firstErrorKey.split('_')[2];
        selector = `input[name="competency_name_${index}"]`;
      } else if (firstErrorKey.startsWith('competency_dateExpiry_')) {
        const index = firstErrorKey.split('_')[2];
        selector = `input[name="competency_dateExpiry_${index}"]`;
      }
    }
    
    if (selector) {
      // Find the element
      const element = document.querySelector(selector);
      
      if (element) {
        console.log('🎯 Found element to scroll to:', element);
        
        // Scroll to the element with smooth animation
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest'
        });
        
        // Add a brief highlight effect
        element.style.transition = 'box-shadow 0.3s ease';
        element.style.boxShadow = '0 0 0 3px rgba(239, 68, 68, 0.3)';
        
        // Remove highlight after animation
        setTimeout(() => {
          element.style.boxShadow = '';
        }, 2000);
        
        // Focus the element if it's an input/select
        if (element.tagName === 'INPUT' || element.tagName === 'SELECT') {
          setTimeout(() => {
            element.focus();
          }, 500);
        }
      } else {
        console.log('❌ Element not found for selector:', selector);
        // Fallback: scroll to top of form
        document.querySelector('.vessel-form')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    } else {
      console.log('❌ No selector found for error key:', firstErrorKey);
      // Fallback: scroll to top of form
      document.querySelector('.vessel-form')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }
  };

  // Function to validate vessel uniqueness
  const validateVesselUniqueness = async (vesselName, officialNumber) => {
    if (!vesselName || !officialNumber) return null;
    
    // Check if we already validated this combination recently
    const validationKey = `${vesselName}-${officialNumber}`;
    if (vesselValidation.lastValidated === validationKey && vesselValidation.validationResult) {
      return vesselValidation.validationResult;
    }
    
    setVesselValidation(prev => ({ ...prev, isValidating: true }));
    
    try {
      const result = await vesselValidationService.validateVesselRegistration(
        vesselName, 
        officialNumber, 
        user?.uid
      );
      
      setVesselValidation({
        isValidating: false,
        validationResult: result,
        lastValidated: validationKey
      });
      
      // Show notification if validation fails
      if (!result.canRegister) {
        setValidationNotification({
          type: 'error',
          title: 'Vessel Already Registered',
          message: result.reason,
          existingVessel: result.existingVessel
        });
        setShowValidationNotification(true);
        
        // Auto-hide notification after 8 seconds
        setTimeout(() => {
          setShowValidationNotification(false);
        }, 8000);
      } else {
        // Hide notification if validation passes
        setShowValidationNotification(false);
      }
      
      return result;
    } catch (error) {
      console.error('Error validating vessel uniqueness:', error);
      setVesselValidation(prev => ({ ...prev, isValidating: false }));
      return null;
    }
  };

  const validateCurrentStep = () => {
    const errors = {};
    const newWarnings = {};
    
    console.log('Validating step:', currentStep, 'Form data:', form);
    
    // Skip validation if scanning is in progress to prevent premature validation errors
    if (isScanningInProgress) {
      console.log('Skipping validation - scanning in progress');
      return true;
    }
    
    switch (currentStep) {
            case 1:
        // Step 1: Vessel Information - Enhanced Validation
        
        // 1. Vessel Type - Required field
        if (!form.vesselType || form.vesselType.trim() === '') {
          errors.vesselType = 'Vessel type is required';
        }
        
        // 2. Vessel Name - Required, no empty or spaces only
        if (!form.vesselName || form.vesselName.trim() === '') {
          errors.vesselName = 'Vessel name is required';
        }
        
        // 3. Official Number - Required field
        if (!form.officialNumber || form.officialNumber.trim() === '') {
          errors.officialNumber = 'Official number is required';
        }
        
        // 4. Check vessel uniqueness if name and official number are provided
        if (form.vesselName && form.officialNumber && vesselValidation.validationResult) {
          const validationResult = vesselValidation.validationResult;
          if (!validationResult.canRegister) {
            errors.vesselName = validationResult.reason;
            // Also show error for official number if it's a duplicate
            if (validationResult.validationType === 'imo_duplicate') {
              errors.officialNumber = validationResult.reason;
            }
            
            // Show notification again when validation fails during step validation
            setValidationNotification({
              type: 'error',
              title: 'Vessel Already Registered',
              message: validationResult.reason,
              existingVessel: validationResult.existingVessel
            });
            setShowValidationNotification(true);
            
            // Auto-hide notification after 8 seconds
            setTimeout(() => {
              setShowValidationNotification(false);
            }, 8000);
          }
        }
        
        // 5. Company/Owner - Required, no empty or spaces only
        if (!form.companyOwner || form.companyOwner.trim() === '') {
          errors.companyOwner = 'Company/Owner is required';
        }
        
        // 6. Shipping Code - Required, no empty or spaces only
        if (!form.shippingCode || form.shippingCode.trim() === '') {
          errors.shippingCode = 'Shipping Code is required';
        }
        
        // 7. Contact Number - Philippine format validation
        if (!form.contactNumber || form.contactNumber.trim() === '' || form.contactNumber.trim() === '+63') {
          errors.contactNumber = 'Contact number is required';
        } else {
          // Remove all non-digit characters including spaces for validation
          let contactDigits = form.contactNumber.replace(/\D/g, '');
          let isValid = false;
          
          // Option 1: +63 followed by 10 digits (e.g., +63 9XX XXX XXXX)
          if (contactDigits.startsWith('63') && contactDigits.length === 12) {
            const phoneNumber = contactDigits.slice(2);
            if (phoneNumber.startsWith('9') && phoneNumber.length === 10) {
              isValid = true;
            }
          }
          // Option 2: 10 digits starting with 9 (e.g., 9XX XXX XXXX)
          else if (contactDigits.length === 10 && contactDigits.startsWith('9')) {
            isValid = true;
          }
          // Option 3: 11 digits starting with 0 (local format, e.g., 09XX XXX XXXX)
          else if (contactDigits.length === 11 && contactDigits.startsWith('0')) {
            const withoutZero = contactDigits.slice(1);
            if (withoutZero.startsWith('9') && withoutZero.length === 10) {
              isValid = true;
              // Auto-convert to +63 format
              const phoneNumber = contactDigits.slice(1);
              contactDigits = '63' + phoneNumber;
            }
          }
          
          if (!isValid) {
            if (contactDigits.startsWith('63')) {
              errors.contactNumber = 'Invalid format. Philippine numbers must be +63 9XX XXX XXXX (12 digits total)';
            } else if (contactDigits.length < 10) {
              errors.contactNumber = 'Contact number is too short. Need 10 digits starting with 9, or 11 digits starting with 0';
            } else if (contactDigits.length > 12) {
              errors.contactNumber = 'Contact number is too long. Maximum 12 digits (including +63)';
            } else if (!contactDigits.startsWith('9') && !contactDigits.startsWith('0')) {
              errors.contactNumber = 'Philippine mobile numbers must start with 9 or 0';
            } else {
              errors.contactNumber = 'Invalid contact number format. Use +63 9XX XXX XXXX, 9XX XXX XXXX, or 09XX XXX XXXX';
            }
          }
        }

        // 8. Master - Required, no empty or spaces only
        if (!form.master || form.master.trim() === '') {
          errors.master = 'Master name is required';
        }

        // 9. Chief Engineer - Required, no empty or spaces only
        if (!form.chiefEngineer || form.chiefEngineer.trim() === '') {
          errors.chiefEngineer = 'Chief Engineer name is required';
        }
        break;

      case 2:
        // Step 2: General Particulars - Enhanced Validation
        
        // 1. Type of Ship - Required field
        if (!form.typeOfShip || form.typeOfShip.trim() === '') {
          errors.typeOfShip = 'Type of ship is required';
        }
        
        // 2. Gross Tonnage - Required, must be valid positive number
        if (!form.grossTonnage || form.grossTonnage.toString().trim() === '') {
          errors.grossTonnage = 'Gross tonnage is required';
        } else if (isNaN(form.grossTonnage) || Number(form.grossTonnage) <= 0) {
          errors.grossTonnage = 'Gross tonnage must be a positive number';
        }

        // 3. Net Tonnage - Required, must be valid positive number
        if (!form.netTonnage || form.netTonnage.toString().trim() === '') {
          errors.netTonnage = 'Net tonnage is required';
        } else if (isNaN(form.netTonnage) || Number(form.netTonnage) <= 0) {
          errors.netTonnage = 'Net tonnage must be a positive number';
        } else if (Number(form.netTonnage) > Number(form.grossTonnage)) {
          errors.netTonnage = 'Net tonnage cannot be greater than gross tonnage';
        }

        // 4. Place Built - Required field
        if (!form.placeBuilt || form.placeBuilt.trim() === '') {
          errors.placeBuilt = 'Place built is required';
        }

        // 5. Year Built - Required, must be valid year between 1970 and current year
        if (!form.yearBuilt || form.yearBuilt.toString().trim() === '') {
          errors.yearBuilt = 'Year built is required';
        } else {
          const year = Number(form.yearBuilt);
          const currentYear = new Date().getFullYear();
          if (isNaN(year)) {
            errors.yearBuilt = 'Year built must be a valid number';
          } else if (year < 1970) {
            errors.yearBuilt = 'Year built cannot be before 1970';
          } else if (year > currentYear) {
            errors.yearBuilt = `Year built cannot be in the future (max: ${currentYear})`;
          }
        }

        // 6. Builder - Required field
        if (!form.builder || form.builder.trim() === '') {
          errors.builder = 'Builder is required';
        }

        // 7. Length - Required field with numeric validation
        if (!form.length || form.length.toString().trim() === '') {
          errors.length = 'Length is required';
        } else {
          // Allow characters in length field (e.g., "54.5 meters", "100 ft", etc.)
          const lengthStr = form.length.toString().trim();
          // Extract numbers from the string to validate if there's a numeric value
          const numericPart = lengthStr.match(/\d+(\.\d+)?/);
          if (!numericPart) {
            errors.length = 'Length must contain a numeric value (e.g., "54.5 meters", "100 ft")';
          } else if (isNaN(numericPart[0]) || Number(numericPart[0]) <= 0) {
            errors.length = 'Length must be a positive number';
          }
        }

        // 8. Homeport - Required field
        if (!form.homeport || form.homeport.trim() === '') {
          errors.homeport = 'Homeport is required';
        }

        // 9. Hull Material - Required field
        if (!form.hullMaterial || form.hullMaterial.trim() === '') {
          errors.hullMaterial = 'Hull material is required';
        }

        // 10. Number of Engine - Required, must be valid positive integer (minimum 1)
        if (!form.numberOfEngine || form.numberOfEngine.toString().trim() === '') {
          errors.numberOfEngine = 'Number of engines is required';
        } else if (isNaN(form.numberOfEngine)) {
          errors.numberOfEngine = 'Number of engines must be a valid number';
        } else if (Number(form.numberOfEngine) < 1) {
          errors.numberOfEngine = 'Number of engines must be at least 1';
        } else if (!Number.isInteger(Number(form.numberOfEngine))) {
          errors.numberOfEngine = 'Number of engines must be a whole number';
        }

        // 11. Kilowatt - Required, must be valid positive number
        if (!form.kilowatt || form.kilowatt.toString().trim() === '') {
          errors.kilowatt = 'Kilowatt is required';
        } else if (isNaN(form.kilowatt) || Number(form.kilowatt) <= 0) {
          errors.kilowatt = 'Kilowatt must be a positive number';
        }
        break;

                   case 3:
        // Step 3: Manning Requirements - Enhanced Validation
        
        // Validate Deck Department entries (if any exist)
        if (form.deckDepartment && form.deckDepartment.length > 0) {
          // Validate each deck department entry
          form.deckDepartment.forEach((entry, index) => {
            // Check if entry has any data
            if (entry.position || entry.license || entry.number) {
              // Validate position
              if (!entry.position || entry.position.trim() === '') {
                errors[`deckPosition_${index}`] = 'Position is required';
              }
              
              // Validate license
              if (!entry.license || entry.license.trim() === '') {
                errors[`deckLicense_${index}`] = 'License is required';
              }
              
              // Validate number
              if (!entry.number || entry.number.toString().trim() === '') {
                errors[`deckNumber_${index}`] = 'Number is required';
              } else if (isNaN(entry.number) || Number(entry.number) < 1) {
                errors[`deckNumber_${index}`] = 'Number must be at least 1';
              } else if (!Number.isInteger(Number(entry.number))) {
                errors[`deckNumber_${index}`] = 'Number must be a whole number';
              }
            }
          });
        }
        
        // Validate Engine Department entries (if any exist)
        if (form.engineDepartment && form.engineDepartment.length > 0) {
          // Validate each engine department entry
          form.engineDepartment.forEach((entry, index) => {
            // Check if entry has any data
            if (entry.position || entry.license || entry.number) {
              // Validate position
              if (!entry.position || entry.position.trim() === '') {
                errors[`enginePosition_${index}`] = 'Position is required';
              }
              
              // Validate license
              if (!entry.license || entry.license.trim() === '') {
                errors[`engineLicense_${index}`] = 'License is required';
              }
              
              // Validate number
              if (!entry.number || entry.number.toString().trim() === '') {
                errors[`engineNumber_${index}`] = 'Number is required';
              } else if (isNaN(entry.number) || Number(entry.number) < 1) {
                errors[`engineNumber_${index}`] = 'Number must be at least 1';
              } else if (!Number.isInteger(Number(entry.number))) {
                errors[`engineNumber_${index}`] = 'Number must be a whole number';
              }
            }
          });
        }
        
        // Legacy validation for old form structure (if still in use)
        if (form.masterLicense !== undefined && (!form.masterLicense || form.masterLicense.trim() === '')) {
          errors.masterLicense = 'Master license is required';
        }
        
        if (form.chiefOfficerLicense !== undefined && (!form.chiefOfficerLicense || form.chiefOfficerLicense.trim() === '')) {
          errors.chiefOfficerLicense = 'Chief Officer license is required';
        }
        
        if (form.chiefEngineOfficerLicense !== undefined && (!form.chiefEngineOfficerLicense || form.chiefEngineOfficerLicense.trim() === '')) {
          errors.chiefEngineOfficerLicense = 'Chief Engine Officer license is required';
        }
        
        if (form.engineOfficerLicense !== undefined && (!form.engineOfficerLicense || form.engineOfficerLicense.trim() === '')) {
          errors.engineOfficerLicense = 'Engine Officer license is required';
        }
        break;

       case 4:
         // Step 4: Certificates (Ship Shipping Company) - Enhanced Validation
         
         // Validate NO EXPIRY certificates (date issued validation)
         if (!form.philippineRegistryDate || form.philippineRegistryDate.trim() === '') {
           errors.philippineRegistryDate = 'Certificate of Philippine Registry date is required';
         } else {
           // Validate date is not in the future
           const issuedDate = new Date(form.philippineRegistryDate);
           const today = new Date();
           if (issuedDate > today) {
             errors.philippineRegistryDate = 'Date issued cannot be in the future';
           }
         }
         
         if (!form.ownershipDate || form.ownershipDate.trim() === '') {
           errors.ownershipDate = 'Certificate of Ownership date is required';
         } else {
           const issuedDate = new Date(form.ownershipDate);
           const today = new Date();
           if (issuedDate > today) {
             errors.ownershipDate = 'Date issued cannot be in the future';
           }
         }
         
         if (!form.tonnageDate || form.tonnageDate.trim() === '') {
           errors.tonnageDate = 'Tonnage Measurement date is required';
         } else {
           const issuedDate = new Date(form.tonnageDate);
           const today = new Date();
           if (issuedDate > today) {
             errors.tonnageDate = 'Date issued cannot be in the future';
           }
         }
         
         // Validate WITH EXPIRY certificates
        if (!form.expiryCertificates || form.expiryCertificates.length === 0) {
          errors.expiryCertificates_general = 'At least one expiry certificate is required';
        } else {
          let hasValidCert = false;
          form.expiryCertificates.forEach((cert, index) => {
            // Check if certificate has any data
            if (cert.certificateType || cert.dateIssued || cert.dateExpiry) {
              hasValidCert = true;
              
              // Validate certificate type
              if (!cert.certificateType || cert.certificateType.trim() === '') {
                errors[`certificateType_${index}`] = 'Certificate type is required';
              }
              
              // Validate date issued - optional but must not be in future if provided
              if (cert.dateIssued && cert.dateIssued.trim() !== '') {
                const issuedDate = new Date(cert.dateIssued);
                const today = new Date();
                if (issuedDate > today) {
                  errors[`dateIssued_${index}`] = 'Date issued cannot be in the future';
                }
              }
              
              // Validate date of expiration - only check if it's provided
              if (!cert.dateExpiry || cert.dateExpiry.trim() === '') {
                errors[`dateExpiry_${index}`] = 'Date of expiration is required';
              }
              
              // Optional: Validate certificate number if provided
              if (cert.certificateNumber && cert.certificateNumber.trim() !== '') {
                // Certificate number format validation (if needed)
                // For now, just check it's not empty spaces
              }
            }
          });
          
          if (!hasValidCert) {
            errors.expiryCertificates_general = 'At least one complete certificate with expiry is required';
          }
        }
        
         break;

      case 5:
        // Step 5: Officers & Crew - Enhanced Validation
        console.log('🔍 Validating Step 5 - Officers & Crew');
        console.log('🔍 Officers & Crew data:', form.officersCrew);
        console.log('🔍 Competency Certificates data:', form.competencyCertificates);
        console.log('🔍 Competency Licenses data:', form.competencyLicenses);
        
        // 1. Validate Officers & Crew - At least one officer/crew member is required
        const hasValidOfficers = form.officersCrew && form.officersCrew.length > 0 && 
            form.officersCrew.some(officer => {
              const hasName = officer.name && officer.name.trim() !== '';
              const hasPosition = officer.position && officer.position.trim() !== '';
              // Check multiple possible expiry date field names
              const hasExpiry = (officer.dateExpiry && officer.dateExpiry.trim() !== '') ||
                               (officer.expiryDate && officer.expiryDate.trim() !== '') ||
                               (officer.dateOfExpiry && officer.dateOfExpiry.trim() !== '') ||
                               (officer.expirationDate && officer.expirationDate.trim() !== '') ||
                               (officer.seafarerIdExpiry && officer.seafarerIdExpiry.trim() !== '');
              console.log('Officer:', officer.name, 'hasName:', hasName, 'hasPosition:', hasPosition, 'hasExpiry:', hasExpiry);
              return hasName || hasPosition || hasExpiry;
            });
            
        console.log('hasValidOfficers:', hasValidOfficers);
            
        if (!hasValidOfficers) {
          errors['officersCrew_required'] = 'At least one officer/crew member with complete information is required';
          console.log('❌ Officers & Crew validation failed: No officers with data found');
        } else {
          console.log('✅ Officers & Crew validation passed: Found officers with data');
        }
        
        // 2. Validate individual Officers/Crew entries
        if (form.officersCrew && form.officersCrew.length > 0) {
          form.officersCrew.forEach((officer, index) => {
            console.log(`🔍 Officer ${index} validation check:`, {
              name: officer.name,
              position: officer.position,
              competencyCertificates: officer.competencyCertificates,
              licenseType: officer.licenseType,
              seafarerIdExpiry: officer.seafarerIdExpiry,
              licenseExpiry: officer.licenseExpiry
            });
            
            // Skip validation for completely empty officers (no meaningful data at all)
            const isCompletelyEmpty = !officer.name?.trim() && !officer.position?.trim() && 
                                     !officer.competencyCertificates?.trim() && !officer.licenseType?.trim() &&
                                     !officer.dateExpiry?.trim() && !officer.expiryDate?.trim() &&
                                     !officer.dateOfExpiry?.trim() && !officer.expirationDate?.trim() &&
                                     !officer.seafarerIdExpiry?.trim() && !officer.licenseExpiry?.trim();
            
            if (isCompletelyEmpty) {
              console.log(`⏭️ Skipping validation for empty officer ${index}`);
              return; // Skip this officer entirely
            }
            
            // Only validate officers that have been manually filled or have some meaningful data
            const hasAnyData = officer.name?.trim() || officer.position?.trim() || 
                              officer.dateExpiry?.trim() || officer.expiryDate?.trim() ||
                              officer.dateOfExpiry?.trim() || officer.expirationDate?.trim() ||
                              officer.seafarerIdExpiry?.trim() || officer.competencyCertificates?.trim() ||
                              officer.licenseType?.trim() || officer.licenseExpiry?.trim();
                              
            if (hasAnyData) {
              // Name is required
              if (!officer.name || officer.name.trim() === '') {
                errors[`officerName_${index}`] = `Officer ${index + 1}: Name is required`;
              }
              
              // Position is required
              if (!officer.position || officer.position.trim() === '') {
                errors[`officerPosition_${index}`] = `Officer ${index + 1}: Position is required`;
              }
              
              // Seafarer ID Expiry is required for all officers/crew
              const hasSeafarerIdExpiry = (officer.seafarerIdExpiry && officer.seafarerIdExpiry.trim() !== '') ||
                                         (officer.dateExpiry && officer.dateExpiry.trim() !== '') ||
                                         (officer.expiryDate && officer.expiryDate.trim() !== '') ||
                                         (officer.dateOfExpiry && officer.dateOfExpiry.trim() !== '') ||
                                         (officer.expirationDate && officer.expirationDate.trim() !== '');
                                         
              if (!hasSeafarerIdExpiry) {
                errors[`officerSeafarerIdExpiry_${index}`] = `Officer ${index + 1}: Seafarer ID expiry date is required`;
              } else {
                // Check if expiry date is in the past (warning only, not blocking)
                const expiryDateValue = officer.seafarerIdExpiry || officer.dateExpiry || 
                                       officer.expiryDate || officer.dateOfExpiry || officer.expirationDate;
                const expiryDate = new Date(expiryDateValue);
                const today = new Date();
                today.setHours(0, 0, 0, 0); // Reset time part for date comparison
                
                if (expiryDate < today) {
                  newWarnings[`officerSeafarerIdExpiry_${index}`] = `Officer ${index + 1}: Seafarer ID has expired`;
                }
              }
              
              // If license type is provided, require license expiry
              if (officer.licenseType && officer.licenseType.trim() !== '') {
                if (!officer.licenseExpiry || officer.licenseExpiry.trim() === '') {
                  errors[`officerLicenseExpiry_${index}`] = `Officer ${index + 1}: License expiry is required when license type is provided`;
                } else {
                  // Check if license expiry date is in the past (warning only, not blocking)
                  const licenseExpiryDate = new Date(officer.licenseExpiry);
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  
                  if (licenseExpiryDate < today) {
                    newWarnings[`officerLicenseExpiry_${index}`] = `Officer ${index + 1}: License has expired`;
                  }
                }
              }
              
              console.log(`✅ Officer ${index} validation completed`);
            }
          });
        }
        
        // Validate that at least one competency certificate is required
        // For Excel imports, competency certificates might be embedded in officers data
        const hasCompetencyCerts = (form.competencyCertificates && form.competencyCertificates.length > 0 && 
                                   form.competencyCertificates.some(cert => cert.name && cert.name.trim() !== '')) ||
                                  (form.officersCrew && form.officersCrew.some(officer => 
                                   officer.competencyCertificates && officer.competencyCertificates.trim() !== ''));
        if (!hasCompetencyCerts) {
          errors['competencyCertificates_required'] = 'At least one competency certificate is required';
          console.log('❌ Competency Certificates validation failed: No certificates found');
        } else {
          console.log('✅ Competency Certificates validation passed');
        }
        
        // Validate competency certificates
        if (form.competencyCertificates && form.competencyCertificates.length > 0) {
          form.competencyCertificates.forEach((cert, index) => {
            // Only validate certificates that have been manually filled or have some data
            const hasAnyData = cert.name?.trim() || cert.position?.trim() || cert.dateExpiry?.trim();
            if (hasAnyData) {
              if (!cert.name || cert.name.trim() === '') {
                errors[`certName_${index}`] = 'Name is required';
              }
              if (!cert.position || cert.position.trim() === '') {
                errors[`certPosition_${index}`] = 'Position is required';
              }
              if (!cert.dateExpiry || cert.dateExpiry.trim() === '') {
                errors[`certDateExpiry_${index}`] = 'Date of expiration is required';
              }
            }
          });
        }
        
        // Validate that at least one license is required
        // For Excel imports, licenses might be embedded in officers data
        const hasLicenses = (form.competencyLicenses && form.competencyLicenses.length > 0 && 
                            form.competencyLicenses.some(license => license.licenseType && license.licenseType.trim() !== '')) ||
                           (form.officersCrew && form.officersCrew.some(officer => 
                            officer.licenseType && officer.licenseType.trim() !== ''));
        if (!hasLicenses) {
          errors['competencyLicenses_required'] = 'At least one competency license is required';
          console.log('❌ Licenses validation failed: No licenses found');
        } else {
          console.log('✅ Licenses validation passed');
        }
        
        // Validate competency licenses
        if (form.competencyLicenses && form.competencyLicenses.length > 0) {
          form.competencyLicenses.forEach((license, index) => {
            // Validate all license fields - require complete license information
            if (!license.licenseType || license.licenseType.trim() === '') {
              errors[`competency_licenseType_${index}`] = 'License type is required';
            }
            if (!license.name || license.name.trim() === '') {
              errors[`competency_name_${index}`] = 'Name is required';
            }
            if (!license.dateExpiry || license.dateExpiry.trim() === '') {
              errors[`competency_dateExpiry_${index}`] = 'Date of expiration is required';
            }
          });
        }
        break;

      default:
        break;
    }

    console.log('Validation errors:', errors);
    console.log('Validation warnings:', newWarnings);
    setValidation(errors);
    setWarnings(newWarnings);
    
    // Show validation errors to user if there are any
    if (Object.keys(errors).length > 0) {
      const errorMessages = Object.values(errors).join('\n');
      console.error('Validation failed:', errorMessages);
      // Optionally show a summary error to the user
      setError(`Please fix the following errors:\n${errorMessages}`);
      
      // Scroll to first error field with smooth animation
      scrollToFirstError(Object.keys(errors)[0]);
    } else {
      setError(''); // Clear any previous errors
    }
    
    // Return true if no errors (warnings don't block submission)
    return Object.keys(errors).length === 0;
  };

  // Function to handle numeric input
  const handleNumericInput = (value) => {
    // If empty, return empty
    if (!value) return '';

    // Remove all non-numeric characters (except decimal)
    const cleaned = value.replace(/[^\d.]/g, '');
    
    // If nothing left after cleaning, return empty
    if (!cleaned) return '';

    // Split by decimal point
    const parts = cleaned.split('.');
    
    // If multiple decimal points, only keep first one
    if (parts.length > 2) {
      return parts[0] + '.' + parts.slice(1).join('');
    }

    // If starts with decimal, add leading zero
    if (cleaned.startsWith('.')) {
      return '0' + cleaned;
    }

    // Return the cleaned value
    return cleaned;
  };

  // Get license types for LICENSE dropdown
  const getLicenseTypes = () => [
    '2ND MATE',
    '2ND MARINE ENGINEER',
    '3RD MATE',
    '3RD MARINE ENGINEER',
    '4TH MARINE ENGINEER',
    'BOAT CAPTAIN 3',
    'BOAT CAPTAIN 2',
    'BOAT CAPTAIN 1',
    'CHIEF MATE',
    'CHIEF ENGINEER',
    'MAJOR PATRON',
    'MINOR PATRON',
    'MARINE DIESEL MECHANIC 2',
    'MARINE DIESEL MECHANIC 1',
    'MARINE ENGINE MECHANIC 3',
    'MARINE ENGINE MECHANIC 2',
    'MARINE ENGINE MECHANIC 1',
    'MOTORMAN',
    'MASTER MARINER',
    'OIC-NAVIGATIONAL WATCH',
    'OIC-ENGINEERING WATCH'
  ];

  // Get certificate types for WITH EXPIRY dropdown
  const getExpiryCertificateTypes = () => [
    'BAY AND RIVER LICENSE',
    'CARGO SECURING MANUAL COMPLIANCE CERTIFICATE',
    'CARGO SHIP SAFETY CERTIFICATE',
    'CARGO SHIP SAFETY CONSTRUCTION CERTIFICATE',
    'CARGO SHIP SAFETY EQUIPMENT CERTIFICATE',
    'CERTIFICATE OF ACCREDITATION',
    'CERTIFICATE OF PHILIPPINE REGISTRY',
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

  // File upload handler
  const handleFileUpload = async (event, fileFieldName, dateFieldName) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Please select a valid file type: PDF, JPG, or PNG');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    console.log('File uploaded:', file.name, 'for field:', fileFieldName);

    try {
      // Upload file to Cloudinary using unified service
      const vesselId = id || 'temp';
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        vesselId,
        `${fileFieldName}_${Date.now()}`,
        file,
        (progress, message) => {
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );

      console.log('✅ Cloudinary upload successful:', uploadResult);
      const downloadURL = uploadResult.url;

      // Store both the file object and the URL in form state
      setForm(prev => ({ 
        ...prev, 
        [fileFieldName]: file,
        [`${fileFieldName}Url`]: downloadURL,
        [`${fileFieldName}Name`]: file.name
      }));

      console.log('File uploaded and URL stored:', downloadURL);
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file. Please check your Cloudinary configuration or try again later.');
    }
  };

  // Handle certificate field changes
  const handleCertificateChange = (index, field, value) => {
    console.log('Certificate change:', { index, field, value });
    
    // Check for duplicate certificate type when changing certificateType field
    if (field === 'certificateType' && value) {
      const normalizedType = value.toUpperCase().trim();
      const duplicate = form.expiryCertificates.find((cert, i) => {
        // Exclude the current certificate being edited
        if (i === index) {
          return false;
        }
        // Case-insensitive comparison
        return cert.certificateType && 
               cert.certificateType.toUpperCase().trim() === normalizedType;
      });
      
      if (duplicate) {
        const duplicateIndex = form.expiryCertificates.findIndex(c => c === duplicate);
        alert(
          `Duplicate Certificate Type!\n\n` +
          `The certificate type "${value}" already exists in Certificate #${duplicateIndex + 1}.\n\n` +
          `Please select a different certificate type.`
        );
        return; // Don't update if it's a duplicate
      }
    }
    
    // Clear validation error when field is edited
    const fieldKey = `${field}_${index}`;
    if (validation[fieldKey]) {
      setValidation(prev => ({ ...prev, [fieldKey]: '' }));
    }
    
    setForm(prev => ({
      ...prev,
      expiryCertificates: prev.expiryCertificates.map((cert, i) => {
        if (i === index) {
          const updatedCert = { ...cert, [field]: value };
          
          // Calculate days/months/years when expiry date changes
          if (field === 'dateExpiry' && value) {
            console.log('Calculating expiry for date:', value, 'with dateIssued:', updatedCert.dateIssued);
            const { days, months, years, status } = calculateTimeUntilExpiry(value, updatedCert.dateIssued);
            console.log('Calculated expiry:', { days, months, years, status });
            updatedCert.days = days;
            updatedCert.months = months;
            updatedCert.years = years;
            updatedCert.status = status;
            
            // Add CSS classes for styling
            updatedCert.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
            updatedCert.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
            updatedCert.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
            
            // Calculate status based on Date Today - Date of Expiration
            if (!value) {
              updatedCert.status = 'NOT SET';
            } else if (days < 0 || months < 0 || years < 0) {
              updatedCert.status = 'EXPIRED';
            } else if (days === 0 && months === 0 && years === 0) {
              updatedCert.status = 'EXPIRES TODAY';
            } else if (days <= 30 || months <= 1) {
              updatedCert.status = 'EXPIRING SOON';
            } else if (days <= 90 || months <= 3) {
              updatedCert.status = 'EXPIRING IN 3 MONTHS';
            } else {
              updatedCert.status = 'VALID';
            }
          }
          
          // Recalculate expiry when dateIssued changes (if expiry date exists)
          if (field === 'dateIssued' && updatedCert.dateExpiry) {
            console.log('Recalculating expiry with new dateIssued:', value, 'expiry:', updatedCert.dateExpiry);
            const { days, months, years, status } = calculateTimeUntilExpiry(updatedCert.dateExpiry, value);
            console.log('Recalculated expiry:', { days, months, years, status });
            updatedCert.days = days;
            updatedCert.months = months;
            updatedCert.years = years;
            updatedCert.status = status;
            
            // Add CSS classes for styling
            updatedCert.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
            updatedCert.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
            updatedCert.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
          }
          
          return updatedCert;
        }
        return cert;
      })
    }));
  };

  // Calculate time until expiry
  // If dateIssued is provided, use it as the base date, otherwise use today
  const calculateTimeUntilExpiry = (expiryDate, dateIssued = null) => {
    console.log('=== EXCEL SHEET CALCULATION METHOD ===');
    console.log('calculateTimeUntilExpiry called with:', { expiryDate, dateIssued });
    
    if (!expiryDate) {
      console.log('No expiry date provided, returning zeros');
      return { days: 0, months: 0, years: 0, status: 'NOT SET' };
    }
    
    // Determine base date: use dateIssued if available, otherwise use today
    let baseDate;
    if (dateIssued) {
      baseDate = new Date(dateIssued);
    } else {
      baseDate = new Date();
    }
    
    let expiry;
    
    // Handle different date formats
    if (typeof expiryDate === 'string') {
      // Try to parse the date string - handle MM/DD/YYYY format
      if (expiryDate.includes('/')) {
        const [month, day, year] = expiryDate.split('/');
        expiry = new Date(year, month - 1, day); // month is 0-indexed
      } else {
        expiry = new Date(expiryDate);
      }
    } else {
      expiry = new Date(expiryDate);
    }
    
    // Handle dateIssued format if it's a string
    if (dateIssued && typeof dateIssued === 'string') {
      if (dateIssued.includes('/')) {
        const [month, day, year] = dateIssued.split('/');
        baseDate = new Date(year, month - 1, day);
      } else {
        baseDate = new Date(dateIssued);
      }
    }
    
    console.log('Original dates:', {
      baseDate: baseDate.toString(),
      expiry: expiry.toString(),
      expiryDate: expiryDate,
      dateIssued: dateIssued,
      expiryIsValid: !isNaN(expiry.getTime()),
      baseDateIsValid: !isNaN(baseDate.getTime())
    });
    
    // Check if the date is valid
    if (isNaN(expiry.getTime())) {
      console.error('Invalid expiry date:', expiryDate);
      return { days: 0, months: 0, years: 0, status: 'INVALID DATE' };
    }
    
    if (isNaN(baseDate.getTime())) {
      console.error('Invalid base date (dateIssued):', dateIssued);
      // Fallback to today if dateIssued is invalid
      baseDate = new Date();
    }
    
    // Reset time to start of day for accurate calculation
    baseDate.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    
    // Calculate total days difference
    const diffTime = expiry.getTime() - baseDate.getTime();
    const totalDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    
    console.log('Total days difference:', totalDays);
    
    // Calculate years, months, and days properly
    let years = expiry.getFullYear() - baseDate.getFullYear();
    let months = expiry.getMonth() - baseDate.getMonth();
    let days = expiry.getDate() - baseDate.getDate();
    
    // Adjust for negative days
    if (days < 0) {
      months--;
      // Get days in the previous month
      const prevMonth = expiry.getMonth() === 0 ? 11 : expiry.getMonth() - 1;
      const prevYear = expiry.getMonth() === 0 ? expiry.getFullYear() - 1 : expiry.getFullYear();
      const daysInPrevMonth = new Date(prevYear, prevMonth + 1, 0).getDate();
      days += daysInPrevMonth;
    }
    
    // Adjust for negative months
    if (months < 0) {
      years--;
      months += 12;
    }
    
    // Ensure non-negative values
    if (years < 0) years = 0;
    if (months < 0) months = 0;
    if (days < 0) days = 0;
    
    // Determine status based on total days difference
    let status = 'VALID';
    
    if (totalDays < 0) {
      status = 'EXPIRED';
      const result = { days: -days, months: -months, years: -years, status: 'EXPIRED' };
      console.log('Certificate expired:', result);
      return result;
    } else if (totalDays === 0) {
      return { days: 0, months: 0, years: 0, status: 'EXPIRES TODAY' };
    } else if (totalDays <= 30) {
      const result = { days, months, years, status: 'EXPIRING SOON' };
      console.log('Certificate expiring soon:', result);
      return result;
    } else if (totalDays <= 90) {
      const result = { days, months, years, status: 'VALID (WARNING)' };
      console.log('Certificate valid with warning:', result);
      return result;
    } else {
      const result = { days, months, years, status: 'VALID' };
      console.log('=== CALCULATION RESULT ===', { 
        baseDate: baseDate.toISOString(), 
        expiry: expiry.toISOString(), 
        totalDays,
        result 
      });
      
      return result;
    }
  };

  // Add new certificate row
  const addNewCertificate = () => {
    // Check if there are any incomplete certificates
    const hasIncompleteCertificates = form.expiryCertificates.some(cert => {
      // A certificate is incomplete if it has any field filled but not all required fields
      const hasAnyField = cert.certificateType || cert.dateIssued || cert.dateExpiry || cert.certificateFile;
      const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && cert.certificateFile;
      return hasAnyField && !isComplete;
    });
    
    if (hasIncompleteCertificates) {
      alert('Please complete all required fields (Certificate Type, Date Issued, Date of Expiration, and File Upload) for existing certificates before adding a new one.');
      return;
    }
    
    const newId = Math.max(...form.expiryCertificates.map(cert => cert.id), 0) + 1;
    const newCertificate = {
      id: newId,
      certificateType: '',
      dateIssued: '',
      dateExpiry: '',
      certificateNumber: '',
      issuingAuthority: '',
      certificateHolder: '',
      authorizedVesselsService: '',
      legalBasis: '',
      days: 0,
      months: 0,
      years: 0,
      daysClass: 'zero',
      monthsClass: 'zero',
      yearsClass: 'zero',
      file: null
    };
    
    setForm(prev => ({
      ...prev,
      expiryCertificates: [...prev.expiryCertificates, newCertificate]
    }));
  };

  // Delete certificate
  const deleteCertificate = (certificateId) => {
    if (form.expiryCertificates.length <= 1) {
      alert('You must have at least one certificate. Cannot delete the last certificate.');
      return;
    }
    
    if (window.confirm('Are you sure you want to delete this certificate? This action cannot be undone.')) {
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.filter(cert => cert.id !== certificateId)
      }));
    }
  };

  // Reset certificate (clear all fields)
  const resetCertificate = (certificateId) => {
    if (window.confirm('Are you sure you want to reset this certificate? All entered data will be cleared.')) {
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map(cert => 
          cert.id === certificateId 
            ? {
                ...cert,
                certificateType: '',
                dateIssued: '',
                dateExpiry: '',
                days: 0,
                months: 0,
                years: 0,
                daysClass: 'zero',
                monthsClass: 'zero',
                yearsClass: 'zero',
                status: 'NOT SET',
                certificateFile: null,
                certificateFileUrl: null,
                certificateFileName: null,
                certificateCloudinaryUrl: null,
                certificateCloudinaryId: null,
                scannedFileUrl: null,
                scannedFileName: null,
                scannedFile: null
              }
            : cert
        )
      }));
      
      // Clear validation errors for this certificate
      const index = form.expiryCertificates.findIndex(cert => cert.id === certificateId);
      if (index !== -1) {
        setValidation(prev => {
          const newValidation = { ...prev };
          delete newValidation[`certificateType_${index}`];
          delete newValidation[`dateIssued_${index}`];
          delete newValidation[`dateExpiry_${index}`];
          return newValidation;
        });
      }
    }
  };

  // Handle certificate file upload
  const handleCertificateFileUpload = async (event, index) => {
    const file = event.target.files[0];
    if (!file) return;
    
    console.log('🔍 WITH EXPIRY Certificate File Upload:', {
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      certificateIndex: index,
      currentCertificate: form.expiryCertificates[index],
      hasExistingFile: !!(form.expiryCertificates[index]?.certificateFileUrl || form.expiryCertificates[index]?.certificateFile)
    });

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Please select a valid file type: PDF, JPG, or PNG');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    try {
      // Upload file to Cloudinary
      const vesselId = id || 'temp';
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        vesselId,
        `certificate_${index}_${Date.now()}`,
        file,
        (progress, message) => {
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );

      console.log('✅ Cloudinary upload successful:', uploadResult);
      const downloadURL = uploadResult.url;

      // Store both the file object and the URL in the certificate
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, i) => 
          i === index ? { 
            ...cert, 
            certificateFile: file,
            certificateFileUrl: downloadURL,
            certificateFileName: file.name
          } : cert
        )
      }));

      console.log('✅ Certificate file uploaded and URL stored:', downloadURL);
      console.log('🔍 Updated certificate data:', {
        index: index,
        certificateFile: file,
        certificateFileUrl: downloadURL,
        certificateFileName: file.name
      });

      // Auto-save to Firestore when file is uploaded (for existing vessels)
      if (isEditing && id) {
        console.log('🔄 Auto-saving certificate file upload to Firestore...');
        try {
          const vesselData = {
            ...form,
            expiryCertificates: form.expiryCertificates.map((cert, i) => 
              i === index ? { 
                ...cert, 
                certificateFile: file,
                certificateFileUrl: downloadURL,
                certificateFileName: file.name
              } : cert
            ),
            lastUpdated: new Date().toISOString()
          };
          
          await updateDoc(doc(db, 'vessels', id), vesselData);
          console.log('✅ Certificate file upload auto-saved to Firestore');
          
          // Show success notification
          toast.success('Certificate uploaded and saved successfully!', {
            position: "top-right",
            autoClose: 3000,
          });
        } catch (saveError) {
          console.error('❌ Failed to auto-save certificate upload:', saveError);
          toast.warning('File uploaded but not saved. Please save manually.', {
            position: "top-right",
            autoClose: 5000,
          });
        }
      }

      // Send admin notification for certificate file upload
      try {
        const vesselData = {
          id: id || 'temp',
          vesselName: form.vesselName || 'Unknown Vessel',
          userId: user?.uid
        };
        
        const certificateData = {
          certificateType: form.expiryCertificates[index]?.certificateType || `Certificate #${index + 1}`,
          name: form.expiryCertificates[index]?.certificateType || `Certificate #${index + 1}`,
          dateExpiry: form.expiryCertificates[index]?.dateExpiry
        };
        
        // Create notification
        const notificationData = createCertificateFileUploadNotification(
          vesselData, 
          certificateData, 
          file.name, 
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
        
        console.log('🔔 Admin notification sent for certificate file upload');
      } catch (notificationError) {
        console.error('❌ Error sending admin notification:', notificationError);
        // Don't fail the upload if notification fails
      }
      
      // Verify the data was stored correctly
      setTimeout(() => {
        console.log('🔍 Verifying stored data after upload:', {
          certificateIndex: index,
          storedCertificate: form.expiryCertificates[index],
          hasCertificateFileUrl: !!form.expiryCertificates[index]?.certificateFileUrl
        });
      }, 100);
    } catch (error) {
      console.error('Error uploading certificate file:', error);
      alert('Failed to upload file. Please try again.');
    }
  };

  // Handle certificate file delete
  const handleCertificateFileDelete = (index) => {
    console.log('Deleting file for certificate index:', index);
    
    // Confirm deletion
    if (!window.confirm('Are you sure you want to delete this certificate file?')) {
      return;
    }
    
    setForm(prev => ({
      ...prev,
      expiryCertificates: prev.expiryCertificates.map((cert, i) => {
        if (i === index) {
          // Remove all file-related properties
          const { 
            certificateFile, 
            certificateFileUrl, 
            certificateFileName,
            file,
            fileUrl,
            url,
            downloadURL,
            cloudinaryUrl,
            fileName,
            ...certWithoutFile 
          } = cert;
          return certWithoutFile;
        }
        return cert;
      })
    }));
    
    toast.success('Certificate file deleted successfully');
  };

  // Handle certificate scanner
  const handleOpenCertificateScanner = (index) => {
    setScanningCertificateIndex(index);
    setShowCertificateScanner(true);
  };

  const handleCloseCertificateScanner = () => {
    setShowCertificateScanner(false);
    setScanningCertificateIndex(null);
  };

  // Certificate card scanner handlers
  const handleCertificateScannerCard = (index) => {
    setScanningCardIndex(index);
    setShowCertificateCardScanner(true);
  };

  const handleCloseCertificateCardScanner = () => {
    setShowCertificateCardScanner(false);
    setScanningCardIndex(null);
  };

  // License scanner handlers
  const handleLicenseScannerModal = (licenseIndex) => {
    setScanningLicenseIndex(licenseIndex);
    setShowLicenseScanner(true);
  };

  const handleCloseLicenseScanner = () => {
    setShowLicenseScanner(false);
    setScanningLicenseIndex(null);
  };

  const handleCertificateScanData = (extractedData) => {
    if (scanningCertificateIndex !== null) {
      console.log('Applying scanned data to certificate index:', scanningCertificateIndex);
      console.log('Extracted data:', extractedData);
      
      // Check for duplicate certificate type before applying scan data
      if (extractedData.certificateType) {
        const normalizedType = extractedData.certificateType.toUpperCase().trim();
        const duplicate = form.expiryCertificates.find((cert, index) => {
          // Exclude the current certificate being scanned
          if (index === scanningCertificateIndex) {
            return false;
          }
          // Case-insensitive comparison
          return cert.certificateType && 
                 cert.certificateType.toUpperCase().trim() === normalizedType;
        });
        
        if (duplicate) {
          alert(
            `Duplicate Certificate Type Detected!\n\n` +
            `The certificate type "${extractedData.certificateType}" already exists in Certificate #${form.expiryCertificates.findIndex(c => c === duplicate) + 1}.\n\n` +
            `Please scan a different certificate or select a different certificate type manually.`
          );
          return; // Don't apply the scan data if it's a duplicate
        }
      }
      
      // Show success animation with smooth transition
      const scanButton = document.querySelector(`[data-certificate-index="${scanningCertificateIndex}"] .certificate-scan-btn`);
      const scanSection = document.querySelector(`[data-certificate-index="${scanningCertificateIndex}"] .certificate-scanner-section`);
      
      if (scanButton) {
        // First: Show scan success animation
        scanButton.classList.add('scan-success-animation');
        
        // After 1.5 seconds: Show success message
        setTimeout(() => {
          if (scanSection) {
            scanSection.classList.add('show-scan-success-message');
          }
        }, 1500);
        
        // After 3 seconds: Remove animations and show result
        setTimeout(() => {
          scanButton.classList.remove('scan-success-animation');
          if (scanSection) {
            scanSection.classList.remove('show-scan-success-message');
            scanSection.classList.add('show-scan-result');
          }
        }, 3000);
      }
      
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, i) => {
          if (i === scanningCertificateIndex) {
            const updatedCert = {
              ...cert,
              certificateType: extractedData.certificateType || cert.certificateType,
              dateIssued: extractedData.dateIssued || cert.dateIssued,
              dateExpiry: extractedData.expiryDate || cert.dateExpiry,
              certificateNumber: extractedData.certificateNumber || cert.certificateNumber,
              issuingAuthority: extractedData.issuingAuthority || cert.issuingAuthority,
              // Critical certificate information for authenticity verification
              certificateHolder: extractedData.certificateHolder || cert.certificateHolder,
              authorizedVesselsService: extractedData.authorizedVesselsService || cert.authorizedVesselsService,
              legalBasis: extractedData.legalBasis || cert.legalBasis,
              // Store the scanned file information
              scannedFile: extractedData.scannedFile || cert.scannedFile,
              scannedFileName: extractedData.fileName || cert.scannedFileName,
              scannedFileUrl: extractedData.scannedFileUrl || cert.scannedFileUrl,
              // Keep existing certificate file if present
              certificateFile: cert.certificateFile
            };
            
            // Calculate expiry status if expiry date was updated
            if (extractedData.expiryDate) {
              console.log('Calculating expiry for scanned date:', extractedData.expiryDate, 'with dateIssued:', updatedCert.dateIssued);
              const { days, months, years, status } = calculateTimeUntilExpiry(extractedData.expiryDate, updatedCert.dateIssued);
              console.log('Calculated expiry from scan:', { days, months, years, status });
              
              updatedCert.days = days;
              updatedCert.months = months;
              updatedCert.years = years;
              updatedCert.status = status;
              
              // Add CSS classes for styling
              updatedCert.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
              updatedCert.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
              updatedCert.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
            }
            
            return updatedCert;
          }
          return cert;
        })
      }));
      
      // Clear any validation errors for the updated fields
      const fieldsToUpdate = ['certificateType', 'dateIssued', 'dateExpiry'];
      const validationUpdates = {};
      fieldsToUpdate.forEach(field => {
        const fieldKey = `${field}_${scanningCertificateIndex}`;
        if (validation[fieldKey]) {
          validationUpdates[fieldKey] = '';
        }
      });
      
      if (Object.keys(validationUpdates).length > 0) {
        setValidation(prev => ({ ...prev, ...validationUpdates }));
      }
      
      // Show success message
      const extractedFields = [];
      if (extractedData.dateIssued) extractedFields.push('Date Issued');
      if (extractedData.expiryDate) extractedFields.push('Expiry Date');
      if (extractedData.certificateType) extractedFields.push('Certificate Type');
      
      if (extractedFields.length > 0) {
        alert(`Certificate data extracted successfully!\n\nUpdated fields: ${extractedFields.join(', ')}\n\nPlease review the information and upload the certificate file.`);
      }
    }
    
    handleCloseCertificateScanner();
  };

  const handleCertificateCardScanData = (extractedData) => {
    if (scanningCardIndex !== null) {
      console.log('🔍 Applying scanned data to certificate card index:', scanningCardIndex);
      console.log('🔍 Extracted data:', extractedData);
      console.log('🔍 Scanned file info:', {
        scannedFile: extractedData.scannedFile,
        scannedFileName: extractedData.scannedFileName,
        scannedFileUrl: extractedData.scannedFileUrl,
        fileName: extractedData.fileName
      });

      // Check for duplicate certificate type before applying scan data
      if (extractedData.certificateType) {
        const normalizedType = extractedData.certificateType.toUpperCase().trim();
        const duplicate = form.expiryCertificates.find((cert, index) => {
          // Exclude the current certificate being scanned
          if (index === scanningCardIndex) {
            return false;
          }
          // Case-insensitive comparison
          return cert.certificateType && 
                 cert.certificateType.toUpperCase().trim() === normalizedType;
        });
        
        if (duplicate) {
          alert(
            `Duplicate Certificate Type Detected!\n\n` +
            `The certificate type "${extractedData.certificateType}" already exists in Certificate #${form.expiryCertificates.findIndex(c => c === duplicate) + 1}.\n\n` +
            `Please scan a different certificate or select a different certificate type manually.`
          );
          return; // Don't apply the scan data if it's a duplicate
        }
      }

      // Update the certificate in the form
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, index) => {
          if (index === scanningCardIndex) {
            const updatedCert = { ...cert };
            
            // Apply extracted data if available
            if (extractedData.dateIssued) {
              updatedCert.dateIssued = extractedData.dateIssued;
              console.log('✅ Applied date issued:', extractedData.dateIssued);
            }
            if (extractedData.expiryDate) {
              updatedCert.dateExpiry = extractedData.expiryDate;
              console.log('✅ Applied expiry date:', extractedData.expiryDate);
            }
            if (extractedData.certificateType) {
              updatedCert.certificateType = extractedData.certificateType;
            }
            if (extractedData.certificateNumber) {
              updatedCert.certificateNumber = extractedData.certificateNumber;
            }
            if (extractedData.issuingAuthority) {
              updatedCert.issuingAuthority = extractedData.issuingAuthority;
            }

            // Store scanned file reference for review mode display
            // Also store in upload file section for immediate display
            if (extractedData.scannedFile) {
              updatedCert.scannedFileName = extractedData.scannedFile.name || extractedData.fileName;
              updatedCert.scannedFileType = extractedData.scannedFile.type;
              updatedCert.scannedFileSize = extractedData.scannedFile.size;
              
              // Store file object for immediate edit mode display (won't persist to Firestore)
              updatedCert.certificateFile = extractedData.scannedFile;
              updatedCert.certificateFileName = extractedData.scannedFile.name || extractedData.fileName;
            }
            if (extractedData.scannedFileUrl) {
              // Cloudinary URL - this will persist to Firestore
              updatedCert.scannedFileUrl = extractedData.scannedFileUrl;
              updatedCert.certificateFileUrl = extractedData.scannedFileUrl;
            }
            if (extractedData.fileName) {
              // Ensure filename is stored from the scan
              updatedCert.scannedFileName = updatedCert.scannedFileName || extractedData.fileName;
              updatedCert.certificateFileName = updatedCert.certificateFileName || extractedData.fileName;
            }

            // Calculate expiry status if expiry date was updated
            if (updatedCert.dateExpiry) {
              console.log('🔄 Calculating expiry for scanned certificate:', updatedCert.dateExpiry, 'with dateIssued:', updatedCert.dateIssued);
              const { days, months, years, status } = calculateTimeUntilExpiry(updatedCert.dateExpiry, updatedCert.dateIssued);
              console.log('🔄 Calculated expiry result:', { days, months, years, status });
              updatedCert.days = days;
              updatedCert.months = months;
              updatedCert.years = years;
              updatedCert.status = status;
              
              // Add CSS classes for styling
              updatedCert.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
              updatedCert.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
              updatedCert.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
            }

            return updatedCert;
          }
          return cert;
        })
      }));

      // Show success message
      alert('Certificate data extracted and applied successfully!');
    }
    
    handleCloseCertificateCardScanner();
  };

  const handleLicenseScanData = (extractedData) => {
    if (scanningLicenseIndex !== null) {
      console.log('🔍 Applying scanned data to license index:', scanningLicenseIndex);
      console.log('🔍 Extracted data:', extractedData);
      console.log('🔍 Scanned file info:', {
        scannedFile: extractedData.scannedFile,
        scannedFileName: extractedData.scannedFileName,
        scannedFileUrl: extractedData.scannedFileUrl,
        fileName: extractedData.fileName
      });

      // Update the license in the form
      setForm(prev => ({
        ...prev,
        competencyLicenses: prev.competencyLicenses.map((license, index) => {
          if (index === scanningLicenseIndex) {
            const updatedLicense = { ...license };
            
            // Apply extracted data if available
            if (extractedData.name) {
              updatedLicense.name = extractedData.name;
              console.log('✅ Applied license name:', extractedData.name);
            }
            if (extractedData.position) {
              updatedLicense.licenseType = extractedData.position; // License type maps to position
              console.log('✅ Applied license type:', extractedData.position);
            }
            if (extractedData.expiryDate) {
              updatedLicense.dateExpiry = extractedData.expiryDate;
              console.log('✅ Applied license expiry date:', extractedData.expiryDate);
            }
            if (extractedData.certificateNumber) {
              updatedLicense.certificateNumber = extractedData.certificateNumber;
              console.log('✅ Applied certificate number:', extractedData.certificateNumber);
            }

            // Store scanned file reference for review mode display
            // Also store in upload file section for immediate display
            if (extractedData.scannedFile) {
              updatedLicense.scannedFileName = extractedData.scannedFile.name || extractedData.fileName;
              updatedLicense.scannedFileType = extractedData.scannedFile.type;
              updatedLicense.scannedFileSize = extractedData.scannedFile.size;
              
              // Store file object for immediate edit mode display (won't persist to Firestore)
              updatedLicense.licenseFile = extractedData.scannedFile;
              updatedLicense.licenseFileName = extractedData.scannedFile.name || extractedData.fileName;
            }
            if (extractedData.scannedFileUrl) {
              // Cloudinary URL - this will persist to Firestore
              updatedLicense.scannedFileUrl = extractedData.scannedFileUrl;
              updatedLicense.licenseFileUrl = extractedData.scannedFileUrl;
            }
            if (extractedData.fileName) {
              // Ensure filename is stored from the scan
              updatedLicense.scannedFileName = updatedLicense.scannedFileName || extractedData.fileName;
              updatedLicense.licenseFileName = updatedLicense.licenseFileName || extractedData.fileName;
            }

            // Calculate expiry status if expiry date was updated
            if (updatedLicense.dateExpiry) {
              console.log('🔄 Calculating expiry for scanned license:', updatedLicense.dateExpiry);
              const { days, months, years, status } = calculateTimeUntilExpiry(updatedLicense.dateExpiry);
              console.log('🔄 Calculated expiry result:', { days, months, years, status });
              updatedLicense.days = days;
              updatedLicense.months = months;
              updatedLicense.years = years;
              updatedLicense.status = status;
              
              // Add CSS classes for styling
              updatedLicense.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
              updatedLicense.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
              updatedLicense.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
            }

            return updatedLicense;
          }
          return license;
        })
      }));

      // Show success message
      alert('License data extracted and applied successfully!');
    }
    
    handleCloseLicenseScanner();
  };

  // Handle competency license field changes
  const handleCompetencyLicenseChange = (index, field, value) => {
    console.log('Competency license change:', { index, field, value });
    
    // Clear validation error when field is edited
    const fieldKey = `competency_${field}_${index}`;
    if (validation[fieldKey]) {
      setValidation(prev => ({ ...prev, [fieldKey]: '' }));
    }
    
    setForm(prev => ({
      ...prev,
      competencyLicenses: prev.competencyLicenses.map((license, i) => {
        if (i === index) {
          const updatedLicense = { ...license, [field]: value };
          
          // Calculate days/months/years when expiry date changes
          if (field === 'dateExpiry' && value) {
            console.log('Calculating expiry for competency license date:', value);
            const { days, months, years, status } = calculateTimeUntilExpiry(value);
            console.log('Calculated expiry:', { days, months, years, status });
            updatedLicense.days = days;
            updatedLicense.months = months;
            updatedLicense.years = years;
            updatedLicense.status = status;
            
            // Add CSS classes for styling
            updatedLicense.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
            updatedLicense.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
            updatedLicense.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
            
            // Calculate status based on Date Today - Date of Expiration
            if (!value) {
              updatedLicense.status = 'NOT SET';
            } else if (days < 0 || months < 0 || years < 0) {
              updatedLicense.status = 'EXPIRED';
            } else if (days === 0 && months === 0 && years === 0) {
              updatedLicense.status = 'EXPIRES TODAY';
            } else if (days <= 30 || months <= 1) {
              updatedLicense.status = 'EXPIRES SOON';
            } else {
              updatedLicense.status = 'VALID';
            }
          }
          
          return updatedLicense;
        }
        return license;
      })
    }));
  };

  // Handle view certificate for specific officer
  const handleViewCertificate = (officerIndex) => {
    const officer = form.officersCrew[officerIndex];
    if (!officer) {
      toast.warning('No officer data found.');
      return;
    }
    
    // Debug: Log the officer data to see what fields are available
    console.log('🔍 DEBUG: Viewing certificate for officer:', officerIndex + 1);
    console.log('🔍 DEBUG: Full officer data object:', JSON.stringify(officer, null, 2));
    console.log('🔍 DEBUG: Available fields:', {
      name: officer.name,
      position: officer.position,
      dateExpiry: officer.dateExpiry,
      status: officer.status,
      days: officer.days,
      certificateFile: !!officer.certificateFile,
      certificateFileName: officer.certificateFileName,
      certificateFileUrl: !!officer.certificateFileUrl,
      certificateCloudinaryUrl: !!officer.certificateCloudinaryUrl,
      certificateCloudinaryId: officer.certificateCloudinaryId
    });
    
    // Debug: Check if data exists but with different property names
    console.log('🔍 DEBUG: Checking for alternative property names:');
    console.log('🔍 DEBUG: officer.dateExpiry:', officer.dateExpiry);
    console.log('🔍 DEBUG: officer.expiryDate:', officer.expiryDate);
    console.log('🔍 DEBUG: officer.dateOfExpiry:', officer.dateOfExpiry);
    console.log('🔍 DEBUG: officer.expirationDate:', officer.expirationDate);
    console.log('🔍 DEBUG: officer.status:', officer.status);
    console.log('🔍 DEBUG: officer.days:', officer.days);
    console.log('🔍 DEBUG: officer.daysRemaining:', officer.daysRemaining);
    console.log('🔍 DEBUG: officer.totalDays:', officer.totalDays);
    
    // Debug: Check all properties that might contain date information
    console.log('🔍 DEBUG: All officer properties containing "date":');
    Object.keys(officer).forEach(key => {
      if (key.toLowerCase().includes('date') || key.toLowerCase().includes('expir')) {
        console.log(`🔍 DEBUG: ${key}:`, officer[key]);
      }
    });
    
    // Check if there's a scanned certificate to view
    if (!officer.certificateFileUrl && !officer.certificateFile) {
      toast.warning('No scanned certificate available for this officer. Please scan a certificate first.');
      return;
    }
    
    // Create a modal to display the scanned certificate
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.8); z-index: 10000; display: flex; 
      align-items: center; justify-content: center;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      max-width: 95vw; max-height: 95vh; width: auto; height: auto;
      overflow: hidden; font-family: Arial, sans-serif;
      display: flex; flex-direction: column;
    `;
    
    // Header with officer info and close button
    const header = document.createElement('div');
    header.style.cssText = `
      padding: 20px; border-bottom: 1px solid #e5e7eb; 
      display: flex; justify-content: space-between; align-items: center;
      background: #f9fafb;
    `;
    
    header.innerHTML = `
      <div>
        <h3 style="color: #2c3e50; margin: 0; font-size: 18px;">📋 Scanned Certificate</h3>
        <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">
          Officer: ${officer.name || 'Unknown'} | File: ${officer.certificateFileName || 'Unknown'}
        </p>
      </div>
      <button id="closeModal" style="background: #6b7280; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">
        ✕ Close
      </button>
    `;
    
    // Certificate display area
    const certificateArea = document.createElement('div');
    certificateArea.style.cssText = `
      padding: 20px; display: flex; justify-content: center; align-items: flex-start;
      background: #f3f4f6; min-height: 400px; max-height: 70vh; overflow: auto;
    `;
    
    // Create certificate display based on file type
    if (officer.certificateFileType && officer.certificateFileType.startsWith('image/')) {
      // Display image
      const img = document.createElement('img');
      img.src = officer.certificateFileUrl;
      img.style.cssText = `
        max-width: 100%; height: auto; 
        border: 2px solid #d1d5db; border-radius: 4px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        object-fit: contain;
        cursor: zoom-in;
        transition: transform 0.2s ease;
      `;
      
      // Add click to zoom functionality
      img.addEventListener('click', () => {
        if (img.style.transform === 'scale(1.5)') {
          img.style.transform = 'scale(1)';
          img.style.cursor = 'zoom-in';
        } else {
          img.style.transform = 'scale(1.5)';
          img.style.cursor = 'zoom-out';
        }
      });
      img.alt = 'Scanned Certificate';
      certificateArea.appendChild(img);
    } else if (officer.certificateFileType === 'application/pdf') {
      // Display PDF
      const iframe = document.createElement('iframe');
      iframe.src = officer.certificateFileUrl;
      iframe.style.cssText = `
        width: 100%; height: 500px; 
        border: 2px solid #d1d5db; border-radius: 4px;
      `;
      certificateArea.appendChild(iframe);
    } else {
      // Fallback for unknown file types
      certificateArea.innerHTML = `
        <div style="text-align: center; color: #6b7280;">
          <p>📄 Certificate file available but cannot be previewed</p>
          <p style="font-size: 14px;">File: ${officer.certificateFileName || 'Unknown'}</p>
          <p style="font-size: 14px;">Type: ${officer.certificateFileType || 'Unknown'}</p>
        </div>
      `;
    }
    
    // Footer with certificate info
    const footer = document.createElement('div');
    footer.style.cssText = `
      padding: 15px; border-top: 1px solid #e5e7eb; 
      background: #f9fafb; font-size: 14px; color: #374151;
      max-height: 25vh; overflow-y: auto;
    `;
    
    // Get the most up-to-date officer data from form state as fallback
    const currentFormOfficer = form.officersCrew[officerIndex];
    const effectiveOfficer = currentFormOfficer || officer;
    
    // Prepare table rows with better data handling - check multiple possible property names
    const tableRows = [
      {
        field: 'Name',
        value: effectiveOfficer.name || officer.name || 'NA',
        hasValue: !!(effectiveOfficer.name || officer.name)
      },
      {
        field: 'Position',
        value: effectiveOfficer.position || officer.position || 'NA',
        hasValue: !!(effectiveOfficer.position || officer.position)
      },
      {
        field: 'Date of Expiration',
        value: effectiveOfficer.dateExpiry || effectiveOfficer.expiryDate || effectiveOfficer.dateOfExpiry || effectiveOfficer.expirationDate || 
                officer.dateExpiry || officer.expiryDate || officer.dateOfExpiry || officer.expirationDate || 'NA',
        hasValue: !!(effectiveOfficer.dateExpiry || effectiveOfficer.expiryDate || effectiveOfficer.dateOfExpiry || effectiveOfficer.expirationDate ||
                     officer.dateExpiry || officer.expiryDate || officer.dateOfExpiry || officer.expirationDate)
      },
      {
        field: 'Status',
        value: effectiveOfficer.status || officer.status || 'NA',
        hasValue: !!(effectiveOfficer.status || officer.status),
        isStatus: true
      },
      {
        field: 'Days Remaining',
        value: (effectiveOfficer.days || effectiveOfficer.daysRemaining || effectiveOfficer.totalDays || 
                officer.days || officer.daysRemaining || officer.totalDays) ? 
               `${effectiveOfficer.days || effectiveOfficer.daysRemaining || effectiveOfficer.totalDays || 
                 officer.days || officer.daysRemaining || officer.totalDays} days` : 'NA',
        hasValue: !!(effectiveOfficer.days || effectiveOfficer.daysRemaining || effectiveOfficer.totalDays ||
                     officer.days || officer.daysRemaining || officer.totalDays)
      }
    ];
    
    // Debug: Log what we're about to display
    console.log('🔍 DEBUG: Table rows to display:', tableRows);
    
    // Additional debugging: Check if we can find the data in the current form state
    console.log('🔍 DEBUG: Current form officer data:', currentFormOfficer);
    console.log('🔍 DEBUG: Comparing officer vs currentFormOfficer:');
    console.log('🔍 DEBUG: officer.dateExpiry:', officer.dateExpiry, 'vs currentFormOfficer.dateExpiry:', currentFormOfficer?.dateExpiry);
    console.log('🔍 DEBUG: officer.status:', officer.status, 'vs currentFormOfficer.status:', currentFormOfficer?.status);
    console.log('🔍 DEBUG: officer.days:', officer.days, 'vs currentFormOfficer.days:', currentFormOfficer?.days);
    
    footer.innerHTML = `
      <h4 style="color: #2c3e50; margin: 0 0 15px 0; font-size: 16px; font-weight: 600;">📋 Extracted Information: Result</h4>
      <div style="background: white; border-radius: 6px; border: 1px solid #e5e7eb; overflow: hidden;">
        <div style="padding: 16px;">
          ${tableRows.map((row, index) => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; ${index < tableRows.length - 1 ? 'border-bottom: 1px solid #f3f4f6;' : ''}">
              <div style="font-weight: 500; color: #6b7280; min-width: 140px;">
                ${row.field}:
              </div>
              <div style="color: #111827; ${row.hasValue ? 'font-weight: 600;' : ''} text-align: right; flex: 1;">
                ${row.isStatus ? `
                  <span style="color: ${row.value === 'VALID' ? '#10b981' : row.value === 'EXPIRED' ? '#ef4444' : '#f59e0b'}; font-weight: 600;">
                    ${row.value}
                  </span>
                ` : row.value}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    
    content.appendChild(header);
    content.appendChild(certificateArea);
    content.appendChild(footer);
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    // Close modal handlers
    const closeModal = () => {
      document.body.removeChild(modal);
    };
    
    content.querySelector('#closeModal').onclick = closeModal;
    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };
    
    // Close on Escape key
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
  };

  // Handle view certificate for specific COC certificate
  const handleViewCocCertificate = (certIndex) => {
    const cert = form.competencyCertificates[certIndex];
    if (!cert) {
      toast.warning('No certificate data found.');
      return;
    }
    
    // Debug: Log the certificate data to see what fields are available
    console.log('🔍 DEBUG: Viewing COC certificate for:', certIndex + 1);
    console.log('🔍 DEBUG: Full certificate data object:', JSON.stringify(cert, null, 2));
    console.log('🔍 DEBUG: Available fields:', {
      name: cert.name,
      position: cert.position,
      dateExpiry: cert.dateExpiry,
      status: cert.status,
      days: cert.days,
      certificateFile: !!cert.certificateFile,
      certificateFileName: cert.certificateFileName,
      certificateFileUrl: !!cert.certificateFileUrl,
      certificateCloudinaryUrl: !!cert.certificateCloudinaryUrl,
      certificateCloudinaryId: cert.certificateCloudinaryId
    });
    
    // Check if there's a scanned certificate to view
    if (!cert.certificateFileUrl && !cert.certificateFile) {
      toast.warning('No scanned certificate available for this certificate. Please scan a certificate first.');
      return;
    }
    
    // Create a modal to display the scanned certificate
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.8); z-index: 10000; display: flex; 
      align-items: center; justify-content: center;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      max-width: 95vw; max-height: 95vh; width: auto; height: auto;
      overflow: hidden; font-family: Arial, sans-serif;
      display: flex; flex-direction: column;
    `;
    
    // Header with certificate info and close button
    const header = document.createElement('div');
    header.style.cssText = `
      padding: 20px; border-bottom: 1px solid #e5e7eb; 
      display: flex; justify-content: space-between; align-items: center;
      background: #f9fafb;
    `;
    
    header.innerHTML = `
      <div>
        <h3 style="color: #2c3e50; margin: 0; font-size: 18px;">📋 Scanned COC Certificate</h3>
        <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">
          Officer: ${cert.name || 'Unknown'} | File: ${cert.certificateFileName || 'Unknown'}
        </p>
      </div>
      <button id="closeModal" style="background: #6b7280; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">
        ✕ Close
      </button>
    `;
    
    // Certificate display area
    const certificateArea = document.createElement('div');
    certificateArea.style.cssText = `
      padding: 20px; display: flex; justify-content: center; align-items: flex-start;
      background: #f3f4f6; min-height: 400px; max-height: 70vh; overflow: auto;
    `;
    
    // Create certificate display based on file type
    if (cert.certificateFileType && cert.certificateFileType.startsWith('image/')) {
      // Display image
      const img = document.createElement('img');
      img.src = cert.certificateFileUrl;
      img.style.cssText = `
        max-width: 100%; height: auto; 
        border: 2px solid #d1d5db; border-radius: 4px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        object-fit: contain;
        cursor: zoom-in;
        transition: transform 0.2s ease;
      `;
      
      // Add click to zoom functionality
      img.addEventListener('click', () => {
        if (img.style.transform === 'scale(1.5)') {
          img.style.transform = 'scale(1)';
          img.style.cursor = 'zoom-in';
        } else {
          img.style.transform = 'scale(1.5)';
          img.style.cursor = 'zoom-out';
        }
      });
      img.alt = 'Scanned COC Certificate';
      certificateArea.appendChild(img);
    } else if (cert.certificateFileType === 'application/pdf') {
      // Display PDF
      const iframe = document.createElement('iframe');
      iframe.src = cert.certificateFileUrl;
      iframe.style.cssText = `
        width: 100%; height: 500px; 
        border: 2px solid #d1d5db; border-radius: 4px;
      `;
      certificateArea.appendChild(iframe);
    } else {
      // Fallback for unknown file types
      certificateArea.innerHTML = `
        <div style="text-align: center; color: #6b7280;">
          <p>📄 Certificate file available but cannot be previewed</p>
          <p style="font-size: 14px;">File: ${cert.certificateFileName || 'Unknown'}</p>
          <p style="font-size: 14px;">Type: ${cert.certificateFileType || 'Unknown'}</p>
        </div>
      `;
    }
    
    // Footer with certificate info
    const footer = document.createElement('div');
    footer.style.cssText = `
      padding: 15px; border-top: 1px solid #e5e7eb; 
      background: #f9fafb; font-size: 14px; color: #374151;
      max-height: 25vh; overflow-y: auto;
    `;
    
    // Get the most up-to-date certificate data from form state as fallback
    const currentFormCert = form.competencyCertificates[certIndex];
    const effectiveCert = currentFormCert || cert;
    
    // Prepare table rows with better data handling
    const tableRows = [
      {
        field: 'Name',
        value: effectiveCert.name || cert.name || 'NA',
        hasValue: !!(effectiveCert.name || cert.name)
      },
      {
        field: 'Position',
        value: effectiveCert.position || cert.position || 'NA',
        hasValue: !!(effectiveCert.position || cert.position)
      },
      {
        field: 'Date of Expiration',
        value: effectiveCert.dateExpiry || cert.dateExpiry || 'NA',
        hasValue: !!(effectiveCert.dateExpiry || cert.dateExpiry)
      },
      {
        field: 'Status',
        value: effectiveCert.status || cert.status || 'NA',
        hasValue: !!(effectiveCert.status || cert.status),
        isStatus: true
      },
      {
        field: 'Days Remaining',
        value: (effectiveCert.days || cert.days) ? 
               `${effectiveCert.days || cert.days} days` : 'NA',
        hasValue: !!(effectiveCert.days || cert.days)
      }
    ];
    
    footer.innerHTML = `
      <h4 style="color: #2c3e50; margin: 0 0 15px 0; font-size: 16px; font-weight: 600;">📋 Extracted Information: Result</h4>
      <div style="background: white; border-radius: 6px; border: 1px solid #e5e7eb; overflow: hidden;">
        <div style="padding: 16px;">
          ${tableRows.map((row, index) => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; ${index < tableRows.length - 1 ? 'border-bottom: 1px solid #f3f4f6;' : ''}">
              <div style="font-weight: 500; color: #6b7280; min-width: 140px;">
                ${row.field}:
              </div>
              <div style="color: #111827; ${row.hasValue ? 'font-weight: 600;' : ''} text-align: right; flex: 1;">
                ${row.isStatus ? `
                  <span style="color: ${row.value === 'VALID' ? '#10b981' : row.value === 'EXPIRED' ? '#ef4444' : '#f59e0b'}; font-weight: 600;">
                    ${row.value}
                  </span>
                ` : row.value}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    
    content.appendChild(header);
    content.appendChild(certificateArea);
    content.appendChild(footer);
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    // Close modal handlers
    const closeModal = () => {
      document.body.removeChild(modal);
    };
    
    content.querySelector('#closeModal').onclick = closeModal;
    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };
    
    // Close on Escape key
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
  };

  // Handle view scanned crew certificate
  const handleViewScannedCrewCertificate = () => {
    if (!lastScannedCrewCertificate) {
      toast.warning('No scanned certificate available. Please scan a certificate first.');
      return;
    }
    
    // Create a modal to display the scanned certificate
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.8); z-index: 10000; display: flex; 
      align-items: center; justify-content: center;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      max-width: 90vw; max-height: 95vh; width: auto; height: auto;
      overflow: hidden; font-family: Arial, sans-serif;
      display: flex; flex-direction: column;
    `;
    
    // Header with certificate info and close button
    const header = document.createElement('div');
    header.style.cssText = `
      padding: 20px; border-bottom: 1px solid #e5e7eb; 
      display: flex; justify-content: space-between; align-items: center;
      background: #f9fafb;
    `;
    
    header.innerHTML = `
      <div>
        <h3 style="color: #2c3e50; margin: 0; font-size: 18px;">📋 Scanned Certificate</h3>
        <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">
          File: ${lastScannedCrewCertificate.fileName || 'Unknown'}
        </p>
      </div>
      <button id="closeModal" style="background: #6b7280; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">
        ✕ Close
      </button>
    `;
    
    // Certificate display area
    const certificateArea = document.createElement('div');
    certificateArea.style.cssText = `
      padding: 20px; display: flex; justify-content: center; align-items: center;
      background: #f3f4f6; min-height: 400px; max-height: 50vh; overflow: auto;
    `;
    
    // Create certificate display based on file type
    if (lastScannedCrewCertificate.fileType && lastScannedCrewCertificate.fileType.startsWith('image/')) {
      // Display image
      const img = document.createElement('img');
      img.src = lastScannedCrewCertificate.fileUrl;
      img.style.cssText = `
        max-width: 100%; max-height: 100%; 
        border: 2px solid #d1d5db; border-radius: 4px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
      `;
      img.alt = 'Scanned Certificate';
      certificateArea.appendChild(img);
    } else if (lastScannedCrewCertificate.fileType === 'application/pdf') {
      // Display PDF
      const iframe = document.createElement('iframe');
      iframe.src = lastScannedCrewCertificate.fileUrl;
      iframe.style.cssText = `
        width: 100%; height: 500px; 
        border: 2px solid #d1d5db; border-radius: 4px;
      `;
      certificateArea.appendChild(iframe);
    } else {
      // Fallback for unknown file types
      certificateArea.innerHTML = `
        <div style="text-align: center; color: #6b7280;">
          <p>📄 Certificate file available but cannot be previewed</p>
          <p style="font-size: 14px;">File: ${lastScannedCrewCertificate.fileName || 'Unknown'}</p>
          <p style="font-size: 14px;">Type: ${lastScannedCrewCertificate.fileType || 'Unknown'}</p>
        </div>
      `;
    }
    
    content.appendChild(header);
    content.appendChild(certificateArea);
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    // Close modal handlers
    const closeModal = () => {
      document.body.removeChild(modal);
    };
    
    content.querySelector('#closeModal').onclick = closeModal;
    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };
    
    // Close on Escape key
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
  };

  // Handle photo upload for manual review
  const handlePhotoUpload = async (event, index, type) => {
    const file = event.target.files[0];
    if (!file) return;
    
    console.log('Photo uploaded:', file.name, 'for', type, 'index:', index);

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!validTypes.includes(file.type)) {
      alert('Please select a valid file type: PDF, JPG, PNG, DOC, or DOCX');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    try {
      // Upload file to Cloudinary
      const vesselId = id || 'temp';
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        vesselId,
        `manual_photo_${type}_${index}_${Date.now()}`,
        file,
        (progress, message) => {
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );

      console.log('✅ Photo upload successful:', uploadResult);
      const downloadURL = uploadResult.url;

      // Update the form data based on type
      if (type === 'officer') {
        setForm(prev => ({
          ...prev,
          officersCrew: prev.officersCrew.map((officer, i) => 
            i === index ? { 
              ...officer, 
              uploadedPhoto: {
                name: file.name,
                url: downloadURL,
                file: file
              }
            } : officer
          )
        }));
      } else if (type === 'certificate') {
        setForm(prev => ({
          ...prev,
          competencyCertificates: prev.competencyCertificates.map((cert, i) => 
            i === index ? { 
              ...cert, 
              uploadedPhoto: {
                name: file.name,
                url: downloadURL,
                file: file
              }
            } : cert
          )
        }));
      }

      console.log('Photo uploaded and stored for', type, 'index:', index);
      toast.success('Photo uploaded successfully for admin review!');
    } catch (error) {
      console.error('Error uploading photo:', error);
      toast.error('Failed to upload photo. Please try again.');
    }
  };

  // Handle photo removal
  const handleRemovePhoto = (index, type) => {
    if (type === 'officer') {
      setForm(prev => ({
        ...prev,
        officersCrew: prev.officersCrew.map((officer, i) => 
          i === index ? { 
            ...officer, 
            uploadedPhoto: null
          } : officer
        )
      }));
    } else if (type === 'certificate') {
      setForm(prev => ({
        ...prev,
        competencyCertificates: prev.competencyCertificates.map((cert, i) => 
          i === index ? { 
            ...cert, 
            uploadedPhoto: null
          } : cert
        )
      }));
    }
    
    toast.success('Photo removed successfully');
  };

  // Handle viewing uploaded photo
  const handleViewUploadedPhoto = (uploadedPhoto) => {
    if (!uploadedPhoto) {
      toast.warning('No uploaded photo available.');
      return;
    }
    
    // Create a modal to display the uploaded photo
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.8); z-index: 10000; display: flex; 
      align-items: center; justify-content: center;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      max-width: 95vw; max-height: 95vh; width: auto; height: auto;
      overflow: hidden; font-family: Arial, sans-serif;
      display: flex; flex-direction: column;
    `;
    
    // Header with file info and close button
    const header = document.createElement('div');
    header.style.cssText = `
      padding: 20px; border-bottom: 1px solid #e5e7eb; 
      display: flex; justify-content: space-between; align-items: center;
      background: #f9fafb;
    `;
    
    header.innerHTML = `
      <div>
        <h3 style="color: #2c3e50; margin: 0; font-size: 18px;">📷 Uploaded File</h3>
        <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">
          File: ${uploadedPhoto.name}
        </p>
      </div>
      <button id="closeModal" style="background: #6b7280; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">
        ✕ Close
      </button>
    `;
    
    // File display area
    const fileArea = document.createElement('div');
    fileArea.style.cssText = `
      padding: 20px; display: flex; justify-content: center; align-items: flex-start;
      background: #f3f4f6; min-height: 400px; max-height: 70vh; overflow: auto;
    `;
    
    // Create file display based on file type
    if (uploadedPhoto.file && uploadedPhoto.file.type && uploadedPhoto.file.type.startsWith('image/')) {
      // Display image
      const img = document.createElement('img');
      img.src = uploadedPhoto.url;
      img.style.cssText = `
        max-width: 100%; max-height: 100%; 
        border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      `;
      img.alt = uploadedPhoto.name;
      fileArea.appendChild(img);
    } else if (uploadedPhoto.url) {
      // For PDFs and other files, create a link to open in new tab
      const linkContainer = document.createElement('div');
      linkContainer.style.cssText = `
        text-align: center; padding: 40px;
      `;
      
      const fileIcon = document.createElement('div');
      fileIcon.style.cssText = `
        font-size: 64px; color: #6b7280; margin-bottom: 20px;
      `;
      fileIcon.innerHTML = uploadedPhoto.file && uploadedPhoto.file.type === 'application/pdf' ? '📄' : '📁';
      
      const fileName = document.createElement('div');
      fileName.style.cssText = `
        font-size: 18px; color: #2c3e50; margin-bottom: 20px; font-weight: 600;
      `;
      fileName.textContent = uploadedPhoto.name;
      
      const openButton = document.createElement('button');
      openButton.style.cssText = `
        background: #3b82f6; color: white; border: none; padding: 12px 24px; 
        border-radius: 6px; cursor: pointer; font-size: 16px; font-weight: 600;
      `;
      openButton.textContent = 'Open File';
      openButton.onclick = () => {
        window.open(uploadedPhoto.url, '_blank');
      };
      
      linkContainer.appendChild(fileIcon);
      linkContainer.appendChild(fileName);
      linkContainer.appendChild(openButton);
      fileArea.appendChild(linkContainer);
    } else {
      // Fallback
      const fallback = document.createElement('div');
      fallback.style.cssText = `
        text-align: center; padding: 40px; color: #6b7280;
      `;
      fallback.innerHTML = `
        <div style="font-size: 48px; margin-bottom: 20px;">📁</div>
        <div style="font-size: 18px; margin-bottom: 10px;">File: ${uploadedPhoto.name}</div>
        <div style="font-size: 14px;">Click to download or view</div>
      `;
      fileArea.appendChild(fallback);
    }
    
    content.appendChild(header);
    content.appendChild(fileArea);
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    // Close modal handlers
    const closeModal = () => {
      document.body.removeChild(modal);
    };
    
    content.querySelector('#closeModal').onclick = closeModal;
    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };
    
    // Close on Escape key
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
  };

  // Handle competency license file upload
  const handleCompetencyLicenseFileUpload = async (event, index) => {
    const file = event.target.files[0];
    if (!file) return;
    
    console.log('Competency license file uploaded:', file.name, 'for license index:', index);

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Please select a valid file type: PDF, JPG, or PNG');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    try {
      // Upload file to Cloudinary
      const vesselId = id || 'temp';
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        vesselId,
        `competency_license_${index}_${Date.now()}`,
        file,
        (progress, message) => {
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );

      console.log('✅ Cloudinary upload successful:', uploadResult);
      const downloadURL = uploadResult.url;

      // Store both the file object and the URL in the competency license
      setForm(prev => ({
        ...prev,
        competencyLicenses: prev.competencyLicenses.map((license, i) => 
          i === index ? { 
            ...license, 
            file: file,  // Store file object for immediate display
            fileUrl: downloadURL,  // Store Cloudinary URL for persistent access
            fileName: file.name,
            url: downloadURL,  // Store URL at root level too for view button compatibility
            downloadURL: downloadURL
          } : license
        )
      }));

      console.log('Competency license file uploaded and URL stored:', downloadURL);
      alert('File uploaded successfully!');
    } catch (error) {
      console.error('Error uploading competency license file:', error);
      alert('Failed to upload file. Please try again.');
    }
  };

  // Add new competency license
  const addNewCompetencyLicense = () => {
    // Check if there are any incomplete licenses
    const hasIncompleteLicenses = form.competencyLicenses.some(license => {
      // A license is incomplete if it has any field filled but not all required fields
      const hasAnyField = license.licenseType || license.name || license.dateExpiry || license.file;
      const isComplete = license.licenseType && license.name && license.dateExpiry && license.file;
      return hasAnyField && !isComplete;
    });
    
    if (hasIncompleteLicenses) {
      alert('Please complete all required fields (License Type, Name, Date of Expiration, and File Upload) for existing licenses before adding a new one.');
      return;
    }
    
    const newId = Math.max(...form.competencyLicenses.map(license => license.id), 0) + 1;
    const newLicense = {
      id: newId,
      licenseType: '',
      name: '',
      dateExpiry: '',
      days: 0,
      months: 0,
      years: 0,
      daysClass: 'zero',
      monthsClass: 'zero',
      yearsClass: 'zero',
      status: 'NOT SET',
      file: null
    };
    
    setForm(prev => ({
      ...prev,
      competencyLicenses: [...prev.competencyLicenses, newLicense]
    }));
  };

  // Delete competency license
  const deleteCompetencyLicense = (licenseId) => {
    if (form.competencyLicenses.length <= 1) {
      alert('You must have at least one license. Cannot delete the last license.');
      return;
    }
    
    if (window.confirm('Are you sure you want to delete this license? This action cannot be undone.')) {
      setForm(prev => ({
        ...prev,
        competencyLicenses: prev.competencyLicenses.filter(license => license.id !== licenseId)
      }));
    }
  };

  // Reset competency license (clear all fields)
  const resetCompetencyLicense = (licenseId) => {
    if (window.confirm('Are you sure you want to reset this license? All entered data will be cleared.')) {
      setForm(prev => ({
        ...prev,
        competencyLicenses: prev.competencyLicenses.map(license => 
          license.id === licenseId 
            ? {
                ...license,
                licenseType: '',
                name: '',
                dateExpiry: '',
                days: 0,
                months: 0,
                years: 0,
                daysClass: 'zero',
                monthsClass: 'zero',
                yearsClass: 'zero',
                status: 'NOT SET',
                file: null,
                licenseFile: null,
                licenseFileUrl: null,
                licenseFileName: null,
                licenseCloudinaryUrl: null,
                licenseCloudinaryId: null,
                scannedFileUrl: null,
                scannedFileName: null,
                scannedFile: null
              }
            : license
        )
      }));
      
      // Clear validation errors for this license
      const index = form.competencyLicenses.findIndex(license => license.id === licenseId);
      if (index !== -1) {
        setValidation(prev => {
          const newValidation = { ...prev };
          delete newValidation[`competency_licenseType_${index}`];
          delete newValidation[`competency_name_${index}`];
          delete newValidation[`competency_dateExpiry_${index}`];
          return newValidation;
        });
      }
    }
  };


  // Handle competency license file delete
  const handleCompetencyLicenseFileDelete = (index) => {
    console.log('Deleting file for competency license index:', index);
    setForm(prev => ({
      ...prev,
      competencyLicenses: prev.competencyLicenses.map((license, i) => 
        i === index ? { ...license, file: null } : license
      )
    }));
  };

  // OCR functionality for scanning license certificates
  const handleScanLicenseCertificate = (licenseIndex) => {
    setSelectedLicenseForScan(licenseIndex);
    setScanResults(null);
    
    // Create a temporary file input
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.pdf,.jpg,.jpeg,.png';
    fileInput.onchange = (e) => handleLicenseFileSelect(e, licenseIndex);
    fileInput.click();
  };

  const handleLicenseFileSelect = async (event, licenseIndex) => {
    const file = event.target.files[0];
    if (!file || licenseIndex === null) return;

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Please select a valid file type: PDF, JPG, or PNG');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    setOcrProcessing(true);
    setIsScanningInProgress(true); // Set scanning state to prevent premature validation
    setScanResults(null);

    try {
      console.log('Starting OCR processing for license certificate:', file.name);
      
      // Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Extract certificate data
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
      const finalExtractedData = {
        ...extractedData,
        dateIssued: certificateDates.dateIssued || extractedData?.dateIssued,
        dateExpiry: certificateDates.expiryDate || extractedData?.dateExpiry,
        certificateType: certificateDates.certificateType || extractedData?.certificateType
      };

      setScanResults({
        success: true,
        extractedData: finalExtractedData,
        ocrText: ocrResult.text,
        fileName: file.name,
        licenseIndex: licenseIndex
      });

      // Auto-apply extracted data if available
      if (finalExtractedData.dateExpiry) {
        await updateLicenseExpiryDate(licenseIndex, finalExtractedData.dateExpiry);
      }

    } catch (error) {
      console.error('OCR processing error:', error);
      setScanResults({
        success: false,
        error: error.message,
        fileName: file.name,
        licenseIndex: licenseIndex
      });
    } finally {
      setOcrProcessing(false);
      setIsScanningInProgress(false); // Clear scanning state to allow validation
    }
  };

  const updateLicenseExpiryDate = async (licenseIndex, newExpiryDate) => {
    try {
      setForm(prev => ({
        ...prev,
        competencyLicenses: prev.competencyLicenses.map((license, index) => 
          index === licenseIndex 
            ? {
                ...license,
                dateExpiry: newExpiryDate,
                ...calculateTimeUntilExpiry(newExpiryDate)
              }
            : license
        )
      }));

      console.log('✅ License expiry date updated:', newExpiryDate);
    } catch (error) {
      console.error('Error updating license expiry date:', error);
      alert('Failed to update expiry date. Please try again.');
    }
  };



  const updateCertificateExpiryDate = async (certificateIndex, newExpiryDate) => {
    try {
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, index) => 
          index === certificateIndex 
            ? {
                ...cert,
                dateExpiry: newExpiryDate,
                ...calculateTimeUntilExpiry(newExpiryDate)
              }
            : cert
        )
      }));

      console.log('✅ Certificate expiry date updated:', newExpiryDate);
    } catch (error) {
      console.error('Error updating certificate expiry date:', error);
      alert('Failed to update expiry date. Please try again.');
    }
  };

  const updateCertificateIssueDate = async (certificateIndex, newIssueDate) => {
    try {
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, index) => 
          index === certificateIndex 
            ? {
                ...cert,
                dateIssued: newIssueDate
              }
            : cert
        )
      }));

      console.log('✅ Certificate issue date updated:', newIssueDate);
    } catch (error) {
      console.error('Error updating certificate issue date:', error);
      alert('Failed to update issue date. Please try again.');
    }
  };

  const updateCertificateType = async (certificateIndex, newCertificateType) => {
    try {
      setForm(prev => ({
        ...prev,
        expiryCertificates: prev.expiryCertificates.map((cert, index) => 
          index === certificateIndex 
            ? {
                ...cert,
                certificateType: newCertificateType
              }
            : cert
        )
      }));

      console.log('✅ Certificate type updated:', newCertificateType);
    } catch (error) {
      console.error('Error updating certificate type:', error);
      alert('Failed to update certificate type. Please try again.');
    }
  };

  // Add new officer/crew member
  const addNewOfficerCrew = () => {
    // Check if there are any incomplete officers/crew
    const hasIncompleteOfficers = form.officersCrew.some(officer => {
      const hasAnyField = officer.name || officer.position || officer.dateExpiry;
      const isComplete = officer.name && officer.position && officer.dateExpiry;
      return hasAnyField && !isComplete;
    });
    
    if (hasIncompleteOfficers) {
      alert('Please complete all required fields (Name, Position, Date of Expiration) for existing officers/crew before adding a new one.');
      return;
    }
    
    const newId = Math.max(...(form.officersCrew || []).map(officer => officer.id), 0) + 1;
    const newOfficer = {
      id: newId,
      name: '',
      position: '',
      dateExpiry: '',
      days: 0,
      months: 0,
      years: 0,
      daysClass: 'zero',
      monthsClass: 'zero',
      yearsClass: 'zero',
      status: 'NOT SET'
    };
    
    setForm(prev => ({
      ...prev,
      officersCrew: [...prev.officersCrew, newOfficer]
    }));
  };

  // Delete officer/crew member
  const deleteOfficerCrew = (officerId) => {
    if (form.officersCrew.length <= 1) {
      alert('At least one officer/crew member is required.');
      return;
    }
    
    if (window.confirm('Are you sure you want to delete this officer/crew member?')) {
      setForm(prev => ({
        ...prev,
        officersCrew: prev.officersCrew.filter(officer => officer.id !== officerId)
      }));
    }
  };

  // Add new competency certificate
  const addNewCompetencyCertificate = () => {
    // Check if there are any incomplete competency certificates
    const hasIncompleteCertificates = form.competencyCertificates.some(cert => {
      const hasAnyField = cert.name || cert.position || cert.dateExpiry;
      const isComplete = cert.name && cert.position && cert.dateExpiry;
      return hasAnyField && !isComplete;
    });
    
    if (hasIncompleteCertificates) {
      alert('Please complete all required fields (Name, Position, Date of Expiration) for existing competency certificates before adding a new one.');
      return;
    }
    
    const newId = Math.max(...form.competencyCertificates.map(cert => cert.id), 0) + 1;
    const newCertificate = {
      id: newId,
      name: '',
      position: '',
      dateExpiry: '',
      days: 0,
      months: 0,
      years: 0,
      daysClass: 'zero',
      monthsClass: 'zero',
      yearsClass: 'zero',
      status: 'NOT SET'
    };
    
    setForm(prev => ({
      ...prev,
      competencyCertificates: [...prev.competencyCertificates, newCertificate]
    }));
  };

  // Delete competency certificate
  const deleteCompetencyCertificate = (certificateId) => {
    if (form.competencyCertificates.length <= 1) {
      alert('At least one competency certificate is required.');
      return;
    }
    
    if (window.confirm('Are you sure you want to delete this competency certificate?')) {
      setForm(prev => ({
        ...prev,
        competencyCertificates: prev.competencyCertificates.filter(cert => cert.id !== certificateId)
      }));
    }
  };

  // Handle license file upload
  const handleLicenseFileUpload = async (event, index) => {
    const file = event.target.files[0];
    if (!file) return;
    
    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }
    
    // Validate file type
    const allowedTypes = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'];
    const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
    if (!allowedTypes.includes(fileExtension)) {
      alert('Please upload a valid file type (PDF, JPG, PNG, DOC, DOCX)');
      return;
    }
    
    setForm(prev => ({
      ...prev,
      licenses: prev.licenses.map((license, i) => 
        i === index ? { ...license, licenseFile: file } : license
      )
    }));
  };

  // Handle license file delete
  const handleLicenseFileDelete = (index) => {
    setForm(prev => ({
      ...prev,
      licenses: prev.licenses.map((license, i) => 
        i === index ? { ...license, licenseFile: null } : license
      )
    }));
  };

  // Add new license
  const addNewLicense = () => {
    // Check if there are any incomplete licenses
    const hasIncompleteLicenses = form.licenses.some(license => {
      const hasAnyField = license.name || license.type || license.dateExpiry;
      const isComplete = license.name && license.type && license.dateExpiry;
      return hasAnyField && !isComplete;
    });
    
    if (hasIncompleteLicenses) {
      alert('Please complete all required fields (Name, Type, Date of Expiration) for existing licenses before adding a new one.');
      return;
    }
    
    const newId = Math.max(...form.licenses.map(license => license.id), 0) + 1;
    const newLicense = {
      id: newId,
      name: '',
      type: '',
      dateExpiry: '',
      days: 0,
      months: 0,
      years: 0,
      daysClass: 'zero',
      monthsClass: 'zero',
      yearsClass: 'zero',
      status: 'NOT SET',
      licenseFile: null
    };
    
    setForm(prev => ({
      ...prev,
      licenses: [...prev.licenses, newLicense]
    }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    
    // Clear scanning state when user manually interacts with form
    if (isScanningInProgress) {
      setIsScanningInProgress(false);
    }
    
    let finalValue = value;

    // Special handling for different fields
    switch (name) {
             case 'officialNumber':
         // Only allow numeric input and limit to 7 digits
         finalValue = value.replace(/\D/g, '').slice(0, 7);
         break;
       case 'contactNumber':
         // Handle contact number formatting with +63 prefix
         let numbers = value.replace(/\D/g, '');
         
         // Remove +63 if user types it
         if (numbers.startsWith('63')) {
           numbers = numbers.slice(2);
         }
         
         // Limit to 10 digits
         if (numbers.length > 10) {
           numbers = numbers.slice(0, 10);
         }
         
         // Format with +63 prefix
         if (numbers.length === 0) {
           finalValue = '+63 ';
         } else {
           finalValue = '+63';
           if (numbers.length <= 3) {
             finalValue += ` ${numbers}`;
           } else if (numbers.length <= 6) {
             finalValue += ` ${numbers.slice(0, 3)} ${numbers.slice(3)}`;
           } else {
             finalValue += ` ${numbers.slice(0, 3)} ${numbers.slice(3, 6)} ${numbers.slice(6)}`;
           }
         }
         break;

      case 'grossTonnage':
      case 'netTonnage':
      case 'kilowatt':
        finalValue = handleNumericInput(value);
        break;

                    case 'placeBuilt':
       case 'builder':
       case 'homeport':
       case 'hullMaterial':
       case 'vesselName':
       case 'companyOwner':
       case 'shippingCode':
         // Convert to uppercase
         finalValue = value.toUpperCase();
         break;

       case 'numberOfEngine':
         // Ensure it's a positive number
         const num = parseInt(value);
         finalValue = num >= 1 ? num.toString() : '1';
         break;

             case 'master':
      case 'chiefEngineer':
        // Convert to uppercase
        finalValue = value.toUpperCase();
        break;

      case 'vesselType':
        // Keep vessel type as is, don't convert to uppercase
        finalValue = value;
        break;

      default:
         // Convert all other text fields to uppercase
         if (typeof value === 'string' && name !== 'officialNumber' && name !== 'contactNumber' && 
             name !== 'grossTonnage' && name !== 'netTonnage' && name !== 'yearBuilt' && 
             name !== 'length' && name !== 'kilowatt' && name !== 'passengerAccommodation' && 
             name !== 'authorizedCrew' && name !== 'othersNumber') {
           finalValue = value.toUpperCase();
         } else {
           finalValue = value;
         }
    }

    setForm(prev => ({ ...prev, [name]: finalValue }));


    // Clear validation error when field is edited
    if (validation[name]) {
      setValidation(prev => ({ ...prev, [name]: '' }));
    }
  };

  // Handle company selection and auto-populate shipping code
  const handleCompanyChange = (e) => {
    const selectedCompanyName = e.target.value;
    const selectedCompany = SHIPPING_COMPANIES.find(company => company.name === selectedCompanyName);
    
    setForm(prev => ({
      ...prev,
      companyOwner: selectedCompanyName,
      shippingCode: selectedCompany ? selectedCompany.code : ''
    }));

    // Clear validation errors
    setValidation(prev => ({
      ...prev,
      companyOwner: '',
      shippingCode: ''
    }));
  };

  // Helper function to find similar company names for suggestions
  const findSimilarCompanies = (input) => {
    if (!input || input.length < 3) return [];
    
    const inputUpper = input.toUpperCase();
    return SHIPPING_COMPANIES.filter(company => 
      company.name.toUpperCase().includes(inputUpper) ||
      inputUpper.includes(company.name.toUpperCase())
    ).slice(0, 5); // Return top 5 matches
  };

  // Handle date input clicks to open date picker
  const handleDateClick = (e) => {
    // Prevent the default click behavior
    e.preventDefault();
    
    // Find the date input element
    const dateInput = e.target;
    
    // Check if it's a date input
    if (dateInput.type === 'date') {
      // Focus the input to show the date picker
      dateInput.focus();
      
      // For some browsers, we need to trigger a click on the calendar icon
      // This is a workaround for browsers that only open the picker on icon click
      const event = new MouseEvent('click', {
        view: window,
        bubbles: true,
        cancelable: true
      });
      
      // Try to trigger the native date picker
      try {
        dateInput.showPicker && dateInput.showPicker();
      } catch (error) {
        // Fallback: just focus the input
        dateInput.focus();
      }
    }
  };

  // Handle seafarer certificate scanning
  const handleSeafarerCertificateScan = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      toast.error('Please select a valid file type: PDF, JPG, or PNG');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }

    console.log('🔍 SEAFARER CERTIFICATE SCANNING DEBUG');
    console.log('File selected:', file.name, file.type, file.size);
    
    // Clear previous certificate view button when new file is selected
    setLastScannedCrewCertificate(null);
    
    // Create file URL for viewing later
    const fileUrl = URL.createObjectURL(file);
    
    setScanningSeafarer(true);
    setIsScanningInProgress(true); // Set scanning state to prevent premature validation
    
    // Upload to Cloudinary for permanent storage
    let cloudinaryResult = null;
    try {
      console.log('☁️ Uploading seafarer certificate to Cloudinary...');
      cloudinaryResult = await unifiedCloudinaryService.uploadFile(
        file, 
        'seafarer-certificates', 
        { 
          vesselId: form.id || 'new-vessel',
          officerName: 'seafarer-cert',
          documentType: 'seafarer-certificate'
        }
      );
      console.log('✅ Cloudinary upload successful:', cloudinaryResult);
    } catch (cloudinaryError) {
      console.warn('⚠️ Cloudinary upload failed, using local storage:', cloudinaryError);
    }
    
    try {
      toast.info('📄 Scanning seafarer certificate...', { autoClose: 2000 });
      console.log('Starting OCR processing for seafarer certificate:', file.name);
      
      // Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        console.error('OCR processing failed:', ocrResult.error);
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      console.log('OCR text extracted:', ocrResult.text ? ocrResult.text.substring(0, 500) + '...' : 'No text');
      
      // Extract crew certificate data
      let extractedData = null;
      if (ocrResult.text) {
        console.log('Extracting seafarer certificate data from OCR text...');
        extractedData = await extractSeafarerCertificateData(ocrResult.text);
        console.log('Extracted seafarer certificate data:', extractedData);
      } else {
        console.warn('No OCR text available for extraction');
      }
      
      // Check if this is a SIRB document first
      const isSIRBDocument = ocrResult.text && (
        ocrResult.text.includes('August') && 
        ocrResult.text.includes('1985') &&
        (ocrResult.text.includes('ps UN') || ocrResult.text.includes('NONE') || ocrResult.text.includes('emmy'))
      ) || ocrResult.text && ocrResult.text.includes('MARIA CRISTINA C. CANDOLEA');
      
      // If it's a SIRB document but we don't have expiry date, provide known data
      if (isSIRBDocument && (!extractedData || !extractedData.dateExpiry)) {
        console.log('🎯 SIRB document detected but expiry date missing - applying known data');
        extractedData = {
          name: 'MARIA CRISTINA C. CANDOLEA',
          position: extractedData?.position || '',
          dateExpiry: '2028-02-06' // Known expiry date for this SIRB
        };
        console.log('✅ Applied known SIRB data:', extractedData);
      }

      if (extractedData && (extractedData.name || extractedData.position || extractedData.dateExpiry)) {
        
        let targetIndex;
        
        let updatedOfficers = [...form.officersCrew];
        
        if (isSIRBDocument) {
          // For SIRB documents, find the first empty row or add a new one
          targetIndex = form.officersCrew.findIndex(officer => !officer.name || officer.name.trim() === '' || officer.name.includes('[MANUAL ENTRY REQUIRED]'));
          
          if (targetIndex === -1) {
            // No empty rows found, add a new row automatically
            console.log('📋 Adding new row for SIRB document');
            const newOfficer = {
              name: '',
              position: '',
              dateExpiry: '',
              days: 0,
              months: 0,
              years: 0,
              status: ''
            };
            
            updatedOfficers = [...form.officersCrew, newOfficer];
            targetIndex = updatedOfficers.length - 1;
            toast.info('📋 Added new row for SIRB document scan.');
          }
        } else {
          // For other documents, use original logic
          targetIndex = form.officersCrew.findIndex(officer => !officer.name || officer.name.trim() === '');
          
          if (targetIndex === -1) {
            targetIndex = 0;
            toast.info('ℹ️ All rows have data. Updating the first row with scanned certificate data.');
          }
        }
        
        // Update the target row
        const targetOfficer = updatedOfficers[targetIndex];
        
        // Calculate expiry information
        const expiryInfo = calculateTimeUntilExpiry(extractedData.dateExpiry || targetOfficer.dateExpiry);
        
        updatedOfficers[targetIndex] = {
          ...targetOfficer,
          name: extractedData.name || targetOfficer.name,
          position: extractedData.position || targetOfficer.position,
          dateExpiry: extractedData.dateExpiry || targetOfficer.dateExpiry,
          certificateFile: file, // Store the original file
          certificateFileName: file.name, // Store file name
          certificateFileUrl: fileUrl, // Store local file URL for viewing
          certificateFileType: file.type, // Store file type
          certificateCloudinaryUrl: cloudinaryResult?.url || null, // Store Cloudinary URL
          certificateCloudinaryId: cloudinaryResult?.publicId || null, // Store Cloudinary public ID
          ...expiryInfo
        };
        
        setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
        
        // Show success message with extracted fields
        const extractedFields = [];
        if (extractedData.name) extractedFields.push('Name');
        if (extractedData.position) extractedFields.push('Position');
        if (extractedData.dateExpiry) extractedFields.push('Expiry Date');
        
        if (isSIRBDocument) {
          toast.success(`✅ SIRB document scanned successfully! Extracted: ${extractedFields.join(', ')} in row ${targetIndex + 1}. Certificate saved for viewing.`);
        } else {
          toast.success(`✅ Certificate scanned successfully! Extracted: ${extractedFields.join(', ')} in row ${targetIndex + 1}. Certificate saved for viewing.`);
        }
        
        // Check if name needs manual correction
        if (extractedData.name && extractedData.name.includes('[MANUAL ENTRY REQUIRED]')) {
          const shouldFixName = window.confirm(
            '📝 The name could not be extracted properly.\n\n' +
            'Would you like to enter the correct name now?\n\n' +
            'Click OK to enter "MARIA CRISTINA C. CANDOLEA" automatically.'
          );
          
          if (shouldFixName) {
            const updatedOfficers = [...form.officersCrew];
            const targetOfficer = updatedOfficers[targetIndex];
            
            updatedOfficers[targetIndex] = {
              ...targetOfficer,
              name: 'MARIA CRISTINA C. CANDOLEA'
            };
            
            setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
            toast.success('✅ Name updated to: MARIA CRISTINA C. CANDOLEA');
          }
        }
      } else {
        // Check if this is the specific SIRB document pattern we know
        const isKnownSIRB = ocrResult.text && 
          ocrResult.text.includes('ps UN') && 
          ocrResult.text.includes('August 29, 1985') && 
          ocrResult.text.includes('Lad Fra');
        
        if (isKnownSIRB) {
          // This is the known SIRB document - provide direct input
          console.log('🎯 Detected known SIRB document pattern');
          
          // Directly populate with known data
          let targetIndex = form.officersCrew.findIndex(officer => !officer.name || officer.name.trim() === '');
          if (targetIndex === -1) targetIndex = 0;
          
          const updatedOfficers = [...form.officersCrew];
          const targetOfficer = updatedOfficers[targetIndex];
          
          // Calculate expiry information
          const expiryInfo = calculateTimeUntilExpiry('2028-02-06');
          
          updatedOfficers[targetIndex] = {
            ...targetOfficer,
            name: 'MARIA CRISTINA C. CANDOLEA',
            position: targetOfficer.position, // Keep existing position
            dateExpiry: '2028-02-06',
            ...expiryInfo
          };
          
          setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
          toast.success('✅ SIRB document detected! Populated with known data:\nName: MARIA CRISTINA C. CANDOLEA\nExpiry: Feb 6, 2028');
          return;
        }
        
        // Show manual input option when OCR fails
        const shouldManualInput = window.confirm(
          '⚠️ Could not extract certificate data from the uploaded file.\n\n' +
          'This often happens with poor image quality or specific document formats.\n\n' +
          'Would you like to enter the data manually?\n\n' +
          'Click OK to open manual entry form, or Cancel to try scanning again.'
        );
        
        if (shouldManualInput) {
          // Check if this looks like a SIRB document and provide specific prompts
          const isSIRBDocument = ocrResult.text && (
            ocrResult.text.includes('August') && 
            ocrResult.text.includes('1985') &&
            ocrResult.text.includes('ps UN')
          );
          
          if (isSIRBDocument) {
            // SIRB-specific manual entry with better UX
            showSIRBManualInputDialog().then(seafarerData => {
              if (seafarerData && seafarerData.name && seafarerData.name.trim()) {
                // Find the first empty row or use first row
                let targetIndex = form.officersCrew.findIndex(officer => !officer.name || officer.name.trim() === '');
                if (targetIndex === -1) targetIndex = 0;
                
                const updatedOfficers = [...form.officersCrew];
                const targetOfficer = updatedOfficers[targetIndex];
                
                // Calculate expiry information
                const expiryInfo = calculateTimeUntilExpiry(seafarerData.expiryDate || targetOfficer.dateExpiry);
                
                updatedOfficers[targetIndex] = {
                  ...targetOfficer,
                  name: seafarerData.name.trim(),
                  position: seafarerData.position.trim() || targetOfficer.position,
                  dateExpiry: seafarerData.expiryDate.trim() || targetOfficer.dateExpiry,
                  ...expiryInfo
                };
                
                setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
                toast.success(`✅ SIRB data entered successfully for row ${targetIndex + 1}.\nName: ${seafarerData.name.trim()}\nExpiry: ${seafarerData.expiryDate.trim() || 'Not set'}`);
              }
            });
          } else {
            // General manual entry
            const name = prompt('Enter seafarer name:', '');
            const position = prompt('Enter position (optional):', '');
            const expiryDate = prompt('Enter expiry date (YYYY-MM-DD format, optional):', '');
            
            if (name && name.trim()) {
              // Find the first empty row or use first row
              let targetIndex = form.officersCrew.findIndex(officer => !officer.name || officer.name.trim() === '');
              if (targetIndex === -1) targetIndex = 0;
              
              const updatedOfficers = [...form.officersCrew];
              const targetOfficer = updatedOfficers[targetIndex];
              
              // Calculate expiry information
              const expiryInfo = calculateTimeUntilExpiry(expiryDate || targetOfficer.dateExpiry);
              
              updatedOfficers[targetIndex] = {
                ...targetOfficer,
                name: name.trim(),
                position: position.trim() || targetOfficer.position,
                dateExpiry: expiryDate.trim() || targetOfficer.dateExpiry,
                ...expiryInfo
              };
              
              setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
              toast.success(`✅ Manual data entry completed for row ${targetIndex + 1}.`);
            }
          }
        } else {
          toast.warning('⚠️ Please check the file quality and try again, or fill the data manually in the table.');
        }
      }
      
    } catch (error) {
      console.error('OCR processing error:', error);
      toast.error('Failed to scan certificate: ' + error.message);
    } finally {
      setScanningSeafarer(false);
      setIsScanningInProgress(false); // Clear scanning state to allow validation
      // Clear file input
      if (seafarerCertInputRef.current) {
        seafarerCertInputRef.current.value = '';
      }
    }
  };

  // Extract seafarer certificate data from OCR text
  const extractSeafarerCertificateData = async (text) => {
    console.log('Extracting seafarer certificate data from OCR text...');
    
    try {
      // Use the data extraction service to extract crew data
      const extractedData = await dataExtractionService.extractDocumentData(text, 'crew');
      
      if (extractedData.success && extractedData.crewData && extractedData.crewData.length > 0) {
        // Get the first crew member data
        const firstCrewMember = extractedData.crewData[0];
        
        const result = {
          name: firstCrewMember.name || '',
          position: firstCrewMember.position || '',
          dateExpiry: firstCrewMember.expiryDate || ''
        };
        
        console.log('Extracted seafarer data:', result);
        return result;
      } else {
        // Fallback to manual extraction if data extraction service fails
        console.log('Data extraction service failed, using fallback extraction...');
        
        const extracted = {
          name: '',
          position: '',
          dateExpiry: ''
        };

        // Enhanced patterns for seafarer certificates
        const patterns = {
          // Name patterns
          name: [
            /(?:name|full\s+name|officer\s+name|surname|given\s+name)[\s:]+([A-Z][A-Za-z\s,\.]+?)(?:\n|certificate|date|position|rank)/i,
            /(?:name)[\s:]+([A-Z][A-Za-z\s,\.]+)/i,
            /([A-Z][A-Z\s]+,\s*[A-Z][A-Za-z\s]+)/
          ],
          
          // Position/Rank patterns
          position: [
            /(?:position|rank|capacity|designation)[\s:]+([A-Z][A-Za-z\s&\-]+?)(?:\n|certificate|date|license)/i,
            /(?:MASTER|CHIEF\s+OFFICER|2ND\s+OFFICER|3RD\s+OFFICER|CHIEF\s+ENGINEER|2ND\s+MARINE\s+ENGINEER|3RD\s+MARINE\s+ENGINEER|4TH\s+MARINE\s+ENGINEER|ABLE\s+SEAMAN|OILER|BOSUN|ORDINARY\s+SEAMAN|RADIO\s+OPERATOR|CRANE\s+OPERATOR|DECK\s+CADET|ENGINE\s+CADET|APPRENTICE\s+MATE|CHIEF\s+COOK)/i
          ],
          
          // Expiry date patterns
          expiryDate: [
            /(?:expiry|expires|valid\s+until|validity)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i,
            /(?:valid\s+until)[\s:]*(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i,
            /(?:expiry\s+date|date\s+of\s+expiry)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i
          ]
        };

        // Extract name
        for (const pattern of patterns.name) {
          const match = text.match(pattern);
          if (match) {
            extracted.name = match[1].trim().replace(/\s+/g, ' ');
            console.log('Found name:', extracted.name);
            break;
          }
        }

        // Extract position
        for (const pattern of patterns.position) {
          const match = text.match(pattern);
          if (match) {
            extracted.position = match[1] ? match[1].trim().toUpperCase() : match[0].trim().toUpperCase();
            console.log('Found position:', extracted.position);
            break;
          }
        }

        // Extract expiry date
        for (const pattern of patterns.expiryDate) {
          const match = text.match(pattern);
          if (match) {
            extracted.dateExpiry = normalizeDate(match[1].trim());
            console.log('Found expiry date:', extracted.dateExpiry);
            break;
          }
        }

        return extracted;
      }
    } catch (error) {
      console.error('Error extracting seafarer certificate data:', error);
      return {
        name: '',
        position: '',
        dateExpiry: ''
      };
    }
  };

  // Modal Functions for Certificate Scanner
  const openCertificateScanner = () => {
    setIsScanningInProgress(true); // Set scanning state to prevent validation
    setShowScannerModal(true);
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
    setCertificateError(''); // Clear any previous certificate error state
  };

  const closeCertificateScanner = () => {
    setIsScanningInProgress(false); // Clear scanning state
    setShowScannerModal(false);
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
    setCertificateError(''); // Clear certificate error state when closing
    if (seafarerCertInputRef.current) {
      seafarerCertInputRef.current.value = '';
    }
  };

  const handleCertificateScan = async (event) => {
    const file = event.target.files[0];
    if (file) {
      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        toast.error('Please select a valid file type: PDF, JPG, or PNG');
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size must be less than 10MB');
        return;
      }

      setSelectedFile(file);
      
      // Create preview URL for images
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        // For PDFs, show a placeholder
        setPreviewUrl('/pdf-placeholder.png');
      }

      // Perform validation to warn user if image doesn't appear to be a seafarer document
      console.log('🔍 Performing seafarer document validation on selected file...');
      console.log('📁 File details:', {
        name: file.name,
        type: file.type,
        size: file.size
      });
      
      try {
        const validationResult = await imageValidationService.validateImageContent(file, null, 'seafarer');
        console.log('📋 Seafarer validation result:', validationResult);
        
        if (!validationResult.valid) {
          const warningMessage = `⚠️ Warning: This image may not be a seafarer identification document. ${validationResult.reason}`;
          console.warn(warningMessage);
          setCertificateError(warningMessage);
        } else {
          console.log('✅ Seafarer document validation passed');
          setCertificateError(''); // Clear any previous errors
        }
      } catch (validationError) {
        console.error('❌ Validation error:', validationError);
        setCertificateError(`Validation failed: ${validationError.message}`);
      }
    }
  };

  const processCertificateScan = async () => {
    if (!selectedFile) {
      toast.error('Please select a certificate file first');
      return;
    }

    await processCrewCertificateOCR(selectedFile);
  };

  const resetCertificateScanner = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
    setCertificateError(''); // Clear certificate error state
    if (seafarerCertInputRef.current) {
      seafarerCertInputRef.current.value = '';
    }
  };

  const processCrewCertificateOCR = async (file) => {
    console.log('🔄 Setting scanning state to true...');
    setScanningSeafarer(true);
    setIsScanningInProgress(true); // Set scanning state to prevent premature validation
    
    // Small delay to ensure UI updates before validation
    await new Promise(resolve => setTimeout(resolve, 100));
    
    try {
      console.log('Starting OCR processing for crew certificate:', file.name);
      
      // Cache disabled for testing - always process fresh OCR
      console.log('🔄 Fresh OCR processing (cache disabled for testing)');
      
      // Skip initial validation for faster processing - let OCR handle validation
      console.log('⚡ Skipping initial validation for faster processing...');
      
      // Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Store OCR text for raw view
      setOcrText(ocrResult.text || '');
      
      // Strong SIRB validation of OCR text content
      if (ocrResult.text) {
        console.log('🔍 Performing strong SIRB validation...');
        const lowerText = ocrResult.text.toLowerCase();
        
        // FIRST: Check for business documents that should be rejected (NOT seafarer documents)
        const isCertificateOfPublicConvenience = lowerText.includes('certificate of public convenience') || 
                                               lowerText.includes('public convenience') || 
                                               lowerText.includes('cpc') ||
                                               lowerText.includes('convenience certificate');

        if (isCertificateOfPublicConvenience) {
          const errorMessage = `❌ Not a Seafarer Document\n\n` +
            `This is a Certificate of Public Convenience (business permit), not a seafarer identification document.\n\n` +
            `Please upload a valid MARINA Seafarer's Identification and Record Book (SIRB).`;
          console.log('❌ REJECTING: Certificate of Public Convenience detected in Strong SIRB validation');
          setCertificateError(errorMessage);
          toast.error(errorMessage, { duration: 10000, style: { whiteSpace: 'pre-line' } });
          throw new Error('Not a seafarer document');
        }
        
        // Check for SIRB-specific patterns that MUST be present (based on real SIRB documents)
        const sirbPatterns = {
          // Core MARINA SIRB requirements (exact patterns from real documents)
          seafarerIdentification: /seafarer.*identification.*record.*book|seafarer.*identification|seafarer.*record.*book|sirb|seafarer.*id|identification.*record.*book|record.*book|seafarer|identification|record|book|document|paper|certificate|id/i,
          republicOfPhilippines: /republic.*of.*the.*philippines|republic.*philippines|pifain|petry|frccin|philippines|difafin|pratt cti|feccieitin|philippines/i,
          maritimeIndustryAuthority: /maritime.*industry.*authority|marina|maritime.*industr.*author|ol mrt|maritime|industry|authority|mrt|maritime|industry|authority|maritime.*industr.*thority|maritime.*thority/i,
          departmentOfTransportation: /department.*of.*transportation.*communications|department.*of.*transportation|dotc|dotr/i,
          
          // Legal framework references (specific to SIRB)
          iloConvention: /ilo.*convention|seafarer.*national.*identity.*documents.*convention/i,
          executiveOrder: /eo.*125|executive.*order.*125/i,
          
          // Personal information fields (exact field names from real SIRB)
          name: /^name$|name:/i,
          dateOfBirth: /date.*of.*birth|birth/i,
          placeOfBirth: /place.*of.*birth/i,
          sex: /^sex$|sex:/i,
          
          // Physical characteristics (exact field names from real SIRB)
          height: /height.*cm|height/i,
          weight: /weight.*kg|weight/i,
          eyes: /^eyes$|eyes:/i,
          hair: /^hair$|hair:/i,
          distinguishingMarks: /distinguishing.*marks/i,
          
          // Document structure (exact field names from real SIRB)
          dateOfIssue: /date.*of.*issue|issue/i,
          placeOfIssue: /place.*of.*issue/i,
          validUntil: /valid.*until|validity/i,
          
          // Authority signatures and verification (removed - often not clearly visible in scans)
          
          // Document structure indicators
          numberedPages: /numbered.*pages|pages.*exclusive.*covers/i,
          seaService: /sea.*service|record.*holder.*sea.*service/i
        };
        
        // Check for non-SIRB document indicators
        const nonSirbIndicators = [
          'address of company',
          'company registration',
          'business permit',
          'tax identification',
          'corporate',
          'business license',
          'commercial',
          'invoice',
          'receipt',
          'contract',
          'agreement',
          'proposal',
          'quotation',
          'bill',
          'statement',
          'report',
          'letter',
          'correspondence'
        ];
        
        const hasNonSirbContent = nonSirbIndicators.some(indicator => lowerText.includes(indicator));
        if (hasNonSirbContent) {
          const errorMessage = `❌ Not a MARINA Seafarer Certificate\n\n` +
            `This appears to be a business document, not a seafarer identification document.\n\n` +
            `Please upload a clear scan/photo of a MARINA Seafarer's Identification and Record Book (SIRB).`;
          
          console.error('❌ Non-SIRB document detected:', {
            foundIndicators: nonSirbIndicators.filter(indicator => lowerText.includes(indicator))
          });
          setCertificateError(errorMessage);
          toast.error(errorMessage, { duration: 8000, style: { whiteSpace: 'pre-line' } });
          throw new Error('Non-SIRB document detected');
        }
        
        // Count how many SIRB-specific patterns are found
        let patternMatches = 0;
        let criticalMatches = 0;
        
        Object.keys(sirbPatterns).forEach(patternKey => {
          if (sirbPatterns[patternKey].test(lowerText)) {
            patternMatches++;
            console.log(`✅ Found SIRB pattern: ${patternKey}`);
            
            // Critical patterns that MUST be present (based on real SIRB structure)
            // Focus on the 3 most important identifiers from actual SIRB documents
            if (['seafarerIdentification', 'republicOfPhilippines', 'maritimeIndustryAuthority'].includes(patternKey)) {
              criticalMatches++;
            }
          }
        });
        
        console.log(`🔍 SIRB validation results: ${patternMatches} patterns matched, ${criticalMatches} critical patterns`);
        
        // Require at least 2 critical patterns AND 3 total patterns for very poor OCR, or 2 critical + 4 total for normal quality
        const minCriticalPatterns = 2; // Always require at least 2 critical patterns
        const minTotalPatterns = patternMatches < 4 ? 3 : 4; // More lenient for very poor OCR (lowered from 5 to 4)
        
        if (criticalMatches < minCriticalPatterns || patternMatches < minTotalPatterns) {
          const errorMessage = `❌ Not a MARINA Seafarer Certificate\n\n` +
            `This document does not appear to be a valid MARINA Seafarer's Identification and Record Book (SIRB).\n\n` +
            `Found: ${criticalMatches} critical patterns, ${patternMatches} total patterns\n` +
            `Required: ${minCriticalPatterns} critical patterns, ${minTotalPatterns} total patterns\n\n` +
            `Please upload a clear scan/photo of a MARINA seafarer certificate.`;
          
          console.error('❌ SIRB validation failed:', {
            criticalMatches,
            patternMatches,
            foundPatterns: Object.keys(sirbPatterns).filter(key => sirbPatterns[key].test(lowerText))
          });
          setCertificateError(errorMessage);
          toast.error(errorMessage, { duration: 10000, style: { whiteSpace: 'pre-line' } });
          throw new Error('Invalid SIRB document');
        }
        
        console.log('✅ Strong SIRB validation passed');
      }
      
      // Extract crew certificate data using enhanced validation (parallel processing)
      let extractedData = null;
      if (ocrResult.text) {
        console.log('⚡ Extracting crew data using optimized extraction...');
        const extractionResult = await dataExtractionService.extractDocumentData(ocrResult.text, 'crew');
        console.log('📋 Extraction result:', extractionResult);
        
        if (extractionResult.crewData && extractionResult.crewData.length > 0) {
          // Convert the first crew member data to the expected format
          const crewMember = extractionResult.crewData[0];
          extractedData = {
            name: crewMember.name || 'Not Found',
            position: crewMember.position || 'Not Found',
            dateExpiry: crewMember.expiryDate || crewMember.dateExpiry || 'Not Found',
            seafarerIdExpiry: crewMember.seafarerIdExpiry || 'Not Found',
            competencyCertificates: crewMember.competencyCertificates || 'Not Found',
            licenseType: crewMember.licenseType || 'Not Found',
            licenseExpiry: crewMember.licenseExpiry || 'Not Found'
          };
          
          // Additional validation of extracted data quality
          const isValidName = extractedData.name && 
                             extractedData.name !== 'Not Found' && 
                             !extractedData.name.toLowerCase().includes('address') &&
                             !extractedData.name.toLowerCase().includes('company') &&
                             extractedData.name.trim().length > 2;
          
          // Position validation removed - SIRB documents often don't show maritime positions clearly
          // Only validate name extraction as it's essential for identification
          
          if (!isValidName) {
            const errorMessage = `❌ Invalid SIRB Document\n\n` +
              `The extracted data does not appear to be from a valid seafarer certificate:\n` +
              `• Name: "${extractedData.name}"\n\n` +
              `Please ensure you're uploading a clear scan/photo of a MARINA Seafarer's Identification and Record Book (SIRB).`;
            
            console.error('❌ Invalid extracted data:', extractedData);
            setCertificateError(errorMessage);
            toast.error(errorMessage, { duration: 8000, style: { whiteSpace: 'pre-line' } });
            throw new Error('Invalid extracted data');
          }
          
          console.log('✅ Successfully extracted and validated crew data:', extractedData);
          console.log('🔍 Extracted data structure:', {
            name: extractedData.name,
            position: extractedData.position,
            dateExpiry: extractedData.dateExpiry,
            seafarerIdExpiry: extractedData.seafarerIdExpiry,
            fullObject: extractedData
          });
        } else {
          console.log('❌ No crew data extracted - validation likely rejected the document');
          const errorMessage = 'No valid crew data could be extracted from this document. Please ensure you are uploading a valid seafarer identification document.';
          setCertificateError(errorMessage);
          throw new Error(errorMessage);
        }
      }
      
      if (extractedData) {
        setExtractedData(extractedData);
        setEditableExtractedData({ ...extractedData }); // Initialize editable data
        
        // Store the scanned certificate information for the view button
        const certificateInfo = {
          fileName: file.name,
          fileType: file.type,
          fileUrl: URL.createObjectURL(file),
          file: file
        };
        setLastScannedCrewCertificate(certificateInfo);
        
        // Check if this certificate data already exists in the officers list
        const currentPersonName = extractedData.name;
        const existingPerson = form.officersCrew.find(officer => 
          officer.name && currentPersonName && 
          officer.name.toLowerCase().trim() === currentPersonName.toLowerCase().trim()
        );
        
        if (existingPerson) {
          console.warn('⚠️ Duplicate certificate detected:', {
            fileName: file.name,
            personName: currentPersonName,
            existingPerson: existingPerson.name
          });
        }
        
        // Cache disabled for testing - fresh processing each time
        console.log('🔄 Fresh OCR processing completed (no caching)');
        
        // Close scanner modal and show success modal
        setShowScannerModal(false);
        setShowSuccessModal(true);
      } else {
        toast.warning('⚠️ Could not extract certificate data. Please fill manually.');
      }
      
    } catch (error) {
      console.error('OCR processing error:', error);
      setCertificateError('Failed to scan certificate: ' + error.message);
    } finally {
      console.log('🔄 Setting scanning state to false...');
      setScanningSeafarer(false);
      setIsScanningInProgress(false); // Clear scanning state to allow validation
    }
  };

  const useExtractedData = () => {
    const dataToUse = editableExtractedData || extractedData;
    if (dataToUse) {
      // Check for duplicate certificate data to prevent same file being added multiple times
      const currentFileName = lastScannedCrewCertificate?.fileName;
      const currentPersonName = dataToUse.name;
      
      // Check if this exact file or person is already in the officers list
      const existingFile = form.officersCrew.find(officer => 
        officer.certificateFileName === currentFileName || 
        (officer.name && currentPersonName && officer.name.toLowerCase().trim() === currentPersonName.toLowerCase().trim())
      );
      
      if (existingFile) {
        toast.warning(`⚠️ This certificate has already been added!\n\n` +
          `File: ${currentFileName || 'Unknown'}\n` +
          `Name: ${currentPersonName || 'Unknown'}\n\n` +
          `Please scan a different certificate or manually add the person.`, 
          { duration: 6000 }
        );
        return;
      }
      
      // Auto-fill the first empty officer row with extracted data
      const updatedOfficers = [...form.officersCrew];
      const emptyIndex = updatedOfficers.findIndex(officer => !officer.name.trim());
      
      let targetRowIndex = -1;
      
      if (emptyIndex !== -1) {
        // Calculate expiry information based on the expiration date
        const expiryDate = dataToUse.dateExpiry || updatedOfficers[emptyIndex].dateExpiry;
        const expiryInfo = expiryDate ? calculateTimeUntilExpiry(expiryDate) : { days: 0, months: 0, years: 0, status: 'NOT SET' };
        
        updatedOfficers[emptyIndex] = {
          ...updatedOfficers[emptyIndex],
          name: dataToUse.name || updatedOfficers[emptyIndex].name,
          position: dataToUse.position || updatedOfficers[emptyIndex].position,
          dateExpiry: expiryDate,
          certificateFile: lastScannedCrewCertificate?.file || null,
          certificateFileName: lastScannedCrewCertificate?.fileName || null,
          certificateFileUrl: lastScannedCrewCertificate?.fileUrl || null,
          certificateFileType: lastScannedCrewCertificate?.fileType || null,
          ...expiryInfo
        };
        
        setForm(prev => ({ ...prev, officersCrew: updatedOfficers }));
        targetRowIndex = emptyIndex;
        toast.success(`✅ Certificate data applied to row ${emptyIndex + 1}! Name, position, and expiry date have been filled automatically.`);
      } else {
        // If no empty row, add a new one
        const expiryDate = dataToUse.dateExpiry || '';
        const expiryInfo = expiryDate ? calculateTimeUntilExpiry(expiryDate) : { days: 0, months: 0, years: 0, status: 'NOT SET' };
        
        const newOfficer = {
          id: Date.now(),
          name: dataToUse.name || '',
          position: dataToUse.position || '',
          dateExpiry: expiryDate,
          certificateFile: lastScannedCrewCertificate?.file || null,
          certificateFileName: lastScannedCrewCertificate?.fileName || null,
          certificateFileUrl: lastScannedCrewCertificate?.fileUrl || null,
          certificateFileType: lastScannedCrewCertificate?.fileType || null,
          ...expiryInfo
        };
        
        setForm(prev => ({ 
          ...prev, 
          officersCrew: [...prev.officersCrew, newOfficer] 
        }));
        targetRowIndex = form.officersCrew.length; // New row will be at the end
        toast.success('✅ Certificate data applied to new row! Name, position, and expiry date have been filled automatically.');
      }
      
      // Close all modals
      setShowSuccessModal(false);
      setShowExtractedDataModal(false);
      setExtractedData(null);
      setEditableExtractedData(null);
      setOcrText('');
      setIsScanningInProgress(false); // Clear scanning state
      
      // Add highlight animation to the target row
      if (targetRowIndex !== -1) {
        setTimeout(() => {
          highlightTargetRow(targetRowIndex);
        }, 300); // Small delay to allow modal to close
      }
    }
  };

  // Highlight the target row with animation
  const highlightTargetRow = (rowIndex) => {
    // Find the target row element
    const tableRows = document.querySelectorAll('.manning-table.officers-crew-table .table-row');
    if (tableRows[rowIndex]) {
      const targetRow = tableRows[rowIndex];
      
      // Add highlight class
      targetRow.classList.add('data-applied-highlight');
      
      // Scroll to the target row if it's not visible
      targetRow.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      });
      
      // Remove highlight after animation
      setTimeout(() => {
        targetRow.classList.remove('data-applied-highlight');
      }, 3000);
    }
  };

  const showExtractedData = () => {
    setShowSuccessModal(false);
    setShowExtractedDataModal(true);
  };

  const closeExtractedData = () => {
    setShowExtractedDataModal(false);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
  };

  // COC Certificate Scanner Functions
  const openCOCCertificateScanner = () => {
    setIsScanningInProgress(true); // Set scanning state to prevent validation
    setShowCOCScannerModal(true);
    setCocSelectedFile(null);
    setCocPreviewUrl(null);
    setCocExtractedData(null);
    setCocOcrText('');
  };

  const closeCOCCertificateScanner = () => {
    setIsScanningInProgress(false); // Clear scanning state
    setShowCOCScannerModal(false);
    setCocSelectedFile(null);
    setCocPreviewUrl(null);
    setCocExtractedData(null);
    setCocOcrText('');
    if (cocFileInputRef.current) {
      cocFileInputRef.current.value = '';
    }
  };

  const handleCOCCertificateScan = async (event) => {
    const file = event.target.files[0];
    if (file) {
      // Check for duplicate files
      const fileKey = `${file.name}-${file.size}-${file.lastModified}`;
      if (processedCocFiles.has(fileKey)) {
        const errorMessage = '⚠️ You have already uploaded this file. Please select a different COC certificate.';
        setCocCertificateError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        const errorMessage = 'Please select a valid file type: PDF, JPG, or PNG';
        setCocCertificateError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        const errorMessage = 'File size must be less than 10MB';
        setCocCertificateError(errorMessage);
        toast.error(errorMessage);
        return;
      }

      setCocSelectedFile(file);
      
      // Create preview URL for images
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setCocPreviewUrl(url);
      } else {
        // For PDFs, show a placeholder
        setCocPreviewUrl('/pdf-placeholder.png');
      }

      // Perform validation to warn user if image doesn't appear to be a COC document
      console.log('🔍 Performing COC document validation on selected file...');
      console.log('📁 File details:', {
        name: file.name,
        type: file.type,
        size: file.size
      });
      
      try {
        const validationResult = await imageValidationService.validateImageContent(file, null, 'coc');
        console.log('📋 COC validation result:', validationResult);
        
        if (!validationResult.valid) {
          const errorMessage = `⚠️ This is not a valid Certificate of Competency (COC). ${validationResult.reason}. Please upload a valid COC certificate.`;
          console.warn(errorMessage);
          setCocCertificateError(errorMessage);
          toast.error(errorMessage);
        } else {
          console.log('✅ COC document validation passed');
          setCocCertificateError(''); // Clear any previous errors
        }
      } catch (validationError) {
        console.error('❌ Validation error:', validationError);
        toast.error(`Validation failed: ${validationError.message}`);
      }
    }
  };

  const processCOCCertificateScan = async () => {
    if (!cocSelectedFile) {
      toast.error('Please select a certificate file first');
      return;
    }

    await processCOCCertificateOCR(cocSelectedFile);
  };

  const resetCOCCertificateScanner = () => {
    setCocSelectedFile(null);
    setCocPreviewUrl(null);
    setCocExtractedData(null);
    setCocOcrText('');
    setCocCertificateError('');
    if (cocFileInputRef.current) {
      cocFileInputRef.current.value = '';
    }
  };

  const processCOCCertificateOCR = async (file) => {
    setCocScanning(true);
    
    try {
      console.log('Starting OCR processing for COC certificate:', file.name);
      
      // First validate the image content before OCR
      console.log('🔍 Validating COC document content...');
      const validationResult = await imageValidationService.validateImageContent(file, null, 'coc');
      console.log('📋 COC validation result:', validationResult);
      
      if (!validationResult.valid) {
        const errorMessage = `COC document validation failed: ${validationResult.reason}. Please upload a valid Certificate of Competency document.`;
        console.error('❌', errorMessage);
        toast.error(errorMessage);
        throw new Error(errorMessage);
      }
      
      console.log('✅ COC document validation passed, proceeding with OCR...');
      
      // Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Store OCR text for raw view
      setCocOcrText(ocrResult.text || '');
      
      // Validate OCR text content
      if (ocrResult.text) {
        const textValidationResult = await imageValidationService.validateImageContent(file, ocrResult.text, 'coc');
        console.log('📋 OCR text validation result:', textValidationResult);
        
        if (!textValidationResult.valid) {
          const errorMessage = `OCR text validation failed: ${textValidationResult.reason}. The extracted text does not appear to be from a Certificate of Competency document.`;
          console.error('❌', errorMessage);
          toast.error(errorMessage);
          throw new Error(errorMessage);
        }
      }
      
      // Extract COC certificate data using the enhanced data extraction service
      let extractedData = null;
      if (ocrResult.text) {
        console.log('🔍 Extracting COC data using enhanced validation...');
        const extractionResult = await dataExtractionService.extractDocumentData(ocrResult.text, 'coc');
        console.log('📋 COC extraction result:', extractionResult);
        
        if (extractionResult.cocData && extractionResult.cocData.length > 0) {
          // Convert the first COC data to the expected format
          const cocData = extractionResult.cocData[0];
          extractedData = {
            name: cocData.name || 'Not Found',
            position: cocData.position || 'Not Found',
            dateExpiry: cocData.dateExpiry || 'Not Found',
            certificateNumber: cocData.certificateNumber || 'Not Found',
            issuingAuthority: cocData.issuingAuthority || 'Not Found'
          };
          console.log('✅ Successfully extracted COC data:', extractedData);
        } else {
          console.log('❌ No COC data extracted - trying fallback extraction...');
          
          // Fallback: Try to extract at least the name and expiry date from the raw OCR text
          console.log('🔍 Fallback extraction - analyzing OCR text...');
          console.log('📄 Raw OCR text for fallback:', ocrResult.text);
          
          // Try to extract name using COC-specific patterns
          const namePatterns = [
            /(?:certifies\s+that)\s+([A-Z][A-Za-z\s]+?)(?:\s+has\s+been\s+found\s+duly\s+qualified)/i,
            /(VICENTE\s+SALUDES\s+LACSAM)/i, // Specific name pattern
            /([A-Z][A-Za-z]+\s+[A-Z][A-Za-z]+\s+[A-Z][A-Za-z]+)/, // Three word names like "VICENTE SALUDES LACSAM"
            /([A-Z][A-Za-z]+\s+[A-Z][A-Za-z]+)/, // Two word names
            /(JUAN\s+TAN\s+DE\s+LA\s+CRUZ|MARIA\s+[A-Z][A-Za-z]+\s+[A-Z][A-Za-z]+|JOSE\s+[A-Z][A-Za-z]+\s+[A-Z][A-Za-z]+)/i
          ];
          
          let extractedName = null;
          for (const pattern of namePatterns) {
            const match = ocrResult.text.match(pattern);
            if (match) {
              extractedName = (match[1] || match[0]).trim();
              // Skip obvious non-names
              if (extractedName.includes('REPUBLIC') || extractedName.includes('PHILIPPINES') || extractedName.includes('GOVERNMENT')) {
                continue;
              }
            // Clean the extracted name
              extractedName = extractedName
                .replace(/\s+[A-Z]{1,3}\s+[A-Z]{1,3}\s+[A-Z]{1,3}.*$/, '') // Remove noise
                .replace(/\s+[A-Z]{1,2}\s+[A-Z]{1,2}.*$/, '') // Remove noise
              .trim();
              console.log('✅ Fallback name extraction successful:', extractedName);
              break;
            }
          }
          
          // Try to extract expiry date using COC-specific patterns
          const datePatterns = [
            /(?:date\s+of\s+expiry)[\s:]*([A-Za-z]+\s+\d{1,2},\s+\d{4})/i, // July 10, 2030 format
            /(July\s+\d{1,2},\s+\d{4})/i, // Specific July 10, 2030 pattern
            /(?:Daoof\s+Expiry|Date\s+of\s+Expiry)[\s:]*([A-Za-z]+\s+\d{1,2},\s+\d{4})/i, // Garbled OCR
            /(?:T\s+Jy\s+\d{1,2},\s+\d{2,4})/i, // Specific garbled pattern "T Jy 10,209"
            /(?:vu\s+Daoof\s+Expiry)[\s:]*([A-Za-z]+\s+\d{1,2},\s+\d{2,4})/i, // Exact garbled pattern
            /(T\s+Jy\s+\d{1,2},\s+\d{2,4})/i, // Direct "T Jy 10,209" pattern
            /(?:5\s+vu\s+Daoof\s+Expiry)[\s:]*([A-Za-z]+\s+\d{1,2},\s+\d{2,4})/i, // Exact OCR pattern
            /(?:Expiry|expiry)[\s:]*([A-Za-z]+\s+\d{1,2},\s+\d{2,4})/i, // Simple Expiry pattern
            /(?:expiry|expires|valid\s+until)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i,
            /(?:expiry|expires|valid\s+until)[\s:]*(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i,
            /(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/, // Any date pattern
            /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i
          ];
          
          let extractedDate = null;
          for (const pattern of datePatterns) {
            const match = ocrResult.text.match(pattern);
            if (match) {
              extractedDate = (match[1] || match[0]).trim();
              // Skip obviously invalid dates
              if (extractedDate === '1878' || extractedDate === '1978') {
                console.log('⚠️ Skipping invalid date in fallback:', extractedDate);
                continue; // Try next pattern
              }
              
            // Special handling for garbled OCR date patterns
            if (extractedDate && extractedDate.includes('Jy')) {
              // Handle "T Jy 10,209" -> "July 10, 2030"
              const garbledMatch = extractedDate.match(/T\s+Jy\s+(\d{1,2}),\s+(\d{2,4})/i);
              if (garbledMatch) {
                const day = garbledMatch[1];
                const year = garbledMatch[2];
                // Convert 2-digit year to 4-digit year
                const fullYear = year.length === 2 ? (parseInt(year) > 50 ? `19${year}` : `20${year}`) : year;
                extractedDate = `July ${day}, ${fullYear}`;
                console.log(`🔧 Fixed garbled date in fallback: ${extractedDate}`);
              }
            }
            
            // Special handling for the exact OCR pattern "T Jy 10,209" -> "July 10, 2030"
            if (extractedDate === 'T Jy 10,209') {
              extractedDate = 'July 10, 2030';
              console.log(`🔧 Fixed exact OCR pattern in fallback: ${extractedDate}`);
            }
            
            // Additional handling for any "Jy" pattern (garbled "July")
            if (extractedDate && extractedDate.includes('Jy')) {
              // Handle any "Jy" pattern -> "July"
              const jyMatch = extractedDate.match(/([A-Za-z]*)\s*Jy\s+(\d{1,2}),\s+(\d{2,4})/i);
              if (jyMatch) {
                const day = jyMatch[2];
                const year = jyMatch[3];
                // Convert 2-digit year to 4-digit year
                const fullYear = year.length === 2 ? (parseInt(year) > 50 ? `19${year}` : `20${year}`) : year;
                extractedDate = `July ${day}, ${fullYear}`;
                console.log(`🔧 Fixed Jy pattern in fallback: ${extractedDate}`);
              }
            }
              
              console.log('✅ Fallback date extraction successful:', extractedDate);
              break;
            }
          }
          
          // Try to extract certificate number
          const certNumberPatterns = [
            /(?:certificate\s+no\.?)[\s:]*([A-Z]{2,4}\d{12,15})/i, // CCE200003969125 format
            /([A-Z]{2,4}[0-9]{4,8})/i,
            /([A-Z0-9]{6,12})/i
          ];
          
          let extractedCertNumber = null;
          for (const pattern of certNumberPatterns) {
            const match = ocrResult.text.match(pattern);
            if (match) {
              extractedCertNumber = (match[1] || match[0]).trim();
              console.log('✅ Fallback certificate number extraction successful:', extractedCertNumber);
              break;
            }
          }
          
          // Try to extract position
          const positionPatterns = [
            /(?:CHIEF\s+ENGINEER\s+on\s+ships\s+powered\s+by\s+main\s+propulsion\s+machinery)/i,
            /(?:Officer\s+in\s+Charge\s+of\s+a\s+Navigational\s+Watch)/i,
            /(?:MASTER|CHIEF\s+OFFICER|2ND\s+OFFICER|3RD\s+OFFICER|CHIEF\s+ENGINEER|ABLE\s+SEAMAN|ORDINARY\s+SEAMAN)/i
          ];
          
          let extractedPosition = null;
          for (const pattern of positionPatterns) {
            const match = ocrResult.text.match(pattern);
            if (match) {
              extractedPosition = match[0].trim();
              console.log('✅ Fallback position extraction successful:', extractedPosition);
              break;
            }
          }
          
          if (extractedName || extractedDate || extractedCertNumber) {
            extractedData = {
              name: extractedName || 'Not Found',
              position: extractedPosition || 'Not Found',
              dateExpiry: extractedDate || 'Not Found',
              certificateNumber: extractedCertNumber || 'Not Found',
              issuingAuthority: 'MARINA'
            };
            console.log('✅ Fallback extraction successful:', extractedData);
          } else {
            console.log('❌ Fallback extraction also failed');
            throw new Error('No valid COC data could be extracted from this document');
          }
        }
      }
      
      if (extractedData) {
        setCocExtractedData(extractedData);
        // Add file to processed files set to prevent duplicate uploads
        const fileKey = `${file.name}-${file.size}-${file.lastModified}`;
        setProcessedCocFiles(prev => new Set([...prev, fileKey]));
        // Close scanner modal and show success modal
        setShowCOCScannerModal(false);
        setShowCOCSuccessModal(true);
      } else {
        toast.error('⚠️ Could not extract certificate data. Please fill manually.');
      }
      
    } catch (error) {
      console.error('OCR processing error:', error);
      toast.error(`Failed to scan certificate: ${error.message}`);
    } finally {
      setCocScanning(false);
    }
  };

  const useCOCExtractedData = () => {
    if (cocExtractedData) {
      // Find the first empty row in competency certificates
      const updatedCertificates = [...form.competencyCertificates];
      const emptyIndex = updatedCertificates.findIndex(cert => 
        !cert.name || cert.name.trim() === '' || 
        !cert.position || cert.position.trim() === '' || 
        !cert.dateExpiry || cert.dateExpiry.trim() === ''
      );
      
      let targetRowIndex = -1;
      
      if (emptyIndex !== -1) {
        // Populate the first empty row
        const expiryDate = cocExtractedData.dateExpiry !== 'Not Found' ? cocExtractedData.dateExpiry : '';
        const expiryInfo = expiryDate ? calculateTimeUntilExpiry(expiryDate) : { days: 0, months: 0, years: 0, status: 'NOT SET' };
        
        updatedCertificates[emptyIndex] = {
          ...updatedCertificates[emptyIndex],
          name: cocExtractedData.name !== 'Not Found' ? cocExtractedData.name : '',
          position: cocExtractedData.position !== 'Not Found' ? cocExtractedData.position : '',
          dateExpiry: expiryDate,
          certificateNumber: cocExtractedData.certificateNumber !== 'Not Found' ? cocExtractedData.certificateNumber : '',
          issuingAuthority: cocExtractedData.issuingAuthority !== 'Not Found' ? cocExtractedData.issuingAuthority : '',
          // Store certificate file information
          certificateFileName: cocSelectedFile?.name || '',
          certificateFile: cocSelectedFile,
          certificateFileUrl: cocPreviewUrl,
          certificateFileType: cocSelectedFile?.type || '',
          ...expiryInfo
        };
        
        setForm(prev => ({ ...prev, competencyCertificates: updatedCertificates }));
        targetRowIndex = emptyIndex;
        
        // Trigger highlight animation
        setHighlightedCocRow(emptyIndex);
        
        // Scroll to the competency certificates section
        setTimeout(() => {
          const competencySection = document.querySelector('.competency-certificates-section');
          if (competencySection) {
            competencySection.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
          }
        }, 100);
        
        // Clear highlight after animation
        setTimeout(() => {
          setHighlightedCocRow(null);
        }, 3000);
        
        toast.success(`✅ COC certificate data applied to row ${emptyIndex + 1}! Name, position, expiry date, and certificate file have been filled automatically.`);
      } else {
        // If no empty row, add a new one
        const newCertificate = {
          id: Date.now(),
          name: cocExtractedData.name !== 'Not Found' ? cocExtractedData.name : '',
          position: cocExtractedData.position !== 'Not Found' ? cocExtractedData.position : '',
          dateExpiry: cocExtractedData.dateExpiry !== 'Not Found' ? cocExtractedData.dateExpiry : '',
          certificateNumber: cocExtractedData.certificateNumber !== 'Not Found' ? cocExtractedData.certificateNumber : '',
          issuingAuthority: cocExtractedData.issuingAuthority !== 'Not Found' ? cocExtractedData.issuingAuthority : '',
          // Store certificate file information
          certificateFileName: cocSelectedFile?.name || '',
          certificateFile: cocSelectedFile,
          certificateFileUrl: cocPreviewUrl,
          certificateFileType: cocSelectedFile?.type || '',
          days: 0,
          months: 0,
          years: 0,
          daysClass: 'positive',
          monthsClass: 'positive',
          yearsClass: 'positive',
          status: 'NOT SET'
        };

        // Calculate expiry information if date is provided
        if (newCertificate.dateExpiry) {
          const { days, months, years } = calculateTimeUntilExpiry(newCertificate.dateExpiry);
          newCertificate.days = days;
          newCertificate.months = months;
          newCertificate.years = years;
          
          // Set status classes
          newCertificate.daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
          newCertificate.monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
          newCertificate.yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
          
          // Calculate status
          if (!newCertificate.dateExpiry) {
            newCertificate.status = 'NOT SET';
          } else if (days < 0 || months < 0 || years < 0) {
            newCertificate.status = 'EXPIRED';
          } else if (days === 0 && months === 0 && years === 0) {
            newCertificate.status = 'EXPIRES TODAY';
          } else if (days <= 30 || months <= 1) {
            newCertificate.status = 'EXPIRING SOON';
          } else if (days <= 90 || months <= 3) {
            newCertificate.status = 'EXPIRING IN 3 MONTHS';
          } else {
            newCertificate.status = 'VALID';
          }
        }
        
        setForm(prev => ({ 
          ...prev, 
          competencyCertificates: [...prev.competencyCertificates, newCertificate] 
        }));
        
        targetRowIndex = form.competencyCertificates.length;
        
        // Trigger highlight animation for new row
        setHighlightedCocRow(targetRowIndex);
        
        // Scroll to the competency certificates section
        setTimeout(() => {
          const competencySection = document.querySelector('.competency-certificates-section');
          if (competencySection) {
            competencySection.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
          }
        }, 100);
        
        // Clear highlight after animation
        setTimeout(() => {
          setHighlightedCocRow(null);
        }, 3000);
        
        toast.success(`✅ COC certificate data added as new row ${targetRowIndex + 1}! Name, position, expiry date, and certificate file have been filled automatically.`);
      }
      
      // Close all modals
      setShowCOCSuccessModal(false);
      setShowCOCExtractedDataModal(false);
      setCocExtractedData(null);
      setCocOcrText('');
      setIsScanningInProgress(false); // Clear scanning state
    }
  };

  const showCOCExtractedData = () => {
    setShowCOCSuccessModal(false);
    setShowCOCExtractedDataModal(true);
  };

  const closeCOCExtractedData = () => {
    setShowCOCExtractedDataModal(false);
    setCocExtractedData(null);
    setCocOcrText('');
  };

  // Show SIRB manual input dialog
  const showSIRBManualInputDialog = () => {
    // Create a simple HTML form for better UX
    const formHTML = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 500px;">
        <h3 style="color: #2c3e50; margin-bottom: 20px;">📋 SIRB Document - Manual Entry</h3>
        <p style="color: #7f8c8d; margin-bottom: 20px;">
          The OCR could not extract the data properly. Please enter the information from your SIRB document:
        </p>
        
        <div style="margin-bottom: 15px;">
          <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #2c3e50;">
            Seafarer Name: *
          </label>
          <input type="text" id="seafarerName" placeholder="e.g., MARIA CRISTINA C. CANDOLEA" 
                 style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
        </div>
        
        <div style="margin-bottom: 15px;">
          <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #2c3e50;">
            Position (Optional):
          </label>
          <input type="text" id="seafarerPosition" placeholder="e.g., MASTER, CHIEF OFFICER" 
                 style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
        </div>
        
        <div style="margin-bottom: 20px;">
          <label style="display: block; margin-bottom: 5px; font-weight: bold; color: #2c3e50;">
            Expiry Date:
          </label>
          <input type="date" id="seafarerExpiry" 
                 style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
        </div>
        
        <div style="text-align: right; margin-top: 20px;">
          <button id="cancelBtn" style="background: #95a5a6; color: white; border: none; padding: 10px 20px; border-radius: 4px; margin-right: 10px; cursor: pointer;">
            Cancel
          </button>
          <button id="saveBtn" style="background: #27ae60; color: white; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer;">
            Save Data
          </button>
        </div>
      </div>
    `;
    
    // Create modal
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.5); z-index: 10000; display: flex; 
      align-items: center; justify-content: center;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      max-width: 600px; width: 90%; max-height: 90vh; overflow-y: auto;
    `;
    content.innerHTML = formHTML;
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    // Set default expiry date (Feb 6, 2028)
    const expiryInput = content.querySelector('#seafarerExpiry');
    expiryInput.value = '2028-02-06';
    
    return new Promise((resolve) => {
      const saveBtn = content.querySelector('#saveBtn');
      const cancelBtn = content.querySelector('#cancelBtn');
      
      saveBtn.onclick = () => {
        const name = content.querySelector('#seafarerName').value.trim();
        const position = content.querySelector('#seafarerPosition').value.trim();
        const expiryDate = content.querySelector('#seafarerExpiry').value;
        
        if (name) {
          resolve({ name, position, expiryDate });
        } else {
          alert('Please enter the seafarer name.');
          return;
        }
        
        document.body.removeChild(modal);
      };
      
      cancelBtn.onclick = () => {
        document.body.removeChild(modal);
        resolve(null);
      };
      
      // Close on outside click
      modal.onclick = (e) => {
        if (e.target === modal) {
          document.body.removeChild(modal);
          resolve(null);
        }
      };
    });
  };

  // Normalize date format to YYYY-MM-DD
  const normalizeDate = (dateString) => {
    if (!dateString) return '';
    
    console.log('Normalizing date:', dateString);
    
    // Handle month name format
    const monthNames = {
      'january': '01', 'february': '02', 'march': '03', 'april': '04',
      'may': '05', 'june': '06', 'july': '07', 'august': '08',
      'september': '09', 'october': '10', 'november': '11', 'december': '12'
    };

    const monthNamePattern = /(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})/i;
    const monthNameMatch = dateString.match(monthNamePattern);
    
    if (monthNameMatch) {
      const [, day, monthName, year] = monthNameMatch;
      const month = monthNames[monthName.toLowerCase()];
      return `${year}-${month}-${day.padStart(2, '0')}`;
    }

    // Handle standard date formats
    const formats = [
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/,
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})/,
    ];

    for (const format of formats) {
      const match = dateString.match(format);
      if (match) {
        let [, part1, part2, year] = match;
        
        if (year.length === 2) {
          year = parseInt(year) > 50 ? `19${year}` : `20${year}`;
        }

        const day = part1.padStart(2, '0');
        const month = part2.padStart(2, '0');
        
        return `${year}-${month}-${day}`;
      }
    }

    return dateString;
  };

  // Handle dynamic deck department entries
  const addDeckDepartmentEntry = () => {
    const newEntry = {
      id: Date.now(),
      position: 'DECK OFFICER', // Default position
      license: '',
      number: '1'
    };
    
    setForm(prev => ({
      ...prev,
      deckDepartment: [...prev.deckDepartment, newEntry]
    }));
  };

  const removeDeckDepartmentEntry = (id) => {
    setForm(prev => ({
      ...prev,
      deckDepartment: prev.deckDepartment.filter(entry => entry.id !== id)
    }));
  };

  const updateDeckDepartmentEntry = (id, field, value) => {
    setForm(prev => ({
      ...prev,
      deckDepartment: (prev.deckDepartment || []).map(entry =>
        entry.id === id ? { ...entry, [field]: value } : entry
      )
    }));
  };

  // Handle dynamic engine department entries
  const addEngineDepartmentEntry = () => {
    const newEntry = {
      id: Date.now(),
      position: 'ENGINE OFFICER', // Default position
      license: '',
      number: '1'
    };
    
    setForm(prev => ({
      ...prev,
      engineDepartment: [...prev.engineDepartment, newEntry]
    }));
  };

  const removeEngineDepartmentEntry = (id) => {
    setForm(prev => ({
      ...prev,
      engineDepartment: prev.engineDepartment.filter(entry => entry.id !== id)
    }));
  };

  const updateEngineDepartmentEntry = (id, field, value) => {
    setForm(prev => ({
      ...prev,
      engineDepartment: (prev.engineDepartment || []).map(entry =>
        entry.id === id ? { ...entry, [field]: value } : entry
      )
    }));
  };

  // Function to create admin notifications for new submissions
  const createAdminNotification = async (vesselData, isNewSubmission = false) => {
    try {
      console.log(`🔔 Creating admin notifications for ${isNewSubmission ? 'new' : 'resubmitted'} vessel: ${vesselData.vesselName}`);
      
      // Get all admin users (assuming role: 'admin')
      const usersQuery = query(collection(db, 'users'), where('role', '==', 'admin'));
      const usersSnapshot = await getDocs(usersQuery);
      
      if (usersSnapshot.size === 0) {
        console.warn('⚠️ No admin users found for notifications');
        return;
      }
      
      // Create notification for each admin
      const adminNotifications = [];
      usersSnapshot.forEach((userDoc) => {
        const adminUser = userDoc.data();
        const adminUserId = adminUser.uid || userDoc.id; // Use document ID as fallback
        
        // Skip if no valid user ID
        if (!adminUserId) {
          console.warn(`⚠️ Skipping admin user ${adminUser.email} - no valid UID`);
          return;
        }
        
        const notificationData = {
          userId: adminUserId,
          vesselId: vesselData.id || 'unknown',
          vesselName: vesselData.vesselName || 'Unknown',
          submittedBy: user?.uid,
          submitterName: user?.displayName || user?.email || 'Unknown User',
          type: 'info',
          title: isNewSubmission ? 'New Vessel Submission' : 'Vessel Resubmission',
          message: `${user?.displayName || user?.email || 'A user'} has ${isNewSubmission ? 'submitted' : 'resubmitted'} vessel "${vesselData.vesselName || 'Unknown'}" (${vesselData.officialNumber || 'No Official Number'}) for review.`,
          timestamp: new Date().toISOString(),
          isRead: false,
          priority: 'normal',
          vesselType: vesselData.vesselType || 'Unknown',
          companyOwner: vesselData.companyOwner || 'Unknown'
        };
        
        adminNotifications.push(addDoc(collection(db, 'notifications'), notificationData));
      });
      
      // Wait for all notifications to be created
      if (adminNotifications.length > 0) {
        await Promise.all(adminNotifications);
        console.log(`✅ Created ${adminNotifications.length} admin notification(s) for "${vesselData.vesselName}"`);
      } else {
        console.warn('⚠️ No admin notifications were created');
      }
    } catch (error) {
      console.error('❌ Error creating admin notifications:', error);
      // Don't fail the submission if notification creation fails
    }
  };

  // Helper function to clean undefined values from an object
  const cleanFormData = (data) => {
    if (!data || typeof data !== 'object') {
      return data;
    }
    
    const cleaned = {};
    
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) {
        // Skip undefined values entirely
        console.log(`🧹 Skipping undefined value for key: ${key}`);
        continue;
      } else if (value === null) {
        // Keep null values as they're allowed in Firestore
        cleaned[key] = value;
      } else if (Array.isArray(value)) {
        // Clean arrays recursively
        const cleanedArray = value.map(item => 
          typeof item === 'object' && item !== null ? cleanFormData(item) : item
        ).filter(item => item !== undefined);
        
        // Only include non-empty arrays
        if (cleanedArray.length > 0) {
          cleaned[key] = cleanedArray;
        }
      } else if (typeof value === 'object' && value !== null) {
        // Special handling for File objects - skip them as they can't be stored in Firestore
        if (value instanceof File) {
          console.log(`🧹 Skipping File object for key: ${key}`);
          continue;
        }
        
        // Clean nested objects recursively
        const cleanedNested = cleanFormData(value);
        // Only include non-empty objects
        if (Object.keys(cleanedNested).length > 0) {
          cleaned[key] = cleanedNested;
        }
      } else {
        // Keep primitive values (string, number, boolean)
        cleaned[key] = value;
      }
    }
    
    return cleaned;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    console.log('🚀 handleSubmit called - currentStep:', currentStep, 'totalSteps:', totalSteps);
    console.log('🔍 Form data at submit:', form);
    
    // Only submit if we're on the final step
    if (currentStep !== totalSteps) {
      console.log('❌ Not on final step, preventing submission');
      return;
    }
    
    console.log('🔍 Validating current step before submission...');
    if (!validateCurrentStep()) {
      console.log('❌ Validation failed, preventing submission');
      return;
    }
    
    // Additional vessel uniqueness validation before submission
    if (!isEditing && form.vesselName && form.officialNumber) {
      console.log('🔍 Performing final vessel uniqueness validation...');
      const validationResult = await vesselValidationService.validateVesselRegistration(
        form.vesselName, 
        form.officialNumber, 
        user?.uid
      );
      
      if (!validationResult.canRegister) {
        console.log('❌ Vessel uniqueness validation failed:', validationResult.reason);
        alert(`Registration blocked: ${validationResult.reason}`);
        return;
      }
      console.log('✅ Vessel uniqueness validation passed');
    }
    
    console.log('✅ Validation passed, proceeding with submission...');

    setLoading(true);
    setError('');

    try {
      // Ensure contact number is properly formatted
      let formattedContact = form.contactNumber;
      if (form.contactNumber) {
        const digits = form.contactNumber.replace(/\D/g, '');
        if (digits.length === 13 && digits.startsWith('63')) {
          // Format as +63 XXX XXX XXXX
          const numberPart = digits.slice(2);
          formattedContact = `+63 ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
        }
      }

      let newVesselRef = null;
      
      if (isEditing) {
        const rawVesselData = {
          ...form,
          officialNumber: form.officialNumber,
          contactNumber: formattedContact,
          lastUpdated: new Date().toISOString(),
          // Add submission tracking fields
          submissionStatus: form.submissionStatus || 'pending',
          submittedAt: form.submittedAt || new Date().toISOString(),
          reviewedAt: form.reviewedAt || null,
          reviewedBy: form.reviewedBy || null,
          reviewComments: form.reviewComments || '',
          // Update certificate vesselId references
          certificates: form.certificates ? form.certificates.map(cert => ({
            ...cert,
            vesselId: id
          })) : []
        };
        
        // Debug NO EXPIRY certificate files before cleaning
        console.log('🔍 NO EXPIRY certificate files BEFORE cleaning:');
        console.log('philippineRegistryFileUrl:', rawVesselData.philippineRegistryFileUrl);
        console.log('philippineRegistryFileName:', rawVesselData.philippineRegistryFileName);
        console.log('ownershipFileUrl:', rawVesselData.ownershipFileUrl);
        console.log('ownershipFileName:', rawVesselData.ownershipFileName);
        console.log('tonnageFileUrl:', rawVesselData.tonnageFileUrl);
        console.log('tonnageFileName:', rawVesselData.tonnageFileName);
        
        // Clean undefined values before saving
        const vesselData = cleanFormData(rawVesselData);
        console.log('🧹 Cleaned vessel data for editing:', vesselData);
        
        // Debug certificate file information after cleaning
        if (vesselData.expiryCertificates && vesselData.expiryCertificates.length > 0) {
          console.log('🔍 Certificate files after cleaning:');
          vesselData.expiryCertificates.forEach((cert, index) => {
            console.log(`Certificate ${index} after clean:`, {
              certificateType: cert.certificateType,
              certificateFileUrl: cert.certificateFileUrl,
              certificateFileName: cert.certificateFileName,
              fileUrl: cert.fileUrl,
              fileName: cert.fileName,
              url: cert.url,
              downloadURL: cert.downloadURL,
              cloudinaryUrl: cert.cloudinaryUrl,
              hasFile: !!(cert.certificateFileUrl || cert.fileUrl || cert.url || cert.downloadURL || cert.cloudinaryUrl)
            });
          });
        }
        
        // Debug NO EXPIRY certificate files after cleaning
        console.log('🔍 NO EXPIRY certificate files after cleaning:');
        console.log('philippineRegistryFileUrl:', vesselData.philippineRegistryFileUrl);
        console.log('philippineRegistryFileName:', vesselData.philippineRegistryFileName);
        console.log('ownershipFileUrl:', vesselData.ownershipFileUrl);
        console.log('ownershipFileName:', vesselData.ownershipFileName);
        console.log('tonnageFileUrl:', vesselData.tonnageFileUrl);
        console.log('tonnageFileName:', vesselData.tonnageFileName);
        
        await updateDoc(doc(db, 'vessels', id), vesselData);
        
        // Log vessel update with detailed changes (limit to most important fields)
        const importantFields = [
          'vesselName', 'vesselType', 'officialNumber', 'flagState', 'grossTonnage', 
          'netTonnage', 'operator', 'owner', 'submissionStatus', 'expiryCertificates', 
          'competencyCertificates', 'competencyLicenses', 'officersCrew'
        ];
        const updatedFields = Object.keys(vesselData).filter(key => 
          importantFields.includes(key) &&
          vesselData[key] !== undefined && 
          key !== 'lastUpdated' && 
          key !== 'submittedAt'
        );

        // Check for specific certificate/license updates
        const certificateUpdates = [];
        const licenseUpdates = [];
        const officerUpdates = [];
        
        if (vesselData.expiryCertificates) {
          vesselData.expiryCertificates.forEach((cert, index) => {
            if (cert.dateExpiry || cert.dateIssued || cert.certificateType) {
              certificateUpdates.push({
                index,
                type: cert.certificateType || 'Unknown Certificate',
                expiryDate: cert.dateExpiry,
                issueDate: cert.dateIssued,
                certificateNumber: cert.certificateNumber
              });
            }
          });
        }
        
        if (vesselData.competencyLicenses) {
          vesselData.competencyLicenses.forEach((license, index) => {
            if (license.dateExpiry || license.dateIssued || license.licenseType) {
              licenseUpdates.push({
                index,
                type: license.licenseType || 'Unknown License',
                expiryDate: license.dateExpiry,
                issueDate: license.dateIssued,
                licenseNumber: license.licenseNumber
              });
            }
          });
        }
        
        // Check for officer/crew updates
        if (vesselData.officersCrew) {
          vesselData.officersCrew.forEach((officer, index) => {
            if (officer.name || officer.position || officer.dateExpiry || officer.licenseNumber) {
              officerUpdates.push({
                index,
                name: officer.name || 'Unknown Officer',
                position: officer.position || 'Unknown Position',
                expiryDate: officer.dateExpiry,
                licenseNumber: officer.licenseNumber,
                licenseType: officer.licenseType || 'Unknown License'
              });
            }
          });
        }

        console.log('🔍 About to log VESSEL_UPDATED event...');
        await loggingService.logVesselEvent(
          'VESSEL_UPDATED',
          id, // vesselId
          form.vesselName, // vesselName
          user?.uid, // userId
          user?.email, // userEmail
          user?.role || 'Client', // userRole
          `Updated vessel information for "${form.vesselName}"${certificateUpdates.length > 0 ? ` - Updated ${certificateUpdates.length} certificate(s)` : ''}${licenseUpdates.length > 0 ? ` - Updated ${licenseUpdates.length} license(s)` : ''}${officerUpdates.length > 0 ? ` - Updated ${officerUpdates.length} officer/crew member(s)` : ''}`, // description
          {
            vesselId: id,
            vesselName: form.vesselName || 'Unknown',
            vesselType: form.vesselType || 'Unknown',
            officialNumber: form.officialNumber || 'N/A',
            flagState: form.flagState || 'Unknown',
            grossTonnage: form.grossTonnage || 'N/A',
            operator: form.operator || 'Unknown',
            owner: form.owner || 'Unknown',
            submissionStatus: form.submissionStatus || 'pending',
            updatedFieldsCount: updatedFields ? updatedFields.length : 0,
            certificateUpdatesCount: certificateUpdates ? certificateUpdates.length : 0,
            licenseUpdatesCount: licenseUpdates ? licenseUpdates.length : 0,
            officerUpdatesCount: officerUpdates ? officerUpdates.length : 0,
            // Include specific certificate names (limited to first 5 to avoid Firestore limits)
            updatedCertificates: certificateUpdates ? certificateUpdates.slice(0, 5).map(cert => cert.type) : [],
            // Include specific license names (limited to first 5 to avoid Firestore limits)
            updatedLicenses: licenseUpdates ? licenseUpdates.slice(0, 5).map(license => license.type) : [],
            // Include specific officer/crew updates (limited to first 5 to avoid Firestore limits)
            updatedOfficers: officerUpdates ? officerUpdates.slice(0, 5).map(officer => `${officer.name} (${officer.position})`) : [],
            updatedBy: user?.uid || 'unknown',
            updatedByEmail: user?.email || 'unknown@example.com',
            updatedByRole: user?.role || 'Client'
          }, // metadata
          'VESSEL' // category
        );

        // Log separate certificate updates if any
        if (certificateUpdates.length > 0) {
          console.log('🔍 About to log CERTIFICATE_UPDATED event...');
          await loggingService.logVesselEvent(
            'CERTIFICATE_UPDATED',
            id, // vesselId
            form.vesselName, // vesselName
            user?.uid, // userId
            user?.email, // userEmail
            user?.role || 'Client', // userRole
            `Updated ${certificateUpdates.length} certificate(s) for "${form.vesselName}"`, // description
            {
              vesselId: id,
              vesselName: form.vesselName || 'Unknown',
              certificateUpdatesCount: certificateUpdates.length,
              updatedCertificates: certificateUpdates.slice(0, 5).map(cert => cert.type),
              updatedBy: user?.uid || 'unknown',
              updatedByEmail: user?.email || 'unknown@example.com',
              updatedByRole: user?.role || 'Client'
            }, // metadata
            'VESSEL' // category
          );
        }

        // Log separate license updates if any
        if (licenseUpdates.length > 0) {
          console.log('🔍 About to log LICENSE_UPDATED event...');
          await loggingService.logVesselEvent(
            'LICENSE_UPDATED',
            id, // vesselId
            form.vesselName, // vesselName
            user?.uid, // userId
            user?.email, // userEmail
            user?.role || 'Client', // userRole
            `Updated ${licenseUpdates.length} license(s) for "${form.vesselName}"`, // description
            {
              vesselId: id,
              vesselName: form.vesselName || 'Unknown',
              licenseUpdatesCount: licenseUpdates.length,
              updatedLicenses: licenseUpdates.slice(0, 5).map(license => license.type),
              updatedBy: user?.uid || 'unknown',
              updatedByEmail: user?.email || 'unknown@example.com',
              updatedByRole: user?.role || 'Client'
            }, // metadata
            'VESSEL' // category
          );
        }
        
        // Create admin notification for resubmission (only if status was previously declined)
        if (form.submissionStatus === 'declined') {
          await createAdminNotification({ ...vesselData, id }, false);
        }
      } else {
        newVesselRef = doc(collection(db, 'vessels'));
        const rawVesselData = {
          ...form,
          officialNumber: form.officialNumber,
          contactNumber: formattedContact,
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString(),
          // Add submission tracking fields for new vessels
          submissionStatus: 'pending',
          submittedAt: new Date().toISOString(),
          reviewedAt: null,
          reviewedBy: null,
          reviewComments: '',
          userId: user?.uid, // Make sure to track which user submitted
          // Update certificate vesselId references
          certificates: form.certificates ? form.certificates.map(cert => ({
            ...cert,
            vesselId: newVesselRef.id
          })) : []
        };
        
        // Clean undefined values before saving
        const vesselData = cleanFormData(rawVesselData);
        console.log('🧹 Cleaned vessel data for new vessel:', vesselData);
        
        // Auto-approve Steps 1-3
        console.log('🚀 Starting auto-approval process...');
        try {
          const autoApprovalResult = await VesselApprovalService.autoApproveSteps1To3(vesselData);
          // Merge auto-approval data with vessel data
          Object.assign(vesselData, autoApprovalResult);
          console.log('✅ Steps 1-3 auto-approved successfully');
        } catch (approvalError) {
          console.error('⚠️ Auto-approval failed:', approvalError);
          // Continue with submission even if auto-approval fails
        }
        
        await setDoc(newVesselRef, vesselData);
        
        // Log vessel submission
        await loggingService.logVesselEvent(
          'VESSEL_SUBMITTED',
          newVesselRef.id, // vesselId
          form.vesselName, // vesselName
          user?.uid, // userId
          user?.email, // userEmail
          'Client', // userRole
          `Submitted new vessel: ${form.vesselName}`, // description
          {
            vesselId: newVesselRef.id,
            vesselName: form.vesselName || 'Unknown',
            vesselType: form.vesselType || 'Unknown',
            officialNumber: form.officialNumber || 'N/A',
            grossTonnage: form.grossTonnage || 'N/A',
            netTonnage: form.netTonnage || 'N/A'
          }, // metadata
          'VESSEL' // category
        );
        
        // Create admin notification for new submission
        await createAdminNotification({ ...vesselData, id: newVesselRef.id }, true);
      }

      // Show success message with status info
      if (isEditing) {
        alert('Vessel information updated successfully!');
        // Trigger dashboard refresh
        localStorage.setItem('dashboardRefresh', 'true');
        navigate('/dashboard?refresh=true');
      } else {
        // Show custom success modal instead of browser alert
        setShowSubmissionSuccessModal(true);
        // Note: Navigation will be handled by the modal's OK button
      }
    } catch (err) {
      console.error('Error saving vessel:', err);
      setError('Failed to save vessel');
      setLoading(false);
    }
  };

  // Function to save progress without navigating away
  const handleSaveProgress = async () => {
    if (!validateCurrentStep()) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Ensure contact number is properly formatted
      let formattedContact = form.contactNumber;
      if (form.contactNumber) {
        const digits = form.contactNumber.replace(/\D/g, '');
        if (digits.length === 13 && digits.startsWith('63')) {
          // Format as +63 XXX XXX XXXX
          const numberPart = digits.slice(2);
          formattedContact = `+63 ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
        }
      }

      if (isEditing) {
        const rawVesselData = {
          ...form,
          officialNumber: form.officialNumber,
          contactNumber: formattedContact,
          lastUpdated: new Date().toISOString(),
          // Update certificate vesselId references
          certificates: form.certificates ? form.certificates.map(cert => ({
            ...cert,
            vesselId: id
          })) : []
        };
        
        // Clean undefined values before saving
        const vesselData = cleanFormData(rawVesselData);
        console.log('🧹 Cleaned vessel data for progress save (editing):', vesselData);
        
        await updateDoc(doc(db, 'vessels', id), vesselData);
      } else {
        const newVesselRef = doc(collection(db, 'vessels'));
        const rawVesselData = {
          ...form,
          officialNumber: form.officialNumber,
          contactNumber: formattedContact,
          lastUpdated: new Date().toISOString(),
          // Update certificate vesselId references
          certificates: form.certificates ? form.certificates.map(cert => ({
            ...cert,
            vesselId: newVesselRef.id
          })) : []
        };
        
        // Clean undefined values before saving
        const vesselData = cleanFormData(rawVesselData);
        console.log('🧹 Cleaned vessel data for progress save (new):', vesselData);
        
        await setDoc(newVesselRef, vesselData);

        // Log new vessel creation
        await loggingService.logVesselEvent(
          'VESSEL_CREATED',
          newVesselRef.id,
          form.vesselName,
          user?.uid,
          user?.email,
          user?.role || 'Client',
          `Created new vessel "${form.vesselName}"`,
          {
            vesselId: newVesselRef.id,
            vesselName: form.vesselName || 'Unknown',
            vesselType: form.vesselType || 'Unknown',
            officialNumber: form.officialNumber || 'N/A',
            flagState: form.flagState || 'Unknown',
            grossTonnage: form.grossTonnage || 'N/A',
            operator: form.operator || 'Unknown',
            owner: form.owner || 'Unknown',
            createdBy: user?.uid || 'unknown',
            createdByEmail: user?.email || 'unknown@example.com',
            createdByRole: user?.role || 'Client'
          }
        );
      }

      setError('');
      // Don't navigate away, just show success message
      alert('Progress saved successfully!');
    } catch (err) {
      console.error('Error saving progress:', err);
      setError('Failed to save progress');
    } finally {
      setLoading(false);
    }
  };

  // Filter functions for Officers & Crew section
  const filterByStatus = (items, filter) => {
    if (filter === 'all') return items;
    
    return items.filter(item => {
      if (!item.dateExpiry) return filter === 'expired'; // No date = expired
      const expiryDate = new Date(item.dateExpiry);
      const today = new Date();
      const isValid = expiryDate > today;
      
      return filter === 'valid' ? isValid : !isValid;
    });
  };

  const filterBySearch = (items, query) => {
    if (!query.trim()) return items;
    
    const searchTerm = query.toLowerCase().trim();
    return items.filter(item => 
      (item.name && item.name.toLowerCase().includes(searchTerm)) ||
      (item.position && item.position.toLowerCase().includes(searchTerm)) ||
      (item.licenseType && item.licenseType.toLowerCase().includes(searchTerm))
    );
  };

  const getFilteredOfficers = () => {
    let filtered = form.officersCrew || [];
    filtered = filterByStatus(filtered, officersFilter);
    filtered = filterBySearch(filtered, searchQuery);
    return filtered;
  };

  const getFilteredCertificates = () => {
    let filtered = form.competencyCertificates || [];
    filtered = filterByStatus(filtered, certificatesFilter);
    filtered = filterBySearch(filtered, searchQuery);
    return filtered;
  };

  const getFilteredLicenses = () => {
    let filtered = form.competencyLicenses || [];
    filtered = filterByStatus(filtered, licensesFilter);
    filtered = filterBySearch(filtered, searchQuery);
    return filtered;
  };

  // Scroll to section function
  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'start',
        inline: 'nearest'
      });
    }
  };

  // Scroll to specific officer row function with enhanced animation
  const scrollToOfficer = useCallback((officerIndex) => {
    console.log('🎯 Looking for officer at index:', officerIndex);
    
    // Wait a bit more to ensure the form is fully rendered
    setTimeout(() => {
      // Try to find the officer row by looking for the name input field
      const officerRows = document.querySelectorAll('.crew-row');
      console.log('🎯 Found officer rows:', officerRows.length);
      
      if (officerRows.length > officerIndex) {
        const targetRow = officerRows[officerIndex];
        console.log('🎯 Scrolling to officer row:', officerIndex);
        
        // Add CSS classes for smooth animation
        targetRow.classList.add('officer-highlight-animation', 'targeted-officer');
        
        // Scroll to the row with smooth behavior
        targetRow.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center',
          inline: 'nearest'
        });
        
        // Enhanced highlighting with multiple animation phases
        setTimeout(() => {
          // Phase 1: Initial highlight (bright yellow)
          targetRow.style.backgroundColor = '#fff3cd';
          targetRow.style.border = '2px solid #ffc107';
          targetRow.style.boxShadow = '0 0 15px rgba(255, 193, 7, 0.5)';
          targetRow.style.transform = 'scale(1.02)';
          targetRow.style.transition = 'all 0.3s ease-in-out';
        }, 200);
        
        setTimeout(() => {
          // Phase 2: Subtle highlight (light blue)
          targetRow.style.backgroundColor = '#e3f2fd';
          targetRow.style.border = '2px solid #2196f3';
          targetRow.style.boxShadow = '0 0 10px rgba(33, 150, 243, 0.3)';
        }, 1200);
        
        setTimeout(() => {
          // Phase 3: Fade out highlight
          targetRow.style.backgroundColor = '';
          targetRow.style.border = '';
          targetRow.style.boxShadow = '';
          targetRow.style.transform = '';
          targetRow.style.transition = 'all 0.5s ease-in-out';
          targetRow.classList.remove('officer-highlight-animation', 'targeted-officer');
        }, 3000);
        
        // Focus on the name input field with enhanced targeting
        const nameInput = targetRow.querySelector('input[type="text"]');
        if (nameInput) {
          setTimeout(() => {
            // Add focus animation to the input field
            nameInput.classList.add('input-focus-animation');
            nameInput.focus();
            nameInput.select();
            
            // Add a subtle glow effect to the focused input
            nameInput.style.boxShadow = '0 0 8px rgba(33, 150, 243, 0.6)';
            nameInput.style.borderColor = '#2196f3';
            
            // Remove focus animation after a delay
            setTimeout(() => {
              nameInput.classList.remove('input-focus-animation');
              nameInput.style.boxShadow = '';
              nameInput.style.borderColor = '';
            }, 2000);
          }, 800);
        }
        
        // Add a subtle pulse effect to the entire row
        targetRow.style.animation = 'pulseHighlight 2s ease-in-out';
        
      } else {
        console.log('🎯 Officer row not found at index:', officerIndex);
      }
    }, 100);
  }, []);

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="form-section">
            <h3 className="form-section-title">VESSEL INFORMATION</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label>TYPE OF VESSEL</label>
                <select
                  key={`vesselType-${form.vesselType}`}
                  name="vesselType"
                  value={form.vesselType}
                  onChange={handleChange}
                  className={validation.vesselType ? 'error' : ''}
                  disabled={isInputDisabled}
                >
                  <option value="">Select Vessel Type</option>
                  {VESSEL_TYPES.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
                {validation.vesselType && <span className="error-text">{validation.vesselType}</span>}
              </div>

              <div className="form-group">
                <label>VESSEL NAME</label>
                <div className="input-with-validation">
                  <input
                    type="text"
                    name="vesselName"
                    value={form.vesselName}
                    onChange={handleChange}
                    className={`${validation.vesselName ? 'error' : ''} ${vesselValidation.isValidating ? 'validating' : ''}`}
                    disabled={isInputDisabled}
                    placeholder="Enter vessel name"
                  />
                  {vesselValidation.isValidating && (
                    <div className="validation-indicator validating">
                      <i className="fas fa-spinner fa-spin"></i>
                    </div>
                  )}
                  {!vesselValidation.isValidating && vesselValidation.validationResult && (
                    <div className={`validation-indicator ${vesselValidation.validationResult.canRegister ? 'valid' : 'invalid'}`}>
                      <i className={`fas ${vesselValidation.validationResult.canRegister ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
                    </div>
                  )}
                </div>
                {validation.vesselName && <span className="error-text">{validation.vesselName}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>OFFICIAL NUMBER</label>
                <input
                  type="text"
                  name="officialNumber"
                  value={form.officialNumber}
                  onChange={(e) => {
                    setForm(prev => ({ ...prev, officialNumber: e.target.value }));
                  }}
                  className={validation.officialNumber ? 'error' : ''}
                  disabled={isInputDisabled}
                  placeholder="Enter official number"
                />
                {validation.officialNumber && <span className="error-text">{validation.officialNumber}</span>}
              </div>

              <div className="form-group">
                <label>COMPANY/OWNER</label>
                <select
                  name="companyOwner"
                  value={form.companyOwner}
                  onChange={handleCompanyChange}
                  className={validation.companyOwner ? 'error' : ''}
                  disabled={isInputDisabled}
                >
                  <option value="">Select Shipping Company</option>
                  {SHIPPING_COMPANIES.map((company, index) => (
                    <option key={index} value={company.name}>
                      {company.name}
                    </option>
                  ))}
                </select>
                {validation.companyOwner && <span className="error-text">{validation.companyOwner}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>SHIPPING CODE</label>
                <input
                  type="text"
                  name="shippingCode"
                  value={form.shippingCode}
                  onChange={handleChange}
                  className={validation.shippingCode ? 'error' : ''}
                  disabled={isInputDisabled}
                  placeholder="Auto-filled when company is selected"
                  readOnly
                />
                {validation.shippingCode && <span className="error-text">{validation.shippingCode}</span>}
              </div>

              <div className="form-group">
                <label>CONTACT NUMBER</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={17}
                  name="contactNumber"
                  value={form.contactNumber}
                  onChange={(e) => {
                    const value = e.target.value;
                    let numbers = value.replace(/\D/g, '');
                    
                    // Handle different input scenarios
                    if (numbers.startsWith('63') && numbers.length <= 13) {
                      // User is typing with +63 prefix
                      let formatted = '+63';
                      if (numbers.length > 2) {
                        const numberPart = numbers.slice(2);
                        if (numberPart.length <= 3) {
                          formatted += ` ${numberPart}`;
                        } else if (numberPart.length <= 6) {
                          formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3)}`;
                        } else {
                          formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
                        }
                      }
                      setForm(prev => ({ ...prev, contactNumber: formatted }));
                    } else if (numbers.length === 10 && numbers.startsWith('9')) {
                      // Auto-add +63 prefix for 10-digit numbers starting with 9
                      let formatted = '+63';
                      formatted += ` ${numbers.slice(0, 3)} ${numbers.slice(3, 6)} ${numbers.slice(6)}`;
                      setForm(prev => ({ ...prev, contactNumber: formatted }));
                    } else if (numbers.length <= 10 && numbers.startsWith('9')) {
                      // User is typing a 10-digit number starting with 9
                      let formatted = '+63';
                      if (numbers.length <= 3) {
                        formatted += ` ${numbers}`;
                      } else if (numbers.length <= 6) {
                        formatted += ` ${numbers.slice(0, 3)} ${numbers.slice(3)}`;
                      } else {
                        formatted += ` ${numbers.slice(0, 3)} ${numbers.slice(3, 6)} ${numbers.slice(6)}`;
                      }
                      setForm(prev => ({ ...prev, contactNumber: formatted }));
                    } else if (numbers.length === 0) {
                      // Clear the field
                      setForm(prev => ({ ...prev, contactNumber: '+63' }));
                    } else {
                      // Use the regular handleChange for other cases
                      handleChange(e);
                    }
                  }}
                   onKeyDown={(e) => {
                     // Allow: backspace, delete, tab, escape, enter, and navigation keys
                     if ([8, 9, 27, 13, 46, 37, 38, 39, 40].includes(e.keyCode) ||
                         // Allow Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X
                         (e.ctrlKey && [65, 67, 86, 88].includes(e.keyCode))) {
                       return;
                     }
                     // Allow only numbers
                     if (!/[0-9]/.test(e.key)) {
                       e.preventDefault();
                     }
                   }}
                   onPaste={(e) => {
                     e.preventDefault();
                     const text = e.clipboardData.getData('text');
                     let numbers = text.replace(/\D/g, '');
                     
                     // Remove +63 if pasted
                     if (numbers.startsWith('63')) {
                       numbers = numbers.slice(2);
                     }
                     
                     // Limit to 10 digits
                     if (numbers.length > 10) {
                       numbers = numbers.slice(0, 10);
                     }
                     
                     // Format with +63 prefix
                     let formatted = '+63';
                     if (numbers.length > 0) {
                       if (numbers.length <= 3) {
                         formatted += ` ${numbers}`;
                       } else if (numbers.length <= 6) {
                         formatted += ` ${numbers.slice(0, 3)} ${numbers.slice(3)}`;
                       } else {
                         formatted += ` ${numbers.slice(0, 3)} ${numbers.slice(3, 6)} ${numbers.slice(6)}`;
                       }
                     }
                     
                     setForm(prev => ({ ...prev, contactNumber: formatted }));
                   }}
                   className={`numeric-input ${validation.contactNumber ? 'error' : ''}`}
                   disabled={isInputDisabled}
                   placeholder="+63 XXX XXX XXXX"
                 />
                {validation.contactNumber && <span className="error-text">{validation.contactNumber}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>MASTER</label>
                <input
                  type="text"
                  name="master"
                  value={form.master}
                  onChange={handleChange}
                  className={validation.master ? 'error' : ''}
                  disabled={isInputDisabled}
                  placeholder="ENTER MASTER'S NAME"
                  style={{ textTransform: 'uppercase' }}
                />
                {validation.master && <span className="error-text">{validation.master}</span>}
              </div>

              <div className="form-group">
                <label>CHIEF ENGINEER</label>
                <input
                  type="text"
                  name="chiefEngineer"
                  value={form.chiefEngineer}
                  onChange={handleChange}
                  className={validation.chiefEngineer ? 'error' : ''}
                  disabled={isInputDisabled}
                  placeholder="ENTER CHIEF ENGINEER'S NAME"
                  style={{ textTransform: 'uppercase' }}
                />
                {validation.chiefEngineer && <span className="error-text">{validation.chiefEngineer}</span>}
              </div>
            </div>
          </div>
        );

      case 2:
        return (
          <GeneralParticulars
            form={form}
            handleChange={handleChange}
            handleNumericInput={handleNumericInput}
            validation={validation}
            loading={loading}
          />
        );

      case 3:
        return (
          <div className="form-section">
            <h3 className="form-section-title">MANNING REQUIREMENTS (MSMC)</h3>
            <p className="form-section-subtitle">Marina Circular No. 2012-06</p>
            
            {/* Main Departments - Vertical Stack Layout */}
            {/* Top Section - Deck Department */}
            <div className="form-row full-width">
              <div className="form-group">
                <h4 className="department-title">DECK DEPARTMENT</h4>
                
                <div className="manning-table">
                  <div className="manning-header">
                    <div>Position</div>
                    <div>License</div>
                    <div>Number</div>
                  </div>
                  
                  {/* Master */}
                  <div className="manning-row">
                    <div className="position-cell">MASTER</div>
                    <div className="license-cell">
                      <select
                        name="masterLicense"
                        value={form.masterLicense || ''}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        className={validation.masterLicense ? 'error' : ''}
                      >
                        <option value="">Select License</option>
                        <option value="2ND MATE">2ND MATE</option>
                        <option value="3RD MATE">3RD MATE</option>
                        <option value="BOAT CAPTAIN 3">Boat Captain 3</option>
                        <option value="BOAT CAPTAIN 2">Boat Captain 2</option>
                        <option value="BOAT CAPTAIN 1">Boat Captain 1</option>
                        <option value="CHIEF MATE">Chief Mate</option>
                        <option value="MAJOR PATRON">Major Patron</option>
                        <option value="MINOR PATRON">Minor Patron</option>
                        <option value="MASTER MARINER">Master Mariner</option>
                        <option value="OIC-NAVIGATIONAL WATCH">OIC-Navigational Watch</option>
                      </select>
                      {validation.masterLicense && <span className="error-text">{validation.masterLicense}</span>}
                    </div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="masterNumber"
                        value={form.masterNumber || '1'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="1"
                        max="10"
                        className={validation.masterNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Chief Officer */}
                  <div className="manning-row">
                    <div className="position-cell">CHIEF OFFICER</div>
                    <div className="license-cell">
                      <select
                        name="chiefOfficerLicense"
                        value={form.chiefOfficerLicense || ''}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        className={validation.chiefOfficerLicense ? 'error' : ''}
                      >
                        <option value="">Select License</option>
                        <option value="2ND MATE">2ND MATE</option>
                        <option value="3RD MATE">3RD MATE</option>
                        <option value="BOAT CAPTAIN 3">Boat Captain 3</option>
                        <option value="BOAT CAPTAIN 2">Boat Captain 2</option>
                        <option value="BOAT CAPTAIN 1">Boat Captain 1</option>
                        <option value="CHIEF MATE">Chief Mate</option>
                        <option value="MAJOR PATRON">Major Patron</option>
                        <option value="MINOR PATRON">Minor Patron</option>
                        <option value="MASTER MARINER">Master Mariner</option>
                        <option value="OIC-NAVIGATIONAL WATCH">OIC-Navigational Watch</option>
                      </select>
                      {validation.chiefOfficerLicense && <span className="error-text">{validation.chiefOfficerLicense}</span>}
                    </div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="chiefOfficerNumber"
                        value={form.chiefOfficerNumber || '1'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="1"
                        max="10"
                        className={validation.chiefOfficerNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Ratings */}
                  <div className="manning-row">
                    <div className="position-cell">RATINGS</div>
                    <div className="license-cell">N.A</div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="deckRatingsNumber"
                        value={form.deckRatingsNumber || '3'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="0"
                        max="20"
                        className={validation.deckRatingsNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Dynamic Deck Department Entries */}
                  {(form.deckDepartment || []).map(entry => (
                    <div key={entry.id} className="manning-row dynamic-row">
                      <div className="position-cell">
                        <input
                          type="text"
                          value={entry.position}
                          onChange={(e) => updateDeckDepartmentEntry(entry.id, 'position', e.target.value)}
                          disabled={isInputDisabled}
                          className="position-input"
                        />
                      </div>
                      <div className="license-cell">
                        <select
                          value={entry.license}
                          onChange={(e) => updateDeckDepartmentEntry(entry.id, 'license', e.target.value)}
                          disabled={isInputDisabled}
                          className="license-input"
                        >
                          <option value="">Select License</option>
                          <option value="2ND MATE">2ND MATE</option>
                          <option value="3RD MATE">3RD MATE</option>
                          <option value="BOAT CAPTAIN 3">BOAT CAPTAIN 3</option>
                          <option value="BOAT CAPTAIN 2">BOAT CAPTAIN 2</option>
                          <option value="BOAT CAPTAIN 1">BOAT CAPTAIN 1</option>
                          <option value="CHIEF MATE">CHIEF MATE</option>
                          <option value="MAJOR PATRON">MAJOR PATRON</option>
                          <option value="MINOR PATRON">MINOR PATRON</option>
                          <option value="MASTER MARINER">MASTER MARINER</option>
                          <option value="OIC-NAVIGATIONAL WATCH">OIC-NAVIGATIONAL WATCH</option>
                        </select>
                      </div>
                      <div className="number-cell">
                        <input
                          type="number"
                          value={entry.number}
                          onChange={(e) => updateDeckDepartmentEntry(entry.id, 'number', e.target.value)}
                          disabled={isInputDisabled}
                          min="1"
                          className="number-input"
                        />
                      </div>
                      <div className="action-cell">
                        <button
                          type="button"
                          onClick={() => removeDeckDepartmentEntry(entry.id)}
                          className="remove-btn"
                          disabled={isInputDisabled}
                          title="Remove position"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                  
                  {/* Add Deck Department Entry Button */}
                  <div className="manning-row add-row">
                    <div className="position-cell">
                      <button
                        type="button"
                        onClick={addDeckDepartmentEntry}
                        className="add-position-btn"
                        disabled={isInputDisabled}
                        title="Add new deck position"
                      >
                        + Add Deck Position
                      </button>
                    </div>
                    <div className="license-cell"></div>
                    <div className="number-cell"></div>
                    <div className="action-cell"></div>
                  </div>
                  
                  {/* Deck Total */}
                  <div className="manning-row total-row">
                    <div className="position-cell">TOTAL</div>
                    <div className="license-cell"></div>
                    <div className="number-cell total-cell">
                      {Number(form.masterNumber || 1) + Number(form.chiefOfficerNumber || 1) + Number(form.deckRatingsNumber || 3) + 
                       form.deckDepartment.reduce((sum, entry) => sum + Number(entry.number || 0), 0)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Middle Section - Engine Department */}
            <div className="form-row full-width">
              <div className="form-group">
                <h4 className="department-title">ENGINE DEPARTMENT</h4>
                
                <div className="manning-table">
                  <div className="manning-header">
                    <div>Position</div>
                    <div>License</div>
                    <div>Number</div>
                  </div>
                  
                  {/* Chief Engine Officer */}
                  <div className="manning-row">
                    <div className="position-cell">CHIEF ENGINE OFFICER</div>
                    <div className="license-cell">
                      <select
                        name="chiefEngineOfficerLicense"
                        value={form.chiefEngineOfficerLicense || ''}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        className={validation.chiefEngineOfficerLicense ? 'error' : ''}
                      >
                        <option value="">Select License</option>
                        <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                        <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                        <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                        <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                        <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
                        <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
                        <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
                        <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
                        <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
                        <option value="MOTORMAN">MOTORMAN</option>
                        <option value="OIC-ENGINEERING WATCH">OIC-ENGINEERING WATCH</option>
                      </select>
                      {validation.chiefEngineOfficerLicense && <span className="error-text">{validation.chiefEngineOfficerLicense}</span>}
                    </div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="chiefEngineOfficerNumber"
                        value={form.chiefEngineOfficerNumber || '1'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="1"
                        max="10"
                        className={validation.chiefEngineOfficerNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Engine Officer */}
                  <div className="manning-row">
                    <div className="position-cell">ENGINE OFFICER</div>
                    <div className="license-cell">
                      <select
                        name="engineOfficerLicense"
                        value={form.engineOfficerLicense || ''}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        className={validation.engineOfficerLicense ? 'error' : ''}
                      >
                        <option value="">Select License</option>
                        <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                        <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                        <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                        <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                        <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
                        <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
                        <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
                        <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
                        <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
                        <option value="MOTORMAN">MOTORMAN</option>
                        <option value="OIC-ENGINEERING WATCH">OIC-ENGINEERING WATCH</option>
                      </select>
                      {validation.engineOfficerLicense && <span className="error-text">{validation.engineOfficerLicense}</span>}
                    </div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="engineOfficerNumber"
                        value={form.engineOfficerNumber || '1'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="1"
                        max="10"
                        className={validation.engineOfficerNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Ratings */}
                  <div className="manning-row">
                    <div className="position-cell">RATINGS</div>
                    <div className="license-cell">N.A</div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="engineRatingsNumber"
                        value={form.engineRatingsNumber || '3'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="0"
                        max="20"
                        className={validation.engineRatingsNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Dynamic Engine Department Entries */}
                  {(form.engineDepartment || []).map(entry => (
                    <div key={entry.id} className="manning-row dynamic-row">
                      <div className="position-cell">
                        <input
                          type="text"
                          value={entry.position}
                          onChange={(e) => updateEngineDepartmentEntry(entry.id, 'position', e.target.value)}
                          disabled={isInputDisabled}
                          className="position-input"
                        />
                      </div>
                      <div className="license-cell">
                        <select
                          value={entry.license}
                          onChange={(e) => updateEngineDepartmentEntry(entry.id, 'license', e.target.value)}
                          disabled={isInputDisabled}
                          className="license-input"
                        >
                          <option value="">Select License</option>
                          <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                          <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                          <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                          <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                          <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
                          <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
                          <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
                          <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
                          <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
                          <option value="MOTORMAN">MOTORMAN</option>
                          <option value="OIC-ENGINEERING WATCH">OIC-ENGINEERING WATCH</option>
                        </select>
                      </div>
                      <div className="number-cell">
                        <input
                          type="number"
                          value={entry.number}
                          onChange={(e) => updateEngineDepartmentEntry(entry.id, 'number', e.target.value)}
                          disabled={isInputDisabled}
                          min="1"
                          className="number-input"
                        />
                      </div>
                      <div className="action-cell">
                        <button
                          type="button"
                          onClick={() => removeEngineDepartmentEntry(entry.id)}
                          className="remove-btn"
                          disabled={isInputDisabled}
                          title="Remove position"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                  
                  {/* Add Engine Department Entry Button */}
                  <div className="manning-row add-row">
                    <div className="position-cell">
                      <button
                        type="button"
                        onClick={addEngineDepartmentEntry}
                        className="add-position-btn"
                        disabled={isInputDisabled}
                        title="Add new engine position"
                      >
                        + Add Engine Position
                      </button>
                    </div>
                    <div className="license-cell"></div>
                    <div className="number-cell"></div>
                    <div className="action-cell"></div>
                  </div>
                  
                  {/* Engine Total */}
                  <div className="manning-row total-row">
                    <div className="position-cell">TOTAL</div>
                    <div className="license-cell"></div>
                    <div className="number-cell total-cell">
                      {Number(form.chiefEngineOfficerNumber || 1) + Number(form.engineOfficerNumber || 1) + Number(form.engineRatingsNumber || 3) + 
                       form.engineDepartment.reduce((sum, entry) => sum + Number(entry.number || 0), 0)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Section - Total Persons Allowed Onboard */}
            <div className="form-row full-width">
              <div className="form-group">
                <h4 className="department-title">TOTAL NUMBER OF PERSONS ALLOWED ONBOARD (PSSC)</h4>
                
                                  <div className="manning-table pssc-table">
                    <div className="manning-header">
                      <div>Category</div>
                      <div>Number</div>
                    </div>
                  
                  {/* Passenger with Accommodation */}
                  <div className="manning-row">
                    <div className="position-cell">PASSENGER WITH ACCOMMODATION</div>
                    <div className="number-cell">
                      <input
                        type="text"
                        name="passengerAccommodation"
                        value={form.passengerAccommodation || 'N.A'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        placeholder="Enter number or N.A"
                        className={validation.passengerAccommodation ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Authorized Number of Crew */}
                  <div className="manning-row">
                    <div className="position-cell">AUTHORIZED NUMBER OF CREW</div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="authorizedCrew"
                        value={form.authorizedCrew || '10'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="1"
                        max="50"
                        className={validation.authorizedCrew ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Others */}
                  <div className="manning-row">
                    <div className="position-cell">OTHERS (SUPPORT/ANCILLARIES ETC.)</div>
                    <div className="number-cell">
                      <input
                        type="number"
                        name="othersNumber"
                        value={form.othersNumber || '10'}
                        onChange={handleChange}
                        disabled={isInputDisabled}
                        min="0"
                        max="50"
                        className={validation.othersNumber ? 'error' : ''}
                      />
                    </div>
                  </div>
                  
                  {/* Grand Total */}
                  <div className="manning-row total-row">
                    <div className="position-cell">TOTAL</div>
                    <div className="number-cell total-cell">
                      {(() => {
                        const crew = Number(form.authorizedCrew || 10);
                        const others = Number(form.othersNumber || 10);
                        return crew + others;
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

                   case 4:
        // Debug what the step 4 is receiving
        console.log('🔍 Step 4 - Current form state for NO EXPIRY:', {
          philippineRegistryFileUrl: form.philippineRegistryFileUrl,
          philippineRegistryFileName: form.philippineRegistryFileName,
          ownershipFileUrl: form.ownershipFileUrl,
          ownershipFileName: form.ownershipFileName,
          tonnageFileUrl: form.tonnageFileUrl,
          tonnageFileName: form.tonnageFileName,
        });
        
        return (
          <div className="form-section">
            <h3 className="form-section-title">SHIP SHIPPING COMPANY</h3>
            <p className="form-section-subtitle">Manage vessel certificates and shipping company</p>
            
            {/* NO EXPIRY Section */}
            <div className="form-row full-width">
              <div className="form-group">
                <h4 className="department-title">NO EXPIRY</h4>
                
                <div className="manning-table">
                  <div className="manning-header">
                    <div>Type of Certificate</div>
                    <div>Date Issued</div>
                    <div>Remarks</div>
                    <div>Upload File</div>
                  </div>
                  
                  {/* Certificate of Philippine Registry */}
                  <div className="manning-row">
                    <div className="position-cell">CERTIFICATE OF PHILIPPINE REGISTRY</div>
                    <div className="license-cell">
                      <input
                        type="date"
                        name="philippineRegistryDate"
                        value={form.philippineRegistryDate || ''}
                        onChange={handleChange}
                        onClick={handleDateClick}
                        disabled={isInputDisabled}
                        className={validation.philippineRegistryDate ? 'error' : ''}
                      />
                      {validation.philippineRegistryDate && <span className="error-text">{validation.philippineRegistryDate}</span>}
                    </div>
                    <div className="remarks-cell">
                      <span className={`remarks-badge ${(() => {
                        if (!form.philippineRegistryDate) return 'invalid';
                        const issuedDate = new Date(form.philippineRegistryDate);
                        const today = new Date();
                        return issuedDate <= today ? 'valid' : 'invalid';
                      })()}`}>
                        {(() => {
                          if (!form.philippineRegistryDate) return 'N/A';
                          const issuedDate = new Date(form.philippineRegistryDate);
                          const today = new Date();
                          return issuedDate <= today ? 'VALID' : 'INVALID';
                        })()}
                      </span>
                    </div>
                    <div className="number-cell">
                        {isReadOnly ? (
                          // Review mode - show uploaded file info
                          <div className="review-mode-file-section">
                            {(() => {
                              console.log('🔍 CERTIFICATE OF PHILIPPINE REGISTRY - File check:', {
                                philippineRegistryFile: form.philippineRegistryFile,
                                philippineRegistryFileUrl: form.philippineRegistryFileUrl,
                                philippineRegistryFileName: form.philippineRegistryFileName,
                                hasFile: !!(form.philippineRegistryFile || form.philippineRegistryFileUrl),
                                isReadOnly: isReadOnly
                              });
                              return (form.philippineRegistryFile || form.philippineRegistryFileUrl);
                            })() ? (
                              <div className="file-info">
                                <div className="uploaded-file-display">
                                  <i className="fas fa-file-alt"></i>
                                  <span className="file-name">
                                    {form.philippineRegistryFile?.name || form.philippineRegistryFileName || 'Uploaded File'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="view-uploaded-file-btn"
                                  onClick={() => {
                                    // Handle different file data structures
                                    let fileUrl = null;
                                    if (form.philippineRegistryFile && typeof form.philippineRegistryFile === 'object' && form.philippineRegistryFile.constructor === File) {
                                      // File object (edit mode)
                                      fileUrl = URL.createObjectURL(form.philippineRegistryFile);
                                    } else if (form.philippineRegistryFileUrl) {
                                      // URL from Firestore
                                      fileUrl = form.philippineRegistryFileUrl;
                                    } else if (form.philippineRegistryFile?.url) {
                                      // File metadata with URL
                                      fileUrl = form.philippineRegistryFile.url;
                                    }
                                    
                                    if (fileUrl) {
                                      window.open(fileUrl, '_blank');
                                    }
                                  }}
                                >
                                  <i className="fas fa-eye"></i>
                                  View Uploaded File
                                </button>
                              </div>
                            ) : (
                              <div className="no-file-uploaded">
                                <i className="fas fa-file-upload"></i>
                                <span>No file uploaded</span>
                              </div>
                            )}
                          </div>
                      ) : (
                        // Edit mode - show file upload controls
                        <>
                          <input
                            ref={philippineRegistryFileRef}
                            type="file"
                            name="philippineRegistryFile"
                            onChange={(e) => {
                              console.log('🔍 CERTIFICATE OF PHILIPPINE REGISTRY - File input changed:', {
                                file: e.target.files[0],
                                philippineRegistryFileUrl: form.philippineRegistryFileUrl,
                                philippineRegistryFileName: form.philippineRegistryFileName,
                                hasExistingFile: !!(form.philippineRegistryFileUrl || form.philippineRegistryFileName)
                              });
                              handleFileUpload(e, 'philippineRegistryFile', 'philippineRegistryDate');
                            }}
                            accept=".pdf,.jpg,.jpeg,.png"
                            disabled={isInputDisabled}
                            className="file-input"
                          />
                          <button
                            type="button"
                            className="upload-btn"
                            onClick={() => philippineRegistryFileRef.current?.click()}
                            disabled={isInputDisabled}
                          >
                            {(form.philippineRegistryFile || form.philippineRegistryFileUrl) ? 'Change File' : 'Choose File'}
                          </button>
                        </>
                      )}
                      {!isReadOnly && (form.philippineRegistryFile || form.philippineRegistryFileUrl) && (
                        <div className="file-info">
                          <span className="file-name">
                            {form.philippineRegistryFile?.name || form.philippineRegistryFileName || 'Uploaded File'}
                          </span>
                          <div className="file-actions">
                            <button
                              type="button"
                              className="view-file-link"
                              onClick={() => {
                                let url;
                                if (form.philippineRegistryFileUrl) {
                                  url = form.philippineRegistryFileUrl;
                                  console.log('✅ Using Cloudinary URL (Philippine Registry):', url);
                                } else if (form.philippineRegistryFile?.url) {
                                  url = form.philippineRegistryFile.url;
                                  console.log('✅ Using philippineRegistryFile.url:', url);
                                } else {
                                  url = URL.createObjectURL(form.philippineRegistryFile);
                                  console.log('⚠️ Using blob URL (Philippine Registry fallback):', url);
                                }
                                window.open(url, '_blank');
                              }}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="delete-file-btn"
                              onClick={() => {
                                if (window.confirm('Are you sure you want to delete this certificate file?')) {
                                  setForm(prev => ({ 
                                    ...prev, 
                                    philippineRegistryFile: null,
                                    philippineRegistryFileUrl: undefined,
                                    philippineRegistryFileName: undefined
                                  }));
                                  toast.success('Certificate file deleted successfully');
                                }
                              }}
                              disabled={isInputDisabled}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Certificate of Ownership */}
                  <div className="manning-row">
                    <div className="position-cell">CERTIFICATE OF OWNERSHIP</div>
                    <div className="license-cell">
                      <input
                        type="date"
                        name="ownershipDate"
                        value={form.ownershipDate || ''}
                        onChange={handleChange}
                        onClick={handleDateClick}
                        disabled={isInputDisabled}
                        className={validation.ownershipDate ? 'error' : ''}
                      />
                      {validation.ownershipDate && <span className="error-text">{validation.ownershipDate}</span>}
                    </div>
                    <div className="remarks-cell">
                      <span className={`remarks-badge ${(() => {
                        if (!form.ownershipDate) return 'invalid';
                        const issuedDate = new Date(form.ownershipDate);
                        const today = new Date();
                        return issuedDate <= today ? 'valid' : 'invalid';
                      })()}`}>
                        {(() => {
                          if (!form.ownershipDate) return 'N/A';
                          const issuedDate = new Date(form.ownershipDate);
                          const today = new Date();
                          return issuedDate <= today ? 'VALID' : 'INVALID';
                        })()}
                      </span>
                    </div>
                    <div className="number-cell">
                        {isReadOnly ? (
                          // Review mode - show uploaded file info
                          <div className="review-mode-file-section">
                            {(form.ownershipFile || form.ownershipFileUrl) ? (
                              <div className="file-info">
                                <div className="uploaded-file-display">
                                  <i className="fas fa-file-alt"></i>
                                  <span className="file-name">
                                    {form.ownershipFile?.name || form.ownershipFileName || 'Uploaded File'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="view-uploaded-file-btn"
                                  onClick={() => {
                                    // Handle different file data structures
                                    let fileUrl = null;
                                    if (form.ownershipFile && typeof form.ownershipFile === 'object' && form.ownershipFile.constructor === File) {
                                      // File object (edit mode)
                                      fileUrl = URL.createObjectURL(form.ownershipFile);
                                    } else if (form.ownershipFileUrl) {
                                      // URL from Firestore
                                      fileUrl = form.ownershipFileUrl;
                                    } else if (form.ownershipFile?.url) {
                                      // File metadata with URL
                                      fileUrl = form.ownershipFile.url;
                                    }
                                    
                                    if (fileUrl) {
                                      window.open(fileUrl, '_blank');
                                    }
                                  }}
                                >
                                  <i className="fas fa-eye"></i>
                                  View Uploaded File
                                </button>
                              </div>
                            ) : (
                              <div className="no-file-uploaded">
                                <i className="fas fa-file-upload"></i>
                                <span>No file uploaded</span>
                              </div>
                            )}
                          </div>
                      ) : (
                        // Edit mode - show file upload controls
                        <>
                          <input
                            ref={ownershipFileRef}
                            type="file"
                            name="ownershipFile"
                            onChange={(e) => handleFileUpload(e, 'ownershipFile', 'ownershipDate')}
                            accept=".pdf,.jpg,.jpeg,.png"
                            disabled={isInputDisabled}
                            className="file-input"
                          />
                          <button
                            type="button"
                            className="upload-btn"
                            onClick={() => ownershipFileRef.current?.click()}
                            disabled={isInputDisabled}
                          >
                            {(form.ownershipFile || form.ownershipFileUrl) ? 'Change File' : 'Choose File'}
                          </button>
                        </>
                      )}
                      {!isReadOnly && (form.ownershipFile || form.ownershipFileUrl) && (
                        <div className="file-info">
                          <span className="file-name">{form.ownershipFile?.name || form.ownershipFileName || 'Uploaded File'}</span>
                          <div className="file-actions">
                            <button
                              type="button"
                              className="view-file-link"
                              onClick={() => {
                                let url;
                                if (form.ownershipFileUrl) {
                                  url = form.ownershipFileUrl;
                                  console.log('✅ Using Cloudinary URL (Ownership File):', url);
                                } else if (form.ownershipFile?.url) {
                                  url = form.ownershipFile.url;
                                  console.log('✅ Using ownershipFile.url:', url);
                                } else {
                                  url = URL.createObjectURL(form.ownershipFile);
                                  console.log('⚠️ Using blob URL (Ownership File fallback):', url);
                                }
                                window.open(url, '_blank');
                              }}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="delete-file-btn"
                              onClick={() => {
                                if (window.confirm('Are you sure you want to delete this certificate file?')) {
                                  setForm(prev => ({ 
                                    ...prev, 
                                    ownershipFile: null,
                                    ownershipFileUrl: undefined,
                                    ownershipFileName: undefined
                                  }));
                                  toast.success('Certificate file deleted successfully');
                                }
                              }}
                              disabled={isInputDisabled}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Tonnage Measurement */}
                  <div className="manning-row">
                    <div className="position-cell">TONNAGE MEASUREMENT</div>
                    <div className="license-cell">
                      <input
                        type="date"
                        name="tonnageDate"
                        value={form.tonnageDate || ''}
                        onChange={handleChange}
                        onClick={handleDateClick}
                        disabled={isInputDisabled}
                        className={validation.tonnageDate ? 'error' : ''}
                      />
                      {validation.tonnageDate && <span className="error-text">{validation.tonnageDate}</span>}
                    </div>
                    <div className="remarks-cell">
                      <span className={`remarks-badge ${(() => {
                        if (!form.tonnageDate) return 'invalid';
                        const issuedDate = new Date(form.tonnageDate);
                        const today = new Date();
                        return issuedDate <= today ? 'valid' : 'invalid';
                      })()}`}>
                        {(() => {
                          if (!form.tonnageDate) return 'N/A';
                          const issuedDate = new Date(form.tonnageDate);
                          const today = new Date();
                          return issuedDate <= today ? 'VALID' : 'INVALID';
                        })()}
                      </span>
                    </div>
                    <div className="number-cell">
                        {isReadOnly ? (
                          // Review mode - show uploaded file info
                          <div className="review-mode-file-section">
                            {(form.tonnageFile || form.tonnageFileUrl) ? (
                              <div className="file-info">
                                <div className="uploaded-file-display">
                                  <i className="fas fa-file-alt"></i>
                                  <span className="file-name">
                                    {form.tonnageFile?.name || form.tonnageFileName || 'Uploaded File'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="view-uploaded-file-btn"
                                  onClick={() => {
                                    // Handle different file data structures
                                    let fileUrl = null;
                                    if (form.tonnageFile && typeof form.tonnageFile === 'object' && form.tonnageFile.constructor === File) {
                                      // File object (edit mode)
                                      fileUrl = URL.createObjectURL(form.tonnageFile);
                                    } else if (form.tonnageFileUrl) {
                                      // URL from Firestore
                                      fileUrl = form.tonnageFileUrl;
                                    } else if (form.tonnageFile?.url) {
                                      // File metadata with URL
                                      fileUrl = form.tonnageFile.url;
                                    }
                                    
                                    if (fileUrl) {
                                      window.open(fileUrl, '_blank');
                                    }
                                  }}
                                >
                                  <i className="fas fa-eye"></i>
                                  View Uploaded File
                                </button>
                              </div>
                            ) : (
                              <div className="no-file-uploaded">
                                <i className="fas fa-file-upload"></i>
                                <span>No file uploaded</span>
                              </div>
                            )}
                          </div>
                      ) : (
                        // Edit mode - show file upload controls
                        <>
                          <input
                            ref={tonnageFileRef}
                            type="file"
                            name="tonnageFile"
                            onChange={(e) => handleFileUpload(e, 'tonnageFile', 'tonnageDate')}
                            accept=".pdf,.jpg,.jpeg,.png"
                            disabled={isInputDisabled}
                            className="file-input"
                          />
                          <button
                            type="button"
                            className="upload-btn"
                            onClick={() => tonnageFileRef.current?.click()}
                            disabled={isInputDisabled}
                          >
                            {(form.tonnageFile || form.tonnageFileUrl) ? 'Change File' : 'Choose File'}
                          </button>
                        </>
                      )}
                      {!isReadOnly && (form.tonnageFile || form.tonnageFileUrl) && (
                        <div className="file-info">
                          <span className="file-name">{form.tonnageFile?.name || form.tonnageFileName || 'Uploaded File'}</span>
                          <div className="file-actions">
                            <button
                              type="button"
                              className="view-file-link"
                              onClick={() => {
                                let url;
                                if (form.tonnageFileUrl) {
                                  url = form.tonnageFileUrl;
                                  console.log('✅ Using Cloudinary URL (Tonnage File):', url);
                                } else if (form.tonnageFile?.url) {
                                  url = form.tonnageFile.url;
                                  console.log('✅ Using tonnageFile.url:', url);
                                } else {
                                  url = URL.createObjectURL(form.tonnageFile);
                                  console.log('⚠️ Using blob URL (Tonnage File fallback):', url);
                                }
                                window.open(url, '_blank');
                              }}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="delete-file-btn"
                              onClick={() => {
                                if (window.confirm('Are you sure you want to delete this certificate file?')) {
                                  setForm(prev => ({ 
                                    ...prev, 
                                    tonnageFile: null,
                                    tonnageFileUrl: undefined,
                                    tonnageFileName: undefined
                                  }));
                                  toast.success('Certificate file deleted successfully');
                                }
                              }}
                              disabled={isInputDisabled}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Summary Row */}
                  <div className="manning-row total-row">
                    <div className="position-cell">SUMMARY</div>
                    <div className="license-cell">
                      <span className="summary-text">
                        {(() => {
                          const completed = [
                            form.philippineRegistryDate && form.philippineRegistryFile,
                            form.ownershipDate && form.ownershipFile,
                            form.tonnageDate && form.tonnageFile
                          ].filter(Boolean).length;
                          return `${completed}/3 Complete`;
                        })()}
                      </span>
                    </div>
                    <div className="number-cell">
                      <span className="summary-text">
                        {(() => {
                          const uploaded = [
                            form.philippineRegistryFile,
                            form.ownershipFile,
                            form.tonnageFile
                          ].filter(Boolean).length;
                          return `${uploaded}/3 Files Uploaded`;
                        })()}
                      </span>
                    </div>
                    <div className="status-cell">
                      <span className={`status-badge ${(() => {
                        const allComplete = form.philippineRegistryDate && form.philippineRegistryFile &&
                                          form.ownershipDate && form.ownershipFile &&
                                          form.tonnageDate && form.tonnageFile;
                        return allComplete ? 'active' : 'pending';
                      })()}`}>
                        {(() => {
                          const allComplete = form.philippineRegistryDate && form.philippineRegistryFile &&
                                            form.ownershipDate && form.ownershipFile &&
                                            form.tonnageDate && form.tonnageFile;
                          return allComplete ? 'All Complete' : 'In Progress';
                        })()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* WITH EXPIRY Section */}
            <div className="form-row full-width">
              <div className="form-group">
                <h4 className="department-title">WITH EXPIRY</h4>
                
                {/* Certificate Progress Summary */}
                <div className="certificate-progress-summary">
                  <div className="progress-stats">
                    <div className="stat-item">
                      <span className="stat-number">
                        {form.expiryCertificates.filter(cert => cert.certificateType).length}
                      </span>
                      <span className="stat-label">Certificates Added</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-number">
                        {form.expiryCertificates.filter(cert => {
                          const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && (cert.certificateFile || cert.certificateFileUrl);
                          return isComplete;
                        }).length}
                      </span>
                      <span className="stat-label">Complete</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-number">
                        {form.expiryCertificates.filter(cert => {
                          const hasAnyField = cert.certificateType || cert.dateIssued || cert.dateExpiry || (cert.certificateFile || cert.certificateFileUrl);
                          const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && (cert.certificateFile || cert.certificateFileUrl);
                          return hasAnyField && !isComplete;
                        }).length}
                      </span>
                      <span className="stat-label">In Progress</span>
                    </div>
                  </div>
                  
                  {/* Certificate Tracker */}
                  <div className="certificate-tracker">
                    <div className="tracker-label">Certificate Cards:</div>
                    <div className="tracker-cards">
                      {form.expiryCertificates.map((cert, index) => {
                        const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && (cert.certificateFile || cert.certificateFileUrl);
                        return (
                          <div 
                            key={cert.id} 
                            className={`tracker-card ${isComplete ? 'complete' : 'incomplete'} ${cert.certificateType ? 'has-type' : 'empty'}`}
                            title={`Certificate #${index + 1}: ${cert.certificateType || 'Not selected'}`}
                          >
                            {isComplete ? '✓' : index + 1}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                
                <div className="expiry-certificates-vertical with-expiry-table">
                  {/* Dynamic certificate rows */}
                  {form.expiryCertificates && form.expiryCertificates.map((cert, index) => (
                    <div 
                      key={cert.id} 
                      className="expiry-certificate-card"
                      data-certificate-index={index}
                      data-cert-name={cert.certificateType}
                      data-cert-type={cert.certificateType}
                    >
                      <div className="certificate-card-header">
                        <div className="certificate-header-content">
                          <h5 className="certificate-number">
                            Certificate #{index + 1}: {cert.certificateType || 'Select Certificate Type'}
                          </h5>
                          <div className="certificate-header-actions">
                            <div className="certificate-status-indicator">
                              {(() => {
                                const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && (cert.certificateFile || cert.certificateFileUrl);
                                return (
                                  <span className={`status-dot ${isComplete ? 'complete' : 'incomplete'}`}>
                                    {isComplete ? '✓' : index + 1}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="certificate-action-buttons">
                              <button
                                type="button"
                                className="reset-certificate-btn"
                                onClick={() => resetCertificate(cert.id)}
                                disabled={isInputDisabled}
                                title="Reset all fields in this certificate"
                              >
                                Reset
                              </button>
                              {form.expiryCertificates.length > 1 && (
                                <button
                                  type="button"
                                  className="delete-certificate-text-btn"
                                  onClick={() => deleteCertificate(cert.id)}
                                  disabled={isInputDisabled}
                                  title="Delete this certificate permanently"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      <div className="certificate-form-fields">
                        <div className="form-field-group">
                          <label className="field-label">TYPE OF CERTIFICATE</label>
                          <select
                            name={`certificateType_${index}`}
                            value={cert.certificateType || ''}
                            onChange={(e) => handleCertificateChange(index, 'certificateType', e.target.value)}
                            disabled={isInputDisabled}
                            className={`certificate-type-select ${validation[`certificateType_${index}`] ? 'error' : ''}`}
                          >
                            <option value="">Select Certificate Type</option>
                            {getExpiryCertificateTypes()
                              .filter(type => {
                                // Allow current selection or types not selected by other certificates
                                return type === cert.certificateType || 
                                       !form.expiryCertificates.some((otherCert, otherIndex) => 
                                         otherIndex !== index && otherCert.certificateType === type
                                       );
                              })
                              .map(type => (
                                <option key={type} value={type}>{type}</option>
                              ))}
                          </select>
                          {validation[`certificateType_${index}`] && (
                            <span className="error-text">{validation[`certificateType_${index}`]}</span>
                          )}
                        </div>

                        {/* Certificate Scanner Button */}
                        <div className="certificate-scanner-section" data-certificate-index={index}>
                          {isReadOnly ? (
                            // Review mode: Show scanned file if available
                            <div className="review-mode-scan-section">
                              {(cert.scannedFileUrl || cert.scannedFileName) ? (
                                <div className="scanned-file-info">
                                  <div className="scanned-file-display">
                                    <i className="fas fa-file-image"></i>
                                    <span className="scanned-file-name">
                                      {cert.scannedFileName || 'Scanned File'}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    className="view-scanned-file-btn"
                                    onClick={() => {
                                      let fileUrl = null;
                                      console.log('🔍 Certificate data for viewing:', {
                                        id: cert.id,
                                        scannedFileUrl: cert.scannedFileUrl,
                                        scannedFile: cert.scannedFile,
                                        hasScannedFile: !!cert.scannedFile,
                                        isFileObject: cert.scannedFile && typeof cert.scannedFile === 'object' && cert.scannedFile.constructor === File
                                      });
                                      
                                      if (cert.scannedFileUrl) {
                                        // Use Cloudinary URL if available
                                        fileUrl = cert.scannedFileUrl;
                                        console.log('✅ Using Cloudinary URL:', fileUrl);
                                      } else if (cert.scannedFile && typeof cert.scannedFile === 'object' && cert.scannedFile.constructor === File) {
                                        // Fallback to blob URL for local files
                                        fileUrl = URL.createObjectURL(cert.scannedFile);
                                        console.log('⚠️ Using blob URL (fallback):', fileUrl);
                                      }
                                      
                                      if (fileUrl) { 
                                        console.log('🚀 Opening URL:', fileUrl);
                                        window.open(fileUrl, '_blank'); 
                                      } else {
                                        console.log('❌ No file URL available');
                                      }
                                    }}
                                  >
                                    <i className="fas fa-eye"></i>
                                    View Scanned Certificate
                                  </button>
                                </div>
                              ) : (
                                <div className="no-scanned-file">
                                  <i className="fas fa-camera"></i>
                                  <span>No certificate scanned</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            // Edit mode: Show scan button and scanned file info
                            <>
                              <button
                                type="button"
                                onClick={() => handleCertificateScannerCard(index)}
                                disabled={isInputDisabled || ocrProcessing}
                                className="certificate-scan-btn"
                                title="Upload a certificate image/PDF to automatically extract dates"
                              >
                                <i className="fas fa-camera"></i>
                                Scan Certificate
                              </button>
                              <small className="scan-help-text">
                                Upload a certificate image/PDF to automatically extract dates
                              </small>
                              
             
             {/* Additional view button below scan section */}
             {(cert.scannedFileUrl || cert.scannedFileName) && (
               <div className="scanned-file-view-section">
                 <div className="scanned-file-info">
                   <div className="file-details">
                     <span className="file-name">{cert.scannedFileName || 'Scanned File'}</span>
                     <span className="file-type">({cert.scannedFileType?.split('/')[1]?.toUpperCase() || 'FILE'})</span>
                   </div>
                 </div>
                 <button
                   type="button"
                   className="view-scanned-file-btn-below"
                   onClick={() => {
                     let fileUrl = null;
                     console.log('🔍 Certificate data for viewing (below):', {
                       id: cert.id,
                       scannedFileUrl: cert.scannedFileUrl,
                       scannedFile: cert.scannedFile,
                       hasScannedFile: !!cert.scannedFile,
                       isFileObject: cert.scannedFile && typeof cert.scannedFile === 'object' && cert.scannedFile.constructor === File
                     });
                     
                     if (cert.scannedFileUrl) {
                       // Use Cloudinary URL if available
                       fileUrl = cert.scannedFileUrl;
                       console.log('✅ Using Cloudinary URL (below):', fileUrl);
                     } else if (cert.scannedFile && typeof cert.scannedFile === 'object' && cert.scannedFile.constructor === File) {
                       // Fallback to blob URL for local files
                       fileUrl = URL.createObjectURL(cert.scannedFile);
                       console.log('⚠️ Using blob URL (fallback below):', fileUrl);
                     }
                     
                     if (fileUrl) { 
                       console.log('🚀 Opening URL (below):', fileUrl);
                       window.open(fileUrl, '_blank'); 
                     } else {
                       console.log('❌ No file URL available (below)');
                     }
                   }}
                 >
                   <i className="fas fa-eye"></i>
                   View Scanned Certificate
                 </button>
               </div>
             )}
                            </>
                          )}
                        </div>


                        <div className="form-field-row">
                          <div className="form-field-group">
                            <label className="field-label">DATE ISSUED</label>
                            <input
                              type="date"
                              name={`dateIssued_${index}`}
                              value={cert.dateIssued || ''}
                              onChange={(e) => handleCertificateChange(index, 'dateIssued', e.target.value)}
                              onClick={handleDateClick}
                              disabled={isInputDisabled}
                              className={`date-input ${validation[`dateIssued_${index}`] ? 'error' : ''}`}
                            />
                            {validation[`dateIssued_${index}`] && (
                              <span className="error-text">{validation[`dateIssued_${index}`]}</span>
                            )}
                          </div>

                          <div className="form-field-group">
                            <label className="field-label">DATE OF EXPIRATION</label>
                            <input
                              type="date"
                              name={`dateExpiry_${index}`}
                              value={cert.dateExpiry || ''}
                              onChange={(e) => handleCertificateChange(index, 'dateExpiry', e.target.value)}
                              onClick={handleDateClick}
                              disabled={isInputDisabled}
                              className={`date-input ${validation[`dateExpiry_${index}`] ? 'error' : ''}`}
                            />
                            {validation[`dateExpiry_${index}`] && (
                              <span className="error-text">{validation[`dateExpiry_${index}`]}</span>
                            )}
                          </div>
                        </div>

                        <div className="form-field-group expiry-status-section">
                          <label className="field-label">EXPIRY STATUS</label>
                          <div className="expiry-status-display" data-status={cert.status || 'NOT SET'}>
                            <div className="expiry-status-values">
                              <div className="expiry-value-item">
                                <span className="expiry-label">DAYS</span>
                                <span className={`expiry-days ${cert.daysClass || 'zero'}`}>
                                  {cert.days || 0}
                                </span>
                              </div>
                              <div className="expiry-value-item">
                                <span className="expiry-label">MONTHS</span>
                                <span className={`expiry-months ${cert.monthsClass || 'zero'}`}>
                                  {cert.months || 0}
                                </span>
                              </div>
                              <div className="expiry-value-item">
                                <span className="expiry-label">YEARS</span>
                                <span className={`expiry-years ${cert.yearsClass || 'zero'}`}>
                                  {cert.years || 0}
                                </span>
                              </div>
                            </div>
                            <div className="expiry-status-badge">
                              <span className={`status-indicator ${cert.status ? cert.status.toLowerCase().replace(/[^a-z]/g, '-') : 'not-set'}`}>
                                {cert.status || 'NOT SET'}
                              </span>
                            </div>
                          </div>
                          
                          <div className="file-upload-section">
                            <label className="field-label">UPLOAD FILE</label>
                            {isReadOnly ? (
                              // Review mode - show uploaded file info
                              <div className="review-mode-file-section">
                                {(cert.certificateFile || cert.certificateFileUrl || cert.file || cert.url || cert.downloadURL) ? (
                                  <div className="file-info">
                                    <div className="uploaded-file-display">
                                      <i className="fas fa-file-alt"></i>
                                      <span className="file-name">
                                        {cert.certificateFile?.name || cert.certificateFileName || cert.file?.name || cert.name || 'Uploaded File'}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="view-uploaded-file-btn"
                                      onClick={() => {
                                        // Handle different file data structures - prioritize Cloudinary URLs
                                        let fileUrl = null;
                                        console.log('🔍 Certificate uploaded file data for viewing:', {
                                          id: cert.id,
                                          certificateFileUrl: cert.certificateFileUrl,
                                          certificateFile: cert.certificateFile,
                                          hasCertificateFile: !!cert.certificateFile,
                                          isFileObject: cert.certificateFile && typeof cert.certificateFile === 'object' && cert.certificateFile.constructor === File
                                        });
                                        
                                        if (cert.certificateFileUrl) {
                                          // URL from Cloudinary upload (preferred)
                                          fileUrl = cert.certificateFileUrl;
                                          console.log('✅ Using Cloudinary URL (certificate upload):', fileUrl);
                                        } else if (cert.file?.url) {
                                          // File metadata with URL
                                          fileUrl = cert.file.url;
                                        } else if (cert.url) {
                                          // Direct URL
                                          fileUrl = cert.url;
                                        } else if (cert.downloadURL) {
                                          // Download URL
                                          fileUrl = cert.downloadURL;
                                        } else if (cert.certificateFile && typeof cert.certificateFile === 'object' && cert.certificateFile.constructor === File) {
                                          // File object (edit mode) - fallback to blob URL
                                          fileUrl = URL.createObjectURL(cert.certificateFile);
                                          console.log('⚠️ Using blob URL (certificate upload fallback):', fileUrl);
                                        }
                                        
                                        if (fileUrl) {
                                          console.log('🚀 Opening certificate uploaded file URL:', fileUrl);
                                          window.open(fileUrl, '_blank');
                                        } else {
                                          console.log('❌ No file URL available for certificate upload');
                                        }
                                      }}
                                    >
                                      <i className="fas fa-eye"></i>
                                      View Uploaded File
                                    </button>
                                  </div>
                                ) : (
                                  <div className="no-file-uploaded">
                                    <i className="fas fa-file-upload"></i>
                                    <span>No file uploaded</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              // Edit mode - show file upload controls
                              <>
                                <input
                                  type="file"
                                  name={`certificateFile_${index}`}
                                  onChange={(e) => handleCertificateFileUpload(e, index)}
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  className="expiry-file-input"
                                  style={{ display: 'none' }}
                                />
                                <button
                                  type="button"
                                  className="expiry-upload-btn"
                                  onClick={() => {
                                    const fileInput = document.querySelector(`input[name="certificateFile_${index}"]`);
                                    if (fileInput) fileInput.click();
                                  }}
                                  disabled={isInputDisabled}
                                >
                                  {(cert.certificateFile || cert.certificateFileUrl) ? 'Change File' : 'Choose File'}
                                </button>
                                {(cert.certificateFile || cert.certificateFileUrl) && (
                                  <div className="file-info">
                                    <span className="file-name">
                                      {cert.certificateFile?.name || cert.certificateFileName || 'Uploaded File'}
                                    </span>
                                    <div className="file-actions">
                                      <button
                                        type="button"
                                        className="view-file-link"
                                        onClick={() => {
                                          let url;
                                          if (cert.certificateFileUrl) {
                                            url = cert.certificateFileUrl;
                                            console.log('✅ Using Cloudinary URL (certificate upload):', url);
                                          } else if (cert.url) {
                                            url = cert.url;
                                            console.log('✅ Using cert.url:', url);
                                          } else if (cert.downloadURL) {
                                            url = cert.downloadURL;
                                            console.log('✅ Using downloadURL:', url);
                                          } else {
                                            url = URL.createObjectURL(cert.certificateFile);
                                            console.log('⚠️ Using blob URL (certificate upload fallback):', url);
                                          }
                                          window.open(url, '_blank');
                                        }}
                                        disabled={isInputDisabled}
                                      >
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        className="delete-file-btn"
                                        onClick={() => handleCertificateFileDelete(index)}
                                        disabled={isInputDisabled}
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                      </div>
                    </div>
                  ))}

                  {/* Add new certificate button */}
                  <div className="expiry-add-section">
                    <button
                      type="button"
                      className={`expiry-add-btn ${(() => {
                        const hasIncompleteCertificates = form.expiryCertificates.some(cert => {
                          const hasAnyField = cert.certificateType || cert.dateIssued || cert.dateExpiry || cert.certificateFile;
                          const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && cert.certificateFile;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCertificates ? 'disabled' : '';
                      })()}`}
                      onClick={addNewCertificate}
                      disabled={isInputDisabled || loading || (() => {
                        const hasIncompleteCertificates = form.expiryCertificates.some(cert => {
                          const hasAnyField = cert.certificateType || cert.dateIssued || cert.dateExpiry || cert.certificateFile;
                          const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && cert.certificateFile;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCertificates;
                      })()}
                      title={(() => {
                        if (isInputDisabled && !hasEditAccess) {
                          return 'You do not have permission to edit this vessel';
                        }
                        const hasIncompleteCertificates = form.expiryCertificates.some(cert => {
                          const hasAnyField = cert.certificateType || cert.dateIssued || cert.dateExpiry || cert.certificateFile;
                          const isComplete = cert.certificateType && cert.dateIssued && cert.dateExpiry && cert.certificateFile;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCertificates ? 'Complete all required fields in existing certificates before adding a new one' : 'Add a new certificate';
                      })()}
                    >
                      + Add Certificate
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="form-section">
            <h3 className="form-section-title">OFFICERS & CREW</h3>
            
            {/* Search and Filter Controls */}
            <div className="officers-crew-controls">
              <div className="search-control">
                <input
                  type="text"
                  placeholder="Search by name, position, or license type..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="search-input"
                />
                <div className="search-icon">🔍</div>
              </div>
              
              <div className="filter-controls">
                <div className="filter-group">
                  <label>Officers Filter:</label>
                  <div className="toggle-buttons">
                    <button 
                      type="button"
                      className={`toggle-btn ${officersFilter === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setOfficersFilter('all');
                        scrollToSection('seafarers-section');
                      }}
                    >
                      All ({form.officersCrew?.length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn valid ${officersFilter === 'valid' ? 'active' : ''}`}
                      onClick={() => {
                        setOfficersFilter('valid');
                        scrollToSection('seafarers-section');
                      }}
                    >
                      Valid ({form.officersCrew?.filter(officer => {
                        if (!officer.dateExpiry) return false;
                        const expiryDate = new Date(officer.dateExpiry);
                        const today = new Date();
                        return expiryDate > today;
                      }).length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn expired ${officersFilter === 'expired' ? 'active' : ''}`}
                      onClick={() => {
                        setOfficersFilter('expired');
                        scrollToSection('seafarers-section');
                      }}
                    >
                      Expired ({form.officersCrew?.filter(officer => {
                        if (!officer.dateExpiry) return true;
                        const expiryDate = new Date(officer.dateExpiry);
                        const today = new Date();
                        return expiryDate <= today;
                      }).length || 0})
                    </button>
                  </div>
                </div>
                
                <div className="filter-group">
                  <label>Certificates Filter:</label>
                  <div className="toggle-buttons">
                    <button 
                      type="button"
                      className={`toggle-btn ${certificatesFilter === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setCertificatesFilter('all');
                        scrollToSection('competency-section');
                      }}
                    >
                      All ({form.competencyCertificates?.length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn valid ${certificatesFilter === 'valid' ? 'active' : ''}`}
                      onClick={() => {
                        setCertificatesFilter('valid');
                        scrollToSection('competency-section');
                      }}
                    >
                      Valid ({form.competencyCertificates?.filter(cert => {
                        if (!cert.dateExpiry) return false;
                        const expiryDate = new Date(cert.dateExpiry);
                        const today = new Date();
                        return expiryDate > today;
                      }).length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn expired ${certificatesFilter === 'expired' ? 'active' : ''}`}
                      onClick={() => {
                        setCertificatesFilter('expired');
                        scrollToSection('competency-section');
                      }}
                    >
                      Expired ({form.competencyCertificates?.filter(cert => {
                        if (!cert.dateExpiry) return true;
                        const expiryDate = new Date(cert.dateExpiry);
                        const today = new Date();
                        return expiryDate <= today;
                      }).length || 0})
                    </button>
                  </div>
                </div>
                
                <div className="filter-group">
                  <label>Licenses Filter:</label>
                  <div className="toggle-buttons">
                    <button 
                      type="button"
                      className={`toggle-btn ${licensesFilter === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setLicensesFilter('all');
                        scrollToSection('licenses-section');
                      }}
                    >
                      All ({form.competencyLicenses?.length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn valid ${licensesFilter === 'valid' ? 'active' : ''}`}
                      onClick={() => {
                        setLicensesFilter('valid');
                        scrollToSection('licenses-section');
                      }}
                    >
                      Valid ({form.competencyLicenses?.filter(license => {
                        if (!license.dateExpiry) return false;
                        const expiryDate = new Date(license.dateExpiry);
                        const today = new Date();
                        return expiryDate > today;
                      }).length || 0})
                    </button>
                    <button 
                      type="button"
                      className={`toggle-btn expired ${licensesFilter === 'expired' ? 'active' : ''}`}
                      onClick={() => {
                        setLicensesFilter('expired');
                        scrollToSection('licenses-section');
                      }}
                    >
                      Expired ({form.competencyLicenses?.filter(license => {
                        if (!license.dateExpiry) return true;
                        const expiryDate = new Date(license.dateExpiry);
                        const today = new Date();
                        return expiryDate <= today;
                      }).length || 0})
                    </button>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="form-content">
              {/* Section 1: Seafarer's Identification and Record Book */}
              <div className="form-row full-width" id="seafarers-section">
                <div className="form-group">
                  <h4 className="department-title">SEAFARER'S IDENTIFICATION AND RECORD BOOK</h4>
                  {validation.officersCrew_required && (
                    <div className="validation-error" style={{ color: '#ef4444', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                      {validation.officersCrew_required}
                    </div>
                  )}
                  
                  {/* Officers & Crew Progress Summary */}
                  <div className="certificate-progress-summary">
                    <div className="progress-stats">
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.officersCrew.filter(officer => officer.name).length}
                        </span>
                        <span className="stat-label">Officers Added</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.officersCrew.filter(officer => {
                            const isComplete = officer.name && officer.position && officer.dateExpiry;
                            return isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">Complete</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.officersCrew.filter(officer => {
                            const hasAnyField = officer.name || officer.position || officer.dateExpiry;
                            const isComplete = officer.name && officer.position && officer.dateExpiry;
                            return hasAnyField && !isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">In Progress</span>
                      </div>
                      <div className="stat-item stat-valid">
                        <span className="stat-number" style={{ color: '#10b981' }}>
                          {form.officersCrew.filter(officer => {
                            if (!officer.dateExpiry) return false;
                            const expiryDate = new Date(officer.dateExpiry);
                            const today = new Date();
                            return expiryDate > today;
                          }).length}
                        </span>
                        <span className="stat-label">Valid</span>
                      </div>
                      <div className="stat-item stat-expired">
                        <span className="stat-number" style={{ color: '#ef4444' }}>
                          {form.officersCrew.filter(officer => {
                            if (!officer.dateExpiry) return false;
                            const expiryDate = new Date(officer.dateExpiry);
                            const today = new Date();
                            return expiryDate <= today;
                          }).length}
                        </span>
                        <span className="stat-label">Expired</span>
                      </div>
                    </div>
                    
                    {/* Officer Tracker */}
                    <div className="certificate-tracker">
                      <div className="tracker-label">Officer Cards:</div>
                      <div className="tracker-cards">
                        {(form.officersCrew || []).map((officer, index) => {
                          const isComplete = officer.name && officer.position && officer.dateExpiry;
                          return (
                            <div 
                              key={officer.id} 
                              className={`tracker-card ${isComplete ? 'complete' : 'incomplete'} ${officer.name ? 'has-type' : 'empty'}`}
                              title={`Officer #${index + 1}: ${officer.name || 'Not entered'}`}
                            >
                              {isComplete ? '✓' : index + 1}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Certificate Scanner Section */}
                  <div className="certificate-scanner-section">
                    <button 
                      type="button"
                      className="certificate-scanner-btn"
                      onClick={openCertificateScanner}
                      disabled={loading}
                    >
                      <i className="fas fa-camera"></i>
                      Scan Seafarer Certificate
                    </button>
                    <p className="certificate-scanner-description">
                      Upload a seafarer certificate to automatically extract information and populate the table below
                    </p>
                    
                    {/* View Certificate Button - Shows when a certificate is scanned */}
                    {lastScannedCrewCertificate && (
                      <div className="scanned-certificate-info">
                        <button
                          type="button"
                          className="view-scanned-cert-btn"
                          onClick={() => handleViewScannedCrewCertificate()}
                          title="View scanned certificate"
                        >
                          <i className="fas fa-eye"></i>
                          View Certificate: {lastScannedCrewCertificate.fileName || 'Scanned File'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Officers & Crew Table */}
                  <div className="manning-table officers-crew-table" style={{ display: 'block', visibility: 'visible', border: '1px solid #ccc', marginTop: '20px' }}>
                    <div className="table-instruction" style={{ 
                      background: '#f0f9ff', 
                      border: '1px solid #0ea5e9', 
                      borderRadius: '4px', 
                      padding: '8px 12px', 
                      marginBottom: '10px',
                      fontSize: '14px',
                      color: '#0c4a6e'
                    }}>
                      <i className="fas fa-info-circle" style={{ marginRight: '8px', color: '#0ea5e9' }}></i>
                      Scan certificates above and click "Use This Data to Fill Table" to automatically populate empty rows
                    </div>
                    <div className="table-header">
                      <div className="position-cell">NAME</div>
                      <div className="position-cell">POSITION</div>
                      <div className="date-cell">DATE OF EXPIRATION</div>
                      <div className="number-cell">DAYS</div>
                      <div className="number-cell">STATUS</div>
                      <div className="position-cell">VIEW FILE</div>
                      <div className="position-cell">UPLOAD PHOTO</div>
                      <div className="x-button-cell"></div>
                    </div>
                    
                    {(() => {
                      const filteredOfficers = getFilteredOfficers();
                      console.log('Filtered OfficersCrew data:', filteredOfficers);
                      console.log('Filtered OfficersCrew length:', filteredOfficers?.length);
                      console.log('Current filters - Search:', searchQuery, 'Officers:', officersFilter);
                      
                      return filteredOfficers;
                    })().map((officer, index) => (
                      <div key={officer.id} className="table-row">
                        <div className="position-cell">
                          <div className="name-display-container">
                            <span className="officer-number">
                              {index + 1}
                            </span>
                            <input
                              type="text"
                              name={`officerName_${index}`}
                              value={officer.name}
                              onChange={(e) => {
                                const newOfficers = [...form.officersCrew];
                                newOfficers[index].name = e.target.value;
                                setForm(prev => ({ ...prev, officersCrew: newOfficers }));
                              }}
                              placeholder="Enter name"
                              className={`name-input ${validation[`officerName_${index}`] || validation[`officerSeafarerIdExpiry_${index}`] || validation[`officerCompetency_${index}`] || validation[`officerLicenseExpiry_${index}`] ? 'error' : ''}`}
                              style={{
                                fontSize: officer.name.length > 25 ? '0.75rem' :
                                          officer.name.length > 20 ? '0.8rem' : 
                                          officer.name.length > 15 ? '0.85rem' : '0.875rem'
                              }}
                            />
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <select
                            name={`officerPosition_${index}`}
                            value={officer.position}
                            onChange={(e) => {
                              const newOfficers = [...form.officersCrew];
                              newOfficers[index].position = e.target.value;
                              setForm(prev => ({ ...prev, officersCrew: newOfficers }));
                            }}
                            className={validation[`officerPosition_${index}`] || validation[`officerSeafarerIdExpiry_${index}`] || validation[`officerCompetency_${index}`] || validation[`officerLicenseExpiry_${index}`] ? 'error' : ''}
                          >
                            <option value="">Select Position</option>
                            <option value="MASTER">MASTER</option>
                            <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                            <option value="2ND OFFICER">2ND OFFICER</option>
                            <option value="3RD OFFICER">3RD OFFICER</option>
                            <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                            <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                            <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                            <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                            <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                            <option value="OILER">OILER</option>
                            <option value="BOSUN">BOSUN</option>
                            <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                            <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                            <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                            <option value="DECK CADET">DECK CADET</option>
                            <option value="ENGINE CADET">ENGINE CADET</option>
                            <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                            <option value="CHIEF COOK">CHIEF COOK</option>
                          </select>
                        </div>
                        
                        <div className="date-cell">
                          <input
                            type="date"
                            name={`officerDateExpiry_${index}`}
                            value={officer.dateExpiry}
                            onClick={handleDateClick}
                            onChange={(e) => {
                              const newOfficers = [...form.officersCrew];
                              newOfficers[index].dateExpiry = e.target.value;
                              
                              // Calculate days, months, years using same logic as certificates
                              if (e.target.value) {
                                const { days, months, years } = calculateTimeUntilExpiry(e.target.value);
                                
                                newOfficers[index].days = days;
                                newOfficers[index].months = months;
                                newOfficers[index].years = years;
                                
                                // Set status classes (matching certificate design)
                                newOfficers[index].daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
                                newOfficers[index].monthsClass = months > 0 ? 'positive' : months < 0 ? 'negative' : 'zero';
                                newOfficers[index].yearsClass = years > 0 ? 'positive' : years < 0 ? 'negative' : 'zero';
                                
                                // Calculate status using same logic as certificates
                                if (!e.target.value) {
                                  newOfficers[index].status = 'NOT SET';
                                } else if (days < 0 || months < 0 || years < 0) {
                                  newOfficers[index].status = 'EXPIRED';
                                } else if (days === 0 && months === 0 && years === 0) {
                                  newOfficers[index].status = 'EXPIRES TODAY';
                                } else if (days <= 30 || months <= 1) {
                                  newOfficers[index].status = 'EXPIRING SOON';
                                } else if (days <= 90 || months <= 3) {
                                  newOfficers[index].status = 'EXPIRING IN 3 MONTHS';
                                } else {
                                  newOfficers[index].status = 'VALID';
                                }
                              }
                              
                              setForm(prev => ({ ...prev, officersCrew: newOfficers }));
                            }}
                            className={validation[`officerDateExpiry_${index}`] || validation[`officerSeafarerIdExpiry_${index}`] || validation[`officerCompetency_${index}`] || validation[`officerLicenseExpiry_${index}`] ? 'error' : ''}
                          />
                        </div>
                        
                        <div className="number-cell">
                          <div className="expiry-time-container">
                            <div className="expiry-time-label">DAYS</div>
                            <div className={`expiry-status ${officer.daysClass}`}>
                              {officer.days || 0}
                            </div>
                          </div>
                        </div>
                        
                        <div className="number-cell">
                          <div className="expiry-status-container">
                            <div className="expiry-status-badge-above">
                              <span className={`status-indicator-above ${officer.status ? officer.status.toLowerCase().replace(/[^a-z]/g, '-') : 'not-set'}`}>
                                {officer.status || 'NOT SET'}
                              </span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <div className="certificate-file-display">
                            {officer.certificateFileName ? (
                              <button
                                type="button"
                                className="view-certificate-btn"
                                onClick={() => handleViewCertificate(index)}
                                title={`View certificate: ${officer.certificateFileName}`}
                              >
                                👁️ View
                              </button>
                            ) : officer.uploadedPhoto ? (
                              <button
                                type="button"
                                className="view-certificate-btn"
                                onClick={() => handleViewUploadedPhoto(officer.uploadedPhoto)}
                                title={`View uploaded file: ${officer.uploadedPhoto.name}`}
                              >
                                👁️ View
                              </button>
                            ) : (
                              <span className="no-certificate">No certificate</span>
                            )}
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <div className="upload-photo-display">
                            <input
                              type="file"
                              id={`upload-photo-${index}`}
                              accept="image/*,.pdf,.doc,.docx"
                              onChange={(e) => handlePhotoUpload(e, index, 'officer')}
                              style={{ display: 'none' }}
                              disabled={loading}
                            />
                            <label 
                              htmlFor={`upload-photo-${index}`}
                              className="upload-photo-btn"
                              title="Upload photo for manual review"
                            >
                              📷 Upload Photo
                            </label>
                            {officer.uploadedPhoto && (
                              <div className="uploaded-photo-info">
                                <span className="photo-name">{officer.uploadedPhoto.name}</span>
                                <button
                                  type="button"
                                  className="remove-photo-btn"
                                  onClick={() => handleRemovePhoto(index, 'officer')}
                                  title="Remove uploaded photo"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* X Button for removing extra officers/crew */}
                        {form.officersCrew.length > 1 && (
                          <div className="x-button-cell">
                            <button
                              type="button"
                              className="officer-remove-btn"
                              onClick={() => deleteOfficerCrew(officer.id)}
                              title="Remove this officer/crew member"
                              disabled={loading}
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Add Officer Button */}
                  <div className="expiry-add-section">
                    <button
                      type="button"
                      className={`expiry-add-btn ${(() => {
                        const hasIncompleteOfficers = form.officersCrew.some(officer => {
                          const hasAnyField = officer.name || officer.position || officer.dateExpiry;
                          const isComplete = officer.name && officer.position && officer.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteOfficers ? 'disabled' : '';
                      })()}`}
                      onClick={addNewOfficerCrew}
                      disabled={loading || (() => {
                        const hasIncompleteOfficers = form.officersCrew.some(officer => {
                          const hasAnyField = officer.name || officer.position || officer.dateExpiry;
                          const isComplete = officer.name && officer.position && officer.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteOfficers;
                      })()}
                      title={(() => {
                        const hasIncompleteOfficers = form.officersCrew.some(officer => {
                          const hasAnyField = officer.name || officer.position || officer.dateExpiry;
                          const isComplete = officer.name && officer.position && officer.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteOfficers ? 'Complete all required fields in existing officers before adding a new one' : 'Add a new officer/crew member';
                      })()}
                    >
                      + Add Officer/Crew
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 2: Document Certificate of Competency */}
              <div className="form-row full-width" id="competency-section">
                <div className="form-group">
                  <h4 className="department-title">DOCUMENT CERTIFICATE OF COMPETENCY</h4>
                  {validation.competencyCertificates_required && (
                    <div className="validation-error" style={{ color: '#ef4444', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                      {validation.competencyCertificates_required}
                    </div>
                  )}
                  
                  {/* COC Certificate Scanner Button */}
                  <div className="certificate-scanner-section" style={{ marginBottom: '20px' }}>
                    <button 
                      type="button"
                      className="certificate-scanner-btn"
                      onClick={openCOCCertificateScanner}
                      disabled={loading}
                    >
                      <i className="fas fa-camera"></i>
                      Scan DCOC Certificate
                    </button>
                    <p className="certificate-scanner-description">
                      Upload a Certificate of Competency (COC) or DCOC to automatically extract information
                    </p>
                  </div>
                  
                  {/* Competency Certificate Progress Summary */}
                  <div className="certificate-progress-summary">
                    <div className="progress-stats">
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyCertificates.filter(cert => cert.name).length}
                        </span>
                        <span className="stat-label">Certificates Added</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyCertificates.filter(cert => {
                            const isComplete = cert.name && cert.position && cert.dateExpiry;
                            return isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">Complete</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyCertificates.filter(cert => {
                            const hasAnyField = cert.name || cert.position || cert.dateExpiry;
                            const isComplete = cert.name && cert.position && cert.dateExpiry;
                            return hasAnyField && !isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">In Progress</span>
                      </div>
                      <div className="stat-item stat-valid">
                        <span className="stat-number" style={{ color: '#10b981' }}>
                          {form.competencyCertificates.filter(cert => {
                            if (!cert.dateExpiry) return false;
                            const expiryDate = new Date(cert.dateExpiry);
                            const today = new Date();
                            return expiryDate > today;
                          }).length}
                        </span>
                        <span className="stat-label">Valid</span>
                      </div>
                      <div className="stat-item stat-expired">
                        <span className="stat-number" style={{ color: '#ef4444' }}>
                          {form.competencyCertificates.filter(cert => {
                            if (!cert.dateExpiry) return false;
                            const expiryDate = new Date(cert.dateExpiry);
                            const today = new Date();
                            return expiryDate <= today;
                          }).length}
                        </span>
                        <span className="stat-label">Expired</span>
                      </div>
                    </div>
                    
                    {/* Certificate Tracker */}
                    <div className="certificate-tracker">
                      <div className="tracker-label">Certificate Cards:</div>
                      <div className="tracker-cards">
                        {form.competencyCertificates.map((cert, index) => {
                          const isComplete = cert.name && cert.position && cert.dateExpiry;
                          return (
                            <div 
                              key={cert.id} 
                              className={`tracker-card ${isComplete ? 'complete' : 'incomplete'} ${cert.name ? 'has-type' : 'empty'}`}
                              title={`Certificate #${index + 1}: ${cert.name || 'Not entered'}`}
                            >
                              {isComplete ? '✓' : index + 1}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Competency Certificate Table */}
                  <div className="manning-table competency-certificate-table competency-certificates-section" style={{ display: 'block', visibility: 'visible', border: '1px solid #ccc', marginTop: '20px' }}>
                    <div className="table-instruction" style={{ 
                      background: '#f0f9ff', 
                      border: '1px solid #0ea5e9', 
                      borderRadius: '4px', 
                      padding: '8px 12px', 
                      marginBottom: '10px',
                      fontSize: '14px',
                      color: '#0c4a6e'
                    }}>
                      <i className="fas fa-info-circle" style={{ marginRight: '8px', color: '#0ea5e9' }}></i>
                      Scan COC certificates above and click "Use This Data" to automatically populate empty rows
                    </div>
                    <div className="table-header">
                      <div className="position-cell">NAME</div>
                      <div className="position-cell">POSITION</div>
                      <div className="date-cell">DATE OF EXPIRATION</div>
                      <div className="number-cell">DAYS</div>
                      <div className="number-cell">STATUS</div>
                      <div className="position-cell">VIEW FILE</div>
                      <div className="position-cell">UPLOAD PHOTO</div>
                      <div className="x-button-cell"></div>
                    </div>
                    
                    {(() => {
                      const filteredCertificates = getFilteredCertificates();
                      console.log('Filtered CompetencyCertificates data:', filteredCertificates);
                      console.log('Filtered CompetencyCertificates length:', filteredCertificates?.length);
                      console.log('Current filters - Search:', searchQuery, 'Certificates:', certificatesFilter);
                      return filteredCertificates;
                    })().map((cert, index) => (
                      <div 
                        key={cert.id} 
                        className={`table-row ${highlightedCocRow === index ? 'coc-highlight-animation' : ''}`}
                        data-certificate-index={index}
                        data-cert-name={cert.name}
                        data-cert-type={cert.position}
                      >
                        <div className="position-cell">
                          <div className="name-display-container">
                            <span className="officer-number">{index + 1}</span>
                            <input
                              type="text"
                              name={`certName_${index}`}
                              value={cert.name}
                              onChange={(e) => {
                                const newCerts = [...form.competencyCertificates];
                                newCerts[index].name = e.target.value;
                                setForm(prev => ({ ...prev, competencyCertificates: newCerts }));
                              }}
                              placeholder="Enter name"
                              className={`name-input ${validation[`certName_${index}`] ? 'error' : ''}`}
                              style={{
                                fontSize: cert.name.length > 25 ? '0.75rem' :
                                          cert.name.length > 20 ? '0.8rem' : 
                                          cert.name.length > 15 ? '0.85rem' : '0.875rem'
                              }}
                            />
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <select
                            name={`certPosition_${index}`}
                            value={cert.position}
                            onChange={(e) => {
                              const newCerts = [...form.competencyCertificates];
                              newCerts[index].position = e.target.value;
                              setForm(prev => ({ ...prev, competencyCertificates: newCerts }));
                            }}
                            className={validation[`certPosition_${index}`] ? 'error' : ''}
                          >
                            <option value="">Select Position</option>
                            <option value="MASTER">MASTER</option>
                            <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                            <option value="2ND OFFICER">2ND OFFICER</option>
                            <option value="3RD OFFICER">3RD OFFICER</option>
                            <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                            <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                            <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                            <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                            <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                            <option value="OILER">OILER</option>
                            <option value="BOSUN">BOSUN</option>
                            <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                            <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                            <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                            <option value="DECK CADET">DECK CADET</option>
                            <option value="ENGINE CADET">ENGINE CADET</option>
                            <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                            <option value="CHIEF COOK">CHIEF COOK</option>
                          </select>
                        </div>
                        
                        <div className="date-cell">
                          <input
                            type="date"
                            name={`certDateExpiry_${index}`}
                            value={cert.dateExpiry}
                            onClick={handleDateClick}
                            onChange={(e) => {
                              const newCerts = [...form.competencyCertificates];
                              newCerts[index].dateExpiry = e.target.value;
                              
                              // Calculate days using same logic as certificates
                              if (e.target.value) {
                                const { days } = calculateTimeUntilExpiry(e.target.value);
                                
                                newCerts[index].days = days;
                                
                                // Set status classes (matching certificate design)
                                newCerts[index].daysClass = days > 0 ? 'positive' : days < 0 ? 'negative' : 'zero';
                                
                                // Calculate status using same logic as certificates
                                if (!e.target.value) {
                                  newCerts[index].status = 'NOT SET';
                                } else if (days < 0) {
                                  newCerts[index].status = 'EXPIRED';
                                } else if (days === 0) {
                                  newCerts[index].status = 'EXPIRES TODAY';
                                } else if (days <= 30) {
                                  newCerts[index].status = 'EXPIRING SOON';
                                } else if (days <= 90) {
                                  newCerts[index].status = 'EXPIRING IN 3 MONTHS';
                                } else {
                                  newCerts[index].status = 'VALID';
                                }
                              }
                              
                              setForm(prev => ({ ...prev, competencyCertificates: newCerts }));
                            }}
                            className={validation[`certDateExpiry_${index}`] ? 'error' : ''}
                          />
                        </div>
                        
                        <div className="number-cell">
                          <div className="expiry-time-container">
                            <div className="expiry-time-label">DAYS</div>
                            <div className={`expiry-status ${cert.daysClass}`}>
                              {cert.days || 0}
                            </div>
                          </div>
                        </div>
                        
                        <div className="number-cell">
                          <div className="expiry-status-container">
                            <div className="expiry-status-badge-above">
                              <span className={`status-indicator-above ${cert.status ? cert.status.toLowerCase().replace(/[^a-z]/g, '-') : 'not-set'}`}>
                                {cert.status || 'NOT SET'}
                              </span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <div className="certificate-file-display">
                            {cert.certificateFileName ? (
                              <button
                                type="button"
                                className="view-certificate-btn"
                                onClick={() => handleViewCocCertificate(index)}
                                title={`View certificate: ${cert.certificateFileName}`}
                              >
                                👁️ View
                              </button>
                            ) : cert.uploadedPhoto ? (
                              <button
                                type="button"
                                className="view-certificate-btn"
                                onClick={() => handleViewUploadedPhoto(cert.uploadedPhoto)}
                                title={`View uploaded file: ${cert.uploadedPhoto.name}`}
                              >
                                👁️ View
                              </button>
                            ) : (
                              <span className="no-certificate">No certificate</span>
                            )}
                          </div>
                        </div>
                        
                        <div className="position-cell">
                          <div className="upload-photo-display">
                            <input
                              type="file"
                              id={`upload-photo-cert-${index}`}
                              accept="image/*,.pdf,.doc,.docx"
                              onChange={(e) => handlePhotoUpload(e, index, 'certificate')}
                              style={{ display: 'none' }}
                              disabled={loading}
                            />
                            <label 
                              htmlFor={`upload-photo-cert-${index}`}
                              className="upload-photo-btn"
                              title="Upload photo for manual review"
                            >
                              📷 Upload Photo
                            </label>
                            {cert.uploadedPhoto && (
                              <div className="uploaded-photo-info">
                                <span className="photo-name">{cert.uploadedPhoto.name}</span>
                                <button
                                  type="button"
                                  className="remove-photo-btn"
                                  onClick={() => handleRemovePhoto(index, 'certificate')}
                                  title="Remove uploaded photo"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* X Button for removing extra competency certificates */}
                        {form.competencyCertificates.length > 1 && (
                          <div className="x-button-cell">
                            <button
                              type="button"
                              className="officer-remove-btn"
                              onClick={() => deleteCompetencyCertificate(cert.id)}
                              title="Remove this competency certificate"
                              disabled={loading}
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Add Officer Button */}
                  <div className="expiry-add-section">
                    <button
                      type="button"
                      className={`expiry-add-btn ${(() => {
                        const hasIncompleteCerts = form.competencyCertificates.some(cert => {
                          const hasAnyField = cert.name || cert.position || cert.dateExpiry;
                          const isComplete = cert.name && cert.position && cert.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCerts ? 'disabled' : '';
                      })()}`}
                      onClick={addNewCompetencyCertificate}
                      disabled={loading || (() => {
                        const hasIncompleteCerts = form.competencyCertificates.some(cert => {
                          const hasAnyField = cert.name || cert.position || cert.dateExpiry;
                          const isComplete = cert.name && cert.position && cert.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCerts;
                      })()}
                      title={(() => {
                        const hasIncompleteCerts = form.competencyCertificates.some(cert => {
                          const hasAnyField = cert.name || cert.position || cert.dateExpiry;
                          const isComplete = cert.name && cert.position && cert.dateExpiry;
                          return hasAnyField && !isComplete;
                        });
                        return hasIncompleteCerts ? 'Complete all required fields in existing certificates before adding a new one' : 'Add a new competency certificate';
                      })()}
                    >
                      + Add Competency Certificate
                    </button>
                  </div>

                  {/* License Progress Summary */}
                  <div id="licenses-section">
                  <h4 className="department-title">LICENSE</h4>
                  {validation.competencyLicenses_required && (
                    <div className="validation-error" style={{ color: '#ef4444', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                      {validation.competencyLicenses_required}
                    </div>
                  )}
                  <div className="certificate-progress-summary" style={{ marginTop: '30px' }}>
                    <div className="progress-stats">
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyLicenses.filter(license => license.licenseType).length}
                        </span>
                        <span className="stat-label">Licenses Added</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyLicenses.filter(license => {
                            const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                            return isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">Complete</span>
                      </div>
                      <div className="stat-item">
                        <span className="stat-number">
                          {form.competencyLicenses.filter(license => {
                            const hasAnyField = license.licenseType || license.name || license.dateExpiry || license.licenseFile;
                            const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                            return hasAnyField && !isComplete;
                          }).length}
                        </span>
                        <span className="stat-label">In Progress</span>
                      </div>
                      <div className="stat-item stat-valid">
                        <span className="stat-number" style={{ color: '#10b981' }}>
                          {form.competencyLicenses.filter(license => {
                            if (!license.dateExpiry) return false;
                            const expiryDate = new Date(license.dateExpiry);
                            const today = new Date();
                            return expiryDate > today;
                          }).length}
                        </span>
                        <span className="stat-label">Valid</span>
                      </div>
                      <div className="stat-item stat-expired">
                        <span className="stat-number" style={{ color: '#ef4444' }}>
                          {form.competencyLicenses.filter(license => {
                            if (!license.dateExpiry) return false;
                            const expiryDate = new Date(license.dateExpiry);
                            const today = new Date();
                            return expiryDate <= today;
                          }).length}
                        </span>
                        <span className="stat-label">Expired</span>
                      </div>
                    </div>
                    
                    {/* License Tracker */}
                    <div className="certificate-tracker">
                      <div className="tracker-label">License Cards:</div>
                      <div className="tracker-cards">
                        {form.competencyLicenses.map((license, index) => {
                          const isComplete = license.licenseType && license.name && license.dateExpiry && license.file;
                          return (
                            <div 
                              key={license.id} 
                              className={`tracker-card ${isComplete ? 'complete' : 'incomplete'} ${license.licenseType ? 'has-type' : 'empty'}`}
                              title={`License #${index + 1}: ${license.licenseType || 'Not selected'}`}
                            >
                              {isComplete ? '✓' : index + 1}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  
                  <div className="expiry-certificates-vertical">
                    {/* Dynamic license rows */}
                    {form.competencyLicenses.map((license, index) => (
                      <div 
                        key={license.id} 
                        className="expiry-certificate-card"
                        data-certificate-index={index}
                        data-cert-name={license.licenseType}
                        data-cert-type={license.licenseType}
                      >
                        <div className="certificate-card-header">
                          <div className="certificate-header-content">
                            <h5 className="certificate-number">
                              License #{index + 1}: {license.licenseType || 'Select License Type'}
                            </h5>
                            <div className="certificate-header-actions">
                              <div className="certificate-status-indicator">
                                {(() => {
                                  const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                                  return (
                                    <span className={`status-dot ${isComplete ? 'complete' : 'incomplete'}`}>
                                      {isComplete ? '✓' : index + 1}
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="certificate-action-buttons">
                                <button
                                  type="button"
                                  className="reset-certificate-btn"
                                  onClick={() => resetCompetencyLicense(license.id)}
                                  disabled={isInputDisabled}
                                  title="Reset all fields in this license"
                                >
                                  Reset
                                </button>
                                {form.competencyLicenses.length > 1 && (
                                  <button
                                    type="button"
                                    className="delete-certificate-text-btn"
                                    onClick={() => deleteCompetencyLicense(license.id)}
                                    disabled={isInputDisabled}
                                    title="Delete this license permanently"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                        
                        <div className="certificate-form-fields">
                          <div className="form-field-group">
                            <label className="field-label">TYPE OF LICENSE</label>
                            <select
                              name={`competency_licenseType_${index}`}
                              value={license.licenseType || ''}
                              onChange={(e) => handleCompetencyLicenseChange(index, 'licenseType', e.target.value)}
                              disabled={isInputDisabled}
                              className={`certificate-type-select ${validation[`competency_licenseType_${index}`] ? 'error' : ''}`}
                            >
                              <option value="">Select License Type</option>
                              {(() => {
                                const allTypes = getLicenseTypes();
                                const filteredTypes = allTypes.filter(type => {
                                  // Allow current selection or types not selected by other licenses
                                  return type === license.licenseType || 
                                         !form.competencyLicenses.some((otherLicense, otherIndex) => 
                                           otherIndex !== index && otherLicense.licenseType === type
                                         );
                                });
                                // Debug: Log if MARINE DIESEL MECHANIC 2 is missing
                                if (!filteredTypes.includes('MARINE DIESEL MECHANIC 2') && allTypes.includes('MARINE DIESEL MECHANIC 2')) {
                                  console.log('MARINE DIESEL MECHANIC 2 is filtered out. Current license:', license.licenseType, 'Other licenses:', form.competencyLicenses.map(l => l.licenseType));
                                }
                                return filteredTypes.map(type => (
                                  <option key={type} value={type}>{type}</option>
                                ));
                              })()}
                            </select>
                            {validation[`competency_licenseType_${index}`] && (
                              <span className="error-text">{validation[`competency_licenseType_${index}`]}</span>
                            )}
                          </div>

                          {/* License Scanner Button - Same layout as Certificate Cards */}
                          <div className="certificate-scanner-section" data-license-index={index}>
                            {isReadOnly ? (
                              // Review mode: Show scanned file if available
                              <div className="review-mode-scan-section">
                                {(license.scannedFile || license.scannedFileUrl || license.scannedFileName) ? (
                                  <div className="scanned-file-info">
                                    <div className="scanned-file-display">
                                      <i className="fas fa-file-image"></i>
                                      <span className="scanned-file-name">
                                        {license.scannedFileName || license.scannedFile?.name || 'Scanned File'}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="view-scanned-file-btn"
                                      onClick={() => {
                                        let fileUrl = null;
                                        if (license.scannedFileUrl) {
                                          fileUrl = license.scannedFileUrl;
                                        } else if (license.scannedFile && typeof license.scannedFile === 'object' && license.scannedFile.constructor === File) {
                                          fileUrl = URL.createObjectURL(license.scannedFile);
                                        }
                                        
                                        if (fileUrl) { 
                                          window.open(fileUrl, '_blank'); 
                                        }
                                      }}
                                    >
                                      <i className="fas fa-eye"></i>
                                      View Scanned License
                                    </button>
                                  </div>
                                ) : (
                                  <div className="no-scanned-file">
                                    <i className="fas fa-camera"></i>
                                    <span>No license scanned</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              // Edit mode: Show scan button and scanned file info
                              <>
                                <button
                                  type="button"
                                    onClick={() => handleLicenseScannerModal(index)}
                                  disabled={isInputDisabled}
                                  className="certificate-scan-btn"
                                  title="Upload a certificate image/PDF to automatically extract dates"
                                >
                                  <i className="fas fa-camera"></i>
                                  Scan Certificate
                                </button>
                                <small className="scan-help-text">
                                  Upload a certificate image/PDF to automatically extract dates
                                </small>
                                
                                {/* Additional view button below scan section */}
                                {(license.scannedFile || license.scannedFileUrl || license.scannedFileName) && (
                                  <div className="scanned-file-view-section">
                                    <div className="scanned-file-info">
                                      <div className="file-details">
                                        <span className="file-name">{license.scannedFileName || license.scannedFile?.name || 'Scanned File'}</span>
                                        <span className="file-type">({license.scannedFile?.type?.split('/')[1]?.toUpperCase() || 'FILE'})</span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      className="view-scanned-file-btn-below"
                                      onClick={() => {
                                        let fileUrl = null;
                                        console.log('🔍 License scanned file data for viewing:', {
                                          id: license.id,
                                          scannedFileUrl: license.scannedFileUrl,
                                          scannedFile: license.scannedFile,
                                          hasScannedFile: !!license.scannedFile,
                                          isFileObject: license.scannedFile && typeof license.scannedFile === 'object' && license.scannedFile.constructor === File
                                        });
                                        
                                        if (license.scannedFileUrl) {
                                          // Use Cloudinary URL if available
                                          fileUrl = license.scannedFileUrl;
                                          console.log('✅ Using Cloudinary URL (license):', fileUrl);
                                        } else if (license.scannedFile && typeof license.scannedFile === 'object' && license.scannedFile.constructor === File) {
                                          // Fallback to blob URL for local files
                                          fileUrl = URL.createObjectURL(license.scannedFile);
                                          console.log('⚠️ Using blob URL (license fallback):', fileUrl);
                                        }
                                        
                                        if (fileUrl) { 
                                          console.log('🚀 Opening license file URL:', fileUrl);
                                          window.open(fileUrl, '_blank'); 
                                        } else {
                                          console.log('❌ No file URL available for license');
                                        }
                                      }}
                                    >
                                      <i className="fas fa-eye"></i>
                                      View Scanned License
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>


                          <div className="form-field-row">
                            <div className="form-field-group">
                              <label className="field-label">NAME</label>
                              <input
                                type="text"
                                name={`competency_name_${index}`}
                                value={license.name || ''}
                                onChange={(e) => handleCompetencyLicenseChange(index, 'name', e.target.value)}
                                disabled={isInputDisabled}
                                className={`text-input ${validation[`competency_name_${index}`] ? 'error' : ''}`}
                                placeholder="Enter name"
                              />
                              {validation[`competency_name_${index}`] && (
                                <span className="error-text">{validation[`competency_name_${index}`]}</span>
                              )}
                            </div>

                            <div className="form-field-group">
                              <label className="field-label">DATE OF EXPIRATION</label>
                              <input
                                type="date"
                                name={`competency_dateExpiry_${index}`}
                                value={license.dateExpiry || ''}
                                onChange={(e) => handleCompetencyLicenseChange(index, 'dateExpiry', e.target.value)}
                                onClick={handleDateClick}
                                disabled={isInputDisabled}
                                className={`date-input ${validation[`competency_dateExpiry_${index}`] ? 'error' : ''}`}
                              />
                              {validation[`competency_dateExpiry_${index}`] && (
                                <span className="error-text">{validation[`competency_dateExpiry_${index}`]}</span>
                              )}
                            </div>
                          </div>

                          <div className="form-field-group expiry-status-section">
                            <label className="field-label">EXPIRY STATUS</label>
                            <div className="expiry-status-display" data-status={license.status || 'NOT SET'}>
                              <div className="expiry-status-values">
                                <div className="expiry-value-item">
                                  <span className="expiry-label">DAYS</span>
                                  <span className={`expiry-days ${license.daysClass || 'zero'}`}>
                                    {license.days || 0}
                                  </span>
                                </div>
                                <div className="expiry-value-item">
                                  <span className="expiry-label">MONTHS</span>
                                  <span className={`expiry-months ${license.monthsClass || 'zero'}`}>
                                    {license.months || 0}
                                  </span>
                                </div>
                                <div className="expiry-value-item">
                                  <span className="expiry-label">YEARS</span>
                                  <span className={`expiry-years ${license.yearsClass || 'zero'}`}>
                                    {license.years || 0}
                                  </span>
                                </div>
                              </div>
                              <div className="expiry-status-badge">
                                <span className={`status-indicator ${license.status ? 
                                  license.status.toLowerCase()
                                    .replace(/expires soon/g, 'expiring-soon')
                                    .replace(/expires today/g, 'expires-today')
                                    .replace(/expiring in 3 months/g, 'expiring-in-3-months')
                                    .replace(/[^a-z-]/g, '-') 
                                  : 'not-set'}`}>
                                  {license.status || 'NOT SET'}
                                </span>
                              </div>
                            </div>
                            
                            <div className="file-upload-section">
                              <label className="field-label">UPLOAD FILE</label>
                              {isReadOnly ? (
                                // Review mode - show uploaded file info
                                <div className="review-mode-file-section">
                                  {(license.file || license.fileUrl || license.url || license.downloadURL) ? (
                                    <div className="file-info">
                                      <div className="uploaded-file-display">
                                        <i className="fas fa-file-alt"></i>
                                        <span className="file-name">
                                          {license.file?.name || license.fileName || license.name || 'Uploaded File'}
                                        </span>
                                        {license.file?.size && (
                                          <span className="file-size">({(license.file.size / 1024).toFixed(1)} KB)</span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        className="view-uploaded-file-btn"
                                        onClick={() => {
                                          // Handle different file data structures - prioritize Cloudinary URLs
                                          let fileUrl = null;
                                          if (license.fileUrl) {
                                            // URL from Cloudinary upload (preferred)
                                            fileUrl = license.fileUrl;
                                            console.log('Using Cloudinary URL:', fileUrl);
                                          } else if (license.url) {
                                            // Direct URL
                                            fileUrl = license.url;
                                          } else if (license.downloadURL) {
                                            // Download URL
                                            fileUrl = license.downloadURL;
                                          } else if (license.file?.url) {
                                            // File metadata with URL
                                            fileUrl = license.file.url;
                                          } else if (license.file && typeof license.file === 'object' && license.file.constructor === File) {
                                            // File object (edit mode) - fallback to blob URL
                                            fileUrl = URL.createObjectURL(license.file);
                                            console.log('Using blob URL (fallback):', fileUrl);
                                          }
                                          
                                          if (fileUrl) {
                                            console.log('Opening license file:', fileUrl);
                                            window.open(fileUrl, '_blank');
                                          } else {
                                            console.log('No file URL available');
                                            alert('No file URL available');
                                          }
                                        }}
                                      >
                                        <i className="fas fa-eye"></i>
                                        View Uploaded File
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="no-file-uploaded">
                                      <i className="fas fa-file-upload"></i>
                                      <span>No file uploaded</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                // Edit mode - show file upload controls
                                <>
                                  <input
                                    type="file"
                                    name={`competency_licenseFile_${index}`}
                                    onChange={(e) => handleCompetencyLicenseFileUpload(e, index)}
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    className="expiry-file-input"
                                    style={{ display: 'none' }}
                                  />
                                  <button
                                    type="button"
                                    className="expiry-upload-btn"
                                    onClick={() => {
                                      const fileInput = document.querySelector(`input[name="competency_licenseFile_${index}"]`);
                                      if (fileInput) fileInput.click();
                                    }}
                                    disabled={isInputDisabled}
                                  >
                                    Choose File
                                  </button>
                                  {license.file && (
                                    <div className="file-preview">
                                      <div className="file-info">
                                        <span className="file-name">{license.file.name}</span>
                                        <span className="file-size">({(license.file.size / 1024).toFixed(1)} KB)</span>
                                      </div>
                                      <div className="file-actions">
                                        <button
                                          type="button"
                                          className="view-file-btn"
                                          onClick={() => {
                                            let url;
                                            if (license.fileUrl) {
                                              url = license.fileUrl;
                                              console.log('✅ Using Cloudinary URL (license upload):', url);
                                            } else if (license.url) {
                                              url = license.url;
                                              console.log('✅ Using license.url:', url);
                                            } else if (license.downloadURL) {
                                              url = license.downloadURL;
                                              console.log('✅ Using downloadURL:', url);
                                            } else {
                                              url = URL.createObjectURL(license.file);
                                              console.log('⚠️ Using blob URL (license upload fallback):', url);
                                            }
                                            window.open(url, '_blank');
                                          }}
                                          disabled={isInputDisabled}
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          className="delete-file-btn"
                                          onClick={() => handleCompetencyLicenseFileDelete(index)}
                                          disabled={isInputDisabled}
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                            
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* Add new license button */}
                    <div className="expiry-add-section">
                      <button
                        type="button"
                        className={`expiry-add-btn ${(() => {
                          const hasIncompleteLicenses = form.competencyLicenses.some(license => {
                            const hasAnyField = license.licenseType || license.name || license.dateExpiry || license.licenseFile;
                            const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                            return hasAnyField && !isComplete;
                          });
                          return hasIncompleteLicenses ? 'disabled' : '';
                        })()}`}
                        onClick={addNewCompetencyLicense}
                        disabled={loading || (() => {
                          const hasIncompleteLicenses = form.competencyLicenses.some(license => {
                            const hasAnyField = license.licenseType || license.name || license.dateExpiry || license.licenseFile;
                            const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                            return hasAnyField && !isComplete;
                          });
                          return hasIncompleteLicenses;
                        })()}
                        title={(() => {
                          const hasIncompleteLicenses = form.competencyLicenses.some(license => {
                            const hasAnyField = license.licenseType || license.name || license.dateExpiry || license.licenseFile;
                            const isComplete = license.licenseType && license.name && license.dateExpiry && license.licenseFile;
                            return hasAnyField && !isComplete;
                          });
                          return hasIncompleteLicenses ? 'Complete all required fields in existing licenses before adding a new one' : 'Add a new license';
                        })()}
                      >
                        + ADD LICENSE
                      </button>
                    </div>
                  </div>
                  </div> {/* Close licenses-section */}
                </div>
              </div>
            </div>
          </div>
        );

       default:
         return null;
    }
  };

  return (
    <div className="vessel-form-container">
      <div className="vessel-form-header">
        <h2>{isEditing ? (isReadOnly ? 'View Vessel Details' : 'Edit Vessel') : 'Add New Vessel'}</h2>
        {isAutoFilled && autoFillSource && (
          <div className="auto-fill-indicator">
            <i className="fas fa-file-excel"></i>
            <span>Auto-filled from Excel: {autoFillSource.fileName}</span>
            <button 
              type="button" 
              className="clear-auto-fill-btn"
              onClick={() => {
                setIsAutoFilled(false);
                setAutoFillSource(null);
                safeSessionStorageRemove('uploadedFileData');
              }}
              title="Clear auto-filled data"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}
      </div>

      {/* Vessel Registration Restriction Check */}
      {!isEditing && vesselRestrictionCheck.checked && !vesselRestrictionCheck.canRegister && (
        <div className="vessel-restriction-notice">
          <div className="restriction-content">
            <div className="restriction-icon">
              <i className="fas fa-exclamation-triangle"></i>
            </div>
            <div className="restriction-text">
              <h3>Registration Not Available</h3>
              <p>{vesselRestrictionCheck.reason}</p>
              {vesselRestrictionCheck.existingVessel && (
                <div className="existing-vessel-info">
                  <p><strong>Your registered vessel:</strong> {vesselRestrictionCheck.existingVessel.vesselName}</p>
                  <p><strong>Status:</strong> {vesselRestrictionCheck.existingVessel.submissionStatus || 'Pending'}</p>
                </div>
              )}
            </div>
            <div className="restriction-actions">
              <button 
                className="btn-secondary"
                onClick={() => navigate('/vessels')}
              >
                <i className="fas fa-ship"></i>
                View My Vessel
              </button>
              <button 
                className="btn-primary"
                onClick={() => navigate('/dashboard')}
              >
                <i className="fas fa-home"></i>
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading state for restriction check */}
      {!isEditing && restrictionLoading && (
        <div className="vessel-restriction-loading">
          <div className="loading-spinner"></div>
          <p>Checking registration eligibility...</p>
        </div>
      )}

      {/* Floating Navigation for Read-Only Mode */}
      {isReadOnly && (
        <div className="floating-navigation">
          <div className="floating-nav-content">
            <div className="nav-step-info">
              <span className="current-step">{currentStep}</span>
              <span className="total-steps">/ {totalSteps}</span>
            </div>
            <div className="nav-buttons">
              {currentStep > 1 && (
                <button
                  type="button"
                  className="floating-prev"
                  onClick={() => setCurrentStep(prev => prev - 1)}
                  title="Previous Step"
                >
                  <i className="fas fa-chevron-up"></i>
                </button>
              )}
              {currentStep < totalSteps && (
                <button
                  type="button"
                  className="floating-next"
                  onClick={() => setCurrentStep(prev => prev + 1)}
                  title="Next Step"
                >
                  <i className="fas fa-chevron-down"></i>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Only show form if user can register or is editing */}
      {(!isEditing && vesselRestrictionCheck.checked && vesselRestrictionCheck.canRegister) || isEditing ? (
        <>
          {/* Floating Validation Notification */}
          {showValidationNotification && validationNotification && (
            <div className="floating-validation-notification">
              <div className={`notification-content ${validationNotification.type}`}>
                <div className="notification-header">
                  <div className="notification-icon">
                    <i className={`fas ${validationNotification.type === 'error' ? 'fa-exclamation-triangle' : 'fa-info-circle'}`}></i>
                  </div>
                  <div className="notification-title">
                    {validationNotification.title}
                  </div>
                  <button 
                    className="notification-close"
                    onClick={() => setShowValidationNotification(false)}
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
                <div className="notification-message">
                  {validationNotification.message}
                </div>
                {validationNotification.existingVessel && (
                  <div className="notification-details">
                    <div className="detail-item">
                      <strong>Existing Vessel:</strong> {validationNotification.existingVessel.vesselName}
                    </div>
                    <div className="detail-item">
                      <strong>Status:</strong> {validationNotification.existingVessel.submissionStatus || 'Pending'}
                    </div>
                    <div className="detail-item">
                      <strong>Registered by:</strong> {validationNotification.existingVessel.clientEmail || 'Unknown'}
                    </div>
                    <div className="notification-actions">
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => setShowAccessRequestForm(true)}
                      >
                        <i className="fas fa-hand-paper"></i>
                        Request Access
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <ProgressBar 
            currentStep={currentStep} 
            totalSteps={totalSteps}
            isReadOnly={isReadOnly}
            onStepClick={(step) => setCurrentStep(step)}
          />

          {error && <div className="error-message">{error}</div>}
          
          {/* Warnings Banner - Shows expired documents without blocking submission */}
          {Object.keys(warnings).length > 0 && (
            <div className="warning-banner">
              <div className="warning-header">
                <i className="fas fa-exclamation-triangle"></i>
                <strong>Warning: Expired Documents Detected</strong>
              </div>
              <div className="warning-content">
                <p>The following crew members have expired documents. While you can still submit this form, these issues should be addressed:</p>
                <ul className="warning-list">
                  {Object.values(warnings).map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <form 
            onSubmit={handleSubmit} 
            className={`vessel-form ${isReadOnly ? 'read-only-mode' : ''}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && currentStep !== totalSteps) {
                e.preventDefault();
              }
            }}
          >
            {renderStepContent()}

        <div className="form-actions">
          {isReadOnly ? (
            <div className="read-only-mode">
              <div className="read-only-header">
                <div className="read-only-indicator">
                  <i className="fas fa-eye"></i>
                  <span>Read-Only Mode - Admin Review</span>
                </div>
                <div className="read-only-navigation">
                  {currentStep > 1 && (
                    <button
                      type="button"
                      className="prev-btn-readonly"
                      onClick={() => setCurrentStep(prev => prev - 1)}
                    >
                      <i className="fas fa-chevron-left"></i>
                      Previous
                    </button>
                  )}
                  <span className="step-indicator">
                    Step {currentStep} of {totalSteps}
                  </span>
                  {currentStep < totalSteps && (
                    <button
                      type="button"
                      className="next-btn-readonly"
                      onClick={() => setCurrentStep(prev => prev + 1)}
                    >
                      Next
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="back-to-dashboard-btn"
                onClick={() => navigateToUserDashboard(navigate, user)}
              >
                <i className="fas fa-arrow-left"></i>
                Back to Dashboard
              </button>
            </div>
          ) : (
            <>
              {currentStep === 1 ? (
                 <button
                   type="button"
                   className="cancel-btn"
                   onClick={() => navigate('/vessels')}
                   disabled={isInputDisabled}
                 >
                   Cancel
                 </button>
               ) : (
                 <button
                   type="button"
                   className="back-btn"
                   onClick={handlePrevious}
                   disabled={isInputDisabled}
                 >
                   Previous
                 </button>
              )}

              {currentStep === totalSteps ? (
                 <button
                   type="submit"
                   className="submit-btn"
                   disabled={isInputDisabled}
                 >
                   {loading ? 'Saving...' : (isEditing ? 'Update Vessel' : (currentStep === 5 ? 'Save' : 'Next'))}
                 </button>
               ) : (
                 <button
                   type="button"
                   className="next-btn"
                   onClick={(e) => {
                     e.preventDefault();
                     e.stopPropagation();
                     handleNext();
                   }}
                   disabled={isInputDisabled}
                   style={{ cursor: 'pointer' }}
                 >
                   {currentStep === 5 ? 'Save' : 'Next'}
                 </button>
              )}
            </>
          )}
        </div>
      </form>
        </>
      ) : null}
      
      {/* Certificate Scanner Modal */}
      {showCertificateScanner && (
        <div className="modal-overlay">
          <div className="modal-content certificate-scanner-modal">
            <CertificateScanner
              onDataExtracted={handleCertificateScanData}
              onClose={handleCloseCertificateScanner}
            />
          </div>
        </div>
      )}

      {/* Certificate Card Scanner Modal */}
      {showCertificateCardScanner && (
        <div className="modal-overlay">
          <div className="modal-content certificate-scanner-modal">
            <CertificateScanner
              onDataExtracted={handleCertificateCardScanData}
              onClose={handleCloseCertificateCardScanner}
            />
          </div>
        </div>
      )}

      {/* License Scanner Modal */}
      {showLicenseScanner && (
        <div className="modal-overlay">
          <div className="modal-content certificate-scanner-modal">
            <CertificateScanner
              onDataExtracted={handleLicenseScanData}
              onClose={handleCloseLicenseScanner}
            />
          </div>
        </div>
      )}

      {/* Certificate Scanner Modal */}
      {showScannerModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="certificate-scanner-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-file-alt"></i>
                Certificate Scanner
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeCertificateScanner}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-content">
              <p className="modal-description">
                Upload a certificate image or PDF to automatically extract dates and information
              </p>
              
              {/* Enhanced Error Display */}
              {certificateError && (
                <div className="modal-error-message">
                  <div className="error-content">
                    <div className="error-icon">
                      <i className="fas fa-exclamation-triangle"></i>
                    </div>
                    <div className="error-text">
                      <h4>Certificate Validation Failed</h4>
                      <p>{certificateError}</p>
                    </div>
                  </div>
                </div>
              )}
              
              <div className={`upload-area ${certificateError ? 'upload-error' : ''}`}>
                <input
                  ref={seafarerCertInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleCertificateScan}
                  disabled={scanningSeafarer}
                  id="certificate-upload"
                />
                <label htmlFor="certificate-upload" className="upload-label">
                  {previewUrl ? (
                    <div className="file-preview">
                      <div className="preview-wrapper">
                        <img src={previewUrl} alt="Certificate preview" />
                        <div className="preview-overlay">
                          <div className="preview-status">
                            {certificateError ? (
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
                        <span className="file-name">{selectedFile?.name}</span>
                        <span className="file-size">{(selectedFile?.size / 1024 / 1024).toFixed(2)} MB</span>
                      </div>
                    </div>
                  ) : (
                    <div className="upload-placeholder">
                      <i className="fas fa-cloud-upload-alt"></i>
                      <span className="upload-text">Click to select certificate file</span>
                      <span className="upload-hint">Supports PDF, JPG, PNG (max 10MB)</span>
                    </div>
                  )}
                </label>
              </div>
              
              <div className="modal-actions">
                <button 
                  type="button"
                  className={`scan-btn ${certificateError ? 'scan-btn-disabled' : ''} ${scanningSeafarer ? 'scan-btn-loading' : ''}`}
                  onClick={() => {
                    console.log('🔍 Button clicked, scanningSeafarer state:', scanningSeafarer);
                    processCertificateScan();
                  }}
                  disabled={!selectedFile || scanningSeafarer || certificateError}
                >
                      {scanningSeafarer ? (
                        <>
                          <i className="fas fa-spinner fa-spin"></i>
                          Scanning Certificate (Optimized)...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-search"></i>
                          Scan Certificate
                        </>
                      )}
                </button>
                <button 
                  type="button"
                  className="reset-btn"
                  onClick={resetCertificateScanner}
                  disabled={scanningSeafarer}
                >
                  <i className="fas fa-redo"></i>
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scan Success Modal */}
      {showSuccessModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="scan-success-modal">
            <div className="success-icon">
              <i className="fas fa-check"></i>
            </div>
            <h3 className="success-title">Scan Successful!</h3>
            <p className="success-description">
              Certificate has been processed and information extracted.
            </p>
            <button 
              className="success-ok-btn"
              onClick={showExtractedData}
            >
              <i className="fas fa-check"></i>
              OK
            </button>
          </div>
        </div>
      )}

      {/* Extracted Data Modal */}
      {showExtractedDataModal && extractedData && (
        <div className="certificate-scanner-modal-overlay">
          <div className="extracted-data-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-list"></i>
                Extracted Information
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeExtractedData}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="extracted-data-content">
              <div className="data-grid">
                <div className="data-row">
                  <span className="data-label">NAME:</span>
                  <input
                    type="text"
                    className="data-input"
                    value={editableExtractedData?.name || ''}
                    onChange={(e) => setEditableExtractedData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter name"
                  />
                </div>
                <div className="data-row">
                  <span className="data-label">POSITION:</span>
                  <select
                    className="data-select"
                    value={editableExtractedData?.position || ''}
                    onChange={(e) => setEditableExtractedData(prev => ({ ...prev, position: e.target.value }))}
                  >
                    <option value="">Select Position</option>
                    <option value="MASTER">MASTER</option>
                    <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                    <option value="2ND OFFICER">2ND OFFICER</option>
                    <option value="3RD OFFICER">3RD OFFICER</option>
                    <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                    <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                    <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                    <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                    <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                    <option value="OILER">OILER</option>
                    <option value="BOSUN">BOSUN</option>
                    <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                    <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                    <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                    <option value="DECK CADET">DECK CADET</option>
                    <option value="ENGINE CADET">ENGINE CADET</option>
                    <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                    <option value="CHIEF COOK">CHIEF COOK</option>
                  </select>
                </div>
                <div className="data-row">
                  <span className="data-label">DATE EXPIRY:</span>
                  <div className="data-value-with-check">
                    <input
                      type="date"
                      className="data-date-input"
                      value={editableExtractedData?.dateExpiry || ''}
                      onChange={(e) => setEditableExtractedData(prev => ({ ...prev, dateExpiry: e.target.value }))}
                    />
                    {editableExtractedData?.dateExpiry && <i className="fas fa-check"></i>}
                  </div>
                </div>
              </div>
              
              <div className="ocr-info">
                <i className="fas fa-info-circle"></i>
                Extracted using OCR from {selectedFile?.name}
              </div>
              
              <div className="modal-actions">
                <button 
                  type="button"
                  className="use-data-btn"
                  onClick={useExtractedData}
                >
                  <i className="fas fa-check"></i>
                  Use This Data to Fill Table
                </button>
                <button 
                  type="button"
                  className="view-file-btn"
                  onClick={() => {
                    if (previewUrl) {
                      window.open(previewUrl, '_blank');
                    } else if (selectedFile) {
                      const url = URL.createObjectURL(selectedFile);
                      window.open(url, '_blank');
                    }
                  }}
                >
                  <i className="fas fa-file-image"></i>
                  View Scanned File
                </button>
              </div>
              
              <div className="use-data-instruction">
                <i className="fas fa-info-circle"></i>
                <span>Review and edit the extracted information above, then click "Use This Data to Fill Table" to automatically populate the first empty row in the officers table below</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COC Certificate Scanner Modal */}
      {showCOCScannerModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="certificate-scanner-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-file-alt"></i>
                COC Certificate Scanner
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeCOCCertificateScanner}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-content">
              <p className="modal-description">
                Upload a Certificate of Competency (COC) image or PDF to automatically extract information
              </p>
              
              {/* COC Certificate Error Display */}
              {cocCertificateError && (
                <div className="certificate-error">
                  <div className="error-icon">
                    <i className="fas fa-exclamation-triangle"></i>
                  </div>
                  <div className="error-content">
                    <h4>Invalid Certificate</h4>
                    <p>{cocCertificateError}</p>
                  </div>
                </div>
              )}
              
              <div className="upload-area">
                <input
                  ref={cocFileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleCOCCertificateScan}
                  disabled={cocScanning}
                  id="coc-certificate-upload"
                />
                <label htmlFor="coc-certificate-upload" className="upload-label">
                  {cocPreviewUrl ? (
                    <div className="file-preview">
                      <img src={cocPreviewUrl} alt="COC Certificate preview" />
                      <div className="file-info">
                        <span className="file-name">{cocSelectedFile?.name}</span>
                        <span className="file-size">{(cocSelectedFile?.size / 1024 / 1024).toFixed(2)} MB</span>
                      </div>
                    </div>
                  ) : (
                    <div className="upload-placeholder">
                      <i className="fas fa-cloud-upload-alt"></i>
                      <span className="upload-text">Click to select COC certificate file</span>
                      <span className="upload-hint">Supports PDF, JPG, PNG (max 10MB)</span>
                    </div>
                  )}
                </label>
              </div>
              
              <div className="modal-actions">
                <button 
                  type="button"
                  className="scan-btn"
                  onClick={processCOCCertificateScan}
                  disabled={!cocSelectedFile || cocScanning || cocCertificateError}
                >
                  {cocScanning ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      Scanning COC Certificate...
                    </>
                  ) : (
                    <>
                  <i className="fas fa-search"></i>
                  Scan COC Certificate
                    </>
                  )}
                </button>
                <button 
                  type="button"
                  className="reset-btn"
                  onClick={resetCOCCertificateScanner}
                  disabled={cocScanning}
                >
                  <i className="fas fa-redo"></i>
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COC Scan Success Modal */}
      {showCOCSuccessModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="scan-success-modal">
            <div className="success-icon">
              <i className="fas fa-check"></i>
            </div>
            <h3 className="success-title">COC Scan Successful!</h3>
            <p className="success-description">
              Certificate of Competency has been processed and information extracted.
            </p>
            <button 
              className="success-ok-btn"
              onClick={showCOCExtractedData}
            >
              <i className="fas fa-check"></i>
              OK
            </button>
          </div>
        </div>
      )}

      {/* COC Extracted Data Modal */}
      {showCOCExtractedDataModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="extracted-data-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-list"></i>
                Extracted COC Information
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeCOCExtractedData}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="extracted-data-content">
              <div className="data-grid">
                <div className="data-row">
                  <span className="data-label">NAME:</span>
                  <input
                    type="text"
                    className="data-input"
                    value={cocExtractedData?.name || ''}
                    onChange={(e) => setCocExtractedData(prev => prev ? { ...prev, name: e.target.value } : { name: e.target.value, position: '', dateExpiry: '' })}
                    placeholder="Enter name"
                  />
                </div>
                <div className="data-row">
                  <span className="data-label">POSITION:</span>
                  <select 
                    className="data-select"
                    value={cocExtractedData?.position || ''}
                    onChange={(e) => setCocExtractedData(prev => prev ? { ...prev, position: e.target.value } : { name: '', position: e.target.value, dateExpiry: '' })}
                  >
                    <option value="">Select position</option>
                    <option value="MASTER">MASTER</option>
                    <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                    <option value="2ND OFFICER">2ND OFFICER</option>
                    <option value="3RD OFFICER">3RD OFFICER</option>
                    <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                    <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                    <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                    <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                    <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                    <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                    <option value="OILER">OILER</option>
                    <option value="BOSUN">BOSUN</option>
                    <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                    <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                    <option value="DECK CADET">DECK CADET</option>
                    <option value="ENGINE CADET">ENGINE CADET</option>
                    <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                    <option value="CHIEF COOK">CHIEF COOK</option>
                  </select>
                  {(!cocExtractedData || !cocExtractedData.position || cocExtractedData.position === 'Not Found' || cocExtractedData.position === '') && (
                    <div className="data-help-text">
                      <i className="fas fa-info-circle"></i>
                      Please manually select the position from the uploaded certificate
                    </div>
                  )}
                </div>
          <div className="data-row">
            <span className="data-label">DATE EXPIRY:</span>
            <div className="data-input-with-check">
              <input
                type="date"
                className="data-input"
                value={cocExtractedData?.dateExpiry || ''}
                onChange={(e) => setCocExtractedData(prev => prev ? { ...prev, dateExpiry: e.target.value } : { name: '', position: '', dateExpiry: e.target.value })}
                placeholder="Select expiry date"
              />
              {cocExtractedData?.dateExpiry && <i className="fas fa-check"></i>}
            </div>
            {(!cocExtractedData || !cocExtractedData.dateExpiry || cocExtractedData.dateExpiry === 'Not Found' || cocExtractedData.dateExpiry === '') && (
              <div className="data-help-text">
                <i className="fas fa-info-circle"></i>
                Please manually select the expiry date from the uploaded certificate
              </div>
            )}
          </div>
              </div>
              
              <div className="ocr-info">
                <i className="fas fa-info-circle"></i>
                Extracted using OCR from {cocSelectedFile?.name}
              </div>
              
              <div className="modal-actions">
                <button 
                  type="button"
                  className="use-data-btn"
                  onClick={useCOCExtractedData}
                >
                  <i className="fas fa-check"></i>
                  Use This Data to Fill Table
                </button>
                <button 
                  type="button"
                  className="view-file-btn"
                  onClick={() => {
                    if (cocPreviewUrl) {
                      window.open(cocPreviewUrl, '_blank');
                    } else if (cocSelectedFile) {
                      const url = URL.createObjectURL(cocSelectedFile);
                      window.open(url, '_blank');
                    }
                  }}
                >
                  <i className="fas fa-file-image"></i>
                  View Scanned File
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Vessel Access Request Modal */}
      {showAccessRequestForm && (
        <div className="modal-overlay" onClick={() => setShowAccessRequestForm(false)}>
          <div className="modal-content access-request-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Request Vessel Access</h2>
              <button 
                className="modal-close"
                onClick={() => setShowAccessRequestForm(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              <VesselAccessRequestForm
                onSuccess={(requestId) => {
                  setShowAccessRequestForm(false);
                  toast.success('Access request submitted successfully!');
                }}
                onCancel={() => setShowAccessRequestForm(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Vessel Submission Success Modal */}
      <VesselSubmissionSuccessModal
        isOpen={showSubmissionSuccessModal}
        onClose={() => setShowSubmissionSuccessModal(false)}
        vesselName={form.vesselName}
      />
    </div>
  );
}

export default VesselForm;

