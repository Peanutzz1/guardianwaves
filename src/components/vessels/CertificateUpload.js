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
  const [validatingFile, setValidatingFile] = useState(false);
  const [fileValidationStatus, setFileValidationStatus] = useState(null); // 'valid' | 'invalid' | null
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

  // Check if certificate type already exists (duplicate validation)
  const isDuplicateCertificateType = (certificateType, excludeCertificateId = null) => {
    if (!certificateType) {
      return false;
    }
    
    const normalizedType = certificateType.toUpperCase().trim();
    
    // Check in form.certificates array
    if (form.certificates && form.certificates.length > 0) {
      const duplicateInCertificates = form.certificates.find(cert => {
        // Exclude the current certificate if editing
        if (excludeCertificateId && cert.id === excludeCertificateId) {
          return false;
        }
        // Case-insensitive comparison
        return cert.certificateType && 
               cert.certificateType.toUpperCase().trim() === normalizedType;
      });
      
      if (duplicateInCertificates) {
        return true;
      }
    }
    
    // Check in form.expiryCertificates array (main certificate storage)
    if (form.expiryCertificates && form.expiryCertificates.length > 0) {
      const duplicateInExpiryCertificates = form.expiryCertificates.find(cert => {
        // Exclude the current certificate if editing
        if (excludeCertificateId && cert.id === excludeCertificateId) {
          return false;
        }
        // Case-insensitive comparison
        return cert.certificateType && 
               cert.certificateType.toUpperCase().trim() === normalizedType;
      });
      
      if (duplicateInExpiryCertificates) {
        return true;
      }
    }
    
    return false;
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

  // Comprehensive Early Validation with Specific Checks (Tesseract Only)
  const validateCertificateEarly = async (file) => {
    setValidatingFile(true);
    setFileValidationStatus(null);
    
    try {
      console.log('🔍 Starting early certificate validation (Tesseract only)...');
      console.log('📋 Validation Criteria:');
      console.log('   1. Maritime-related keywords (minimum 2 required)');
      console.log('   2. Certificate type match (must match at least 1 type)');
      console.log('   3. Non-certificate detection (gaming, social media, etc.)');
      console.log('   4. Text quality check (minimum 50 characters)');
      
      // Step 1: Quick Tesseract OCR ONLY (no hybrid, no OCR.space)
      // Use Tesseract directly to avoid triggering OCR.space fallback
      console.log('⚡ Step 1: Performing Tesseract OCR (direct, no hybrid)...');
      const ocrResult = await ocrService.extractTextWithTesseract(file);
      
      // Step 2: Check OCR Success and Text Quality
      if (!ocrResult.success) {
        console.log('⚠️ Tesseract OCR failed - allowing through for full scan');
        return {
          valid: true,
          reason: 'OCR extraction failed - will validate during full scan with hybrid OCR',
          confidence: 0.2,
          requiresFullScan: true,
          validationChecks: {
            ocrSuccess: false,
            textLength: 0,
            maritimeKeywords: 0,
            certificateTypeMatch: false,
            nonCertDetected: false
          }
        };
      }
      
      if (!ocrResult.text || ocrResult.text.trim().length < 50) {
        console.log('⚠️ Insufficient text extracted (< 50 chars) - allowing through');
        return {
          valid: true,
          reason: 'Insufficient text extracted - will validate during full scan',
          confidence: 0.3,
          requiresFullScan: true,
          validationChecks: {
            ocrSuccess: true,
            textLength: ocrResult.text?.length || 0,
            maritimeKeywords: 0,
            certificateTypeMatch: false,
            nonCertDetected: false
          }
        };
      }
      
      const ocrText = ocrResult.text;
      const ocrTextLower = ocrText.toLowerCase();
      const textLength = ocrText.length;
      
      console.log('📄 OCR Text extracted:', {
        length: textLength,
        preview: ocrText.substring(0, 200) + '...'
      });
      
      // Step 3: SPECIFIC VALIDATION CHECKS
      
      // CHECK 1: Maritime-Related Keywords (REQUIRED)
      console.log('🔍 CHECK 1: Maritime-related keywords...');
      const maritimeKeywords = [
        // Core maritime terms
        'maritime', 'marina', 'vessel', 'ship', 'certificate', 'authority',
        // Certificate types
        'public convenience', 'safety', 'management', 'cargo', 'registry',
        'ownership', 'tonnage', 'seawage', 'pollution', 'prevention',
        'station', 'license', 'permit', 'accreditation', 'tourism',
        'pleasure', 'yacht', 'provisional', 'rider', 'seafarer',
        // Government/regulatory
        'republic', 'philippines', 'government', 'department', 'board',
        'compliance', 'inspection', 'survey', 'audit'
      ];
      
      const maritimeMatches = maritimeKeywords.filter(keyword => 
        ocrTextLower.includes(keyword.toLowerCase())
      );
      const maritimeCount = maritimeMatches.length;
      const hasMaritimeContent = maritimeCount >= 2; // MINIMUM 2 keywords required
      
      console.log('📊 Maritime keywords found:', {
        count: maritimeCount,
        required: 2,
        passed: hasMaritimeContent,
        matched: maritimeMatches.slice(0, 10) // Show first 10
      });
      
      // CHECK 2: Certificate Type Matching (REQUIRED)
      console.log('🔍 CHECK 2: Certificate type matching...');
      const certificateTypeMatches = [];
      
      for (const certType of certificateTypes) {
        const certTypeLower = certType.toLowerCase();
        const certTypeWords = certTypeLower.split(' ').filter(w => w.length > 3);
        
        // Count matching words from certificate type
        const matchingWords = certTypeWords.filter(word => 
          ocrTextLower.includes(word)
        );
        
        // Require at least 2 matching words OR if certificate type is short, require all words
        const minWordsRequired = certTypeWords.length <= 2 ? certTypeWords.length : 2;
        
        if (matchingWords.length >= minWordsRequired) {
          certificateTypeMatches.push({
            type: certType,
            matchedWords: matchingWords,
            matchCount: matchingWords.length,
            totalWords: certTypeWords.length
          });
        }
      }
      
      const hasCertificateType = certificateTypeMatches.length > 0;
      
      console.log('📊 Certificate type matches:', {
        found: certificateTypeMatches.length,
        passed: hasCertificateType,
        matches: certificateTypeMatches.map(m => ({
          type: m.type,
          matchedWords: m.matchedWords
        }))
      });
      
      // CHECK 3: Non-Certificate Detection (REJECTION CRITERIA)
      console.log('🔍 CHECK 3: Non-certificate detection...');
      const nonCertKeywords = {
        // Gaming (HIGH PRIORITY - immediate rejection)
        gaming: [
          'dota', 'dota 2', 'league of legends', 'counter strike', 'csgo', 'cs:go',
          'valorant', 'overwatch', 'fortnite', 'pubg', 'minecraft', 'world of warcraft',
          'game over', 'level up', 'high score', 'player', 'gaming', 'gamer',
          'quest', 'mission', 'character', 'hero', 'enemy', 'boss', 'weapon', 'armor'
        ],
        // Social Media (HIGH PRIORITY - immediate rejection)
        socialMedia: [
          'instagram', 'facebook', 'twitter', 'tiktok', 'snapchat', 'youtube',
          'like', 'follow', 'share', 'comment', 'post', 'story', 'reel', 'hashtag'
        ],
        // Entertainment (MEDIUM PRIORITY)
        entertainment: [
          'movie', 'film', 'cinema', 'theater', 'concert', 'show', 'performance',
          'actor', 'actress', 'director', 'music', 'song', 'album', 'book', 'novel'
        ],
        // Personal/random (LOW PRIORITY - but still reject)
        personal: [
          'selfie', 'photo', 'picture', 'meme', 'funny', 'joke', 'humor',
          'food', 'recipe', 'cooking', 'restaurant', 'travel', 'vacation'
        ]
      };
      
      const nonCertDetections = {
        gaming: nonCertKeywords.gaming.filter(kw => ocrTextLower.includes(kw.toLowerCase())),
        socialMedia: nonCertKeywords.socialMedia.filter(kw => ocrTextLower.includes(kw.toLowerCase())),
        entertainment: nonCertKeywords.entertainment.filter(kw => ocrTextLower.includes(kw.toLowerCase())),
        personal: nonCertKeywords.personal.filter(kw => ocrTextLower.includes(kw.toLowerCase()))
      };
      
      const totalNonCertMatches = Object.values(nonCertDetections).flat().length;
      const hasNonCertContent = totalNonCertMatches > 0;
      
      console.log('📊 Non-certificate detection:', {
        totalMatches: totalNonCertMatches,
        detected: hasNonCertContent,
        breakdown: {
          gaming: nonCertDetections.gaming.length,
          socialMedia: nonCertDetections.socialMedia.length,
          entertainment: nonCertDetections.entertainment.length,
          personal: nonCertDetections.personal.length
        },
        matchedKeywords: Object.values(nonCertDetections).flat().slice(0, 5)
      });
      
      // CHECK 4: Text Quality Indicators
      console.log('🔍 CHECK 4: Text quality indicators...');
      const hasMinimumText = textLength >= 50;
      const hasReasonableText = textLength >= 100;
      
      // Look for document structure indicators
      const documentStructureKeywords = [
        'issued', 'date', 'expiry', 'valid', 'until', 'number', 'holder',
        'company', 'operator', 'applicant', 'authority', 'certificate'
      ];
      const structureMatches = documentStructureKeywords.filter(kw => 
        ocrTextLower.includes(kw.toLowerCase())
      );
      const hasDocumentStructure = structureMatches.length >= 3;
      
      console.log('📊 Text quality:', {
        length: textLength,
        hasMinimumText,
        hasReasonableText,
        structureKeywords: structureMatches.length,
        hasDocumentStructure
      });
      
      // Step 4: DECISION LOGIC with Clear Rules
      
      const validationChecks = {
        ocrSuccess: ocrResult.success,
        textLength: textLength,
        maritimeKeywords: maritimeCount,
        certificateTypeMatch: hasCertificateType,
        nonCertDetected: hasNonCertContent,
        documentStructure: hasDocumentStructure
      };
      
      // RULE 1: If non-certificate content detected → REJECT
      if (hasNonCertContent) {
        const detectedCategory = nonCertDetections.gaming.length > 0 ? 'gaming' :
                                nonCertDetections.socialMedia.length > 0 ? 'social media' :
                                nonCertDetections.entertainment.length > 0 ? 'entertainment' :
                                'personal content';
        
        console.log('❌ REJECTION: Non-certificate content detected');
        return {
          valid: false,
          reason: `Document appears to be ${detectedCategory} content, not a maritime certificate. Detected keywords: ${Object.values(nonCertDetections).flat().slice(0, 3).join(', ')}. Please upload a valid maritime certificate document.`,
          confidence: 0.9,
          validationChecks,
          detectedCategory,
          matchedNonCertKeywords: Object.values(nonCertDetections).flat()
        };
      }
      
      // RULE 2: If no maritime content → REJECT
      if (!hasMaritimeContent) {
        console.log('❌ REJECTION: No maritime content detected');
        return {
          valid: false,
          reason: `Document does not contain maritime-related content. Found ${maritimeCount} maritime keywords (minimum 2 required). Please upload a valid maritime certificate document.`,
          confidence: 0.7,
          validationChecks
        };
      }
      
      // RULE 3: If maritime content but no certificate type match → REJECT
      if (!hasCertificateType) {
        console.log('❌ REJECTION: Maritime content found but no certificate type match');
        return {
          valid: false,
          reason: `Document contains maritime content but does not match any known certificate type. Found maritime keywords: ${maritimeMatches.slice(0, 5).join(', ')}. Please ensure you're uploading one of the valid certificate types.`,
          confidence: 0.6,
          validationChecks,
          maritimeKeywordsFound: maritimeMatches
        };
      }
      
      // RULE 4: If all checks pass → ACCEPT
      if (hasMaritimeContent && hasCertificateType && !hasNonCertContent) {
        const matchedCertType = certificateTypeMatches[0].type;
        console.log('✅ ACCEPTANCE: All validation checks passed');
        return {
          valid: true,
          reason: `Document validated as ${matchedCertType}. Maritime keywords: ${maritimeCount}, Certificate type: ${matchedCertType}`,
          confidence: 0.8,
          validationChecks,
          certificateType: matchedCertType,
          maritimeKeywordsFound: maritimeMatches
        };
      }
      
      // RULE 5: Edge case - allow through for full scan
      console.log('⚠️ UNCLEAR: Allowing through for full hybrid scan');
      return {
        valid: true,
        reason: 'Early validation inconclusive - will validate during full scan with hybrid OCR',
        confidence: 0.4,
        requiresFullScan: true,
        validationChecks
      };
      
    } catch (error) {
      console.error('❌ Early validation error:', error);
      return {
        valid: true, // Allow through on error
        reason: `Validation error: ${error.message}. Will validate during full scan.`,
        confidence: 0.2,
        requiresFullScan: true,
        validationChecks: {
          error: error.message
        }
      };
    } finally {
      setValidatingFile(false);
    }
  };

  // Handle file selection with early validation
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

      // Early validation - check if it's a valid certificate type
      const validationResult = await validateCertificateEarly(file);
      
      if (!validationResult.valid) {
        // Tag as invalid document
        setFileValidationStatus('invalid');
        showAnimatedError(
          `❌ Invalid Document Detected\n\n${validationResult.reason}\n\n` +
          `Confidence: ${(validationResult.confidence * 100).toFixed(1)}%\n\n` +
          `Please upload a valid maritime certificate document or use "Enter Details Manually" if this is a valid certificate.`
        );
        // Clear the file selection
        setSelectedFile(null);
        setPreviewUrl(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }
      
      // File passed early validation
      setFileValidationStatus('valid');
      setSelectedFile(file);
      
      // Create preview URL
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        // For PDFs, show a placeholder
        setPreviewUrl('/pdf-placeholder.png');
      }
      
      console.log('✅ File passed early validation:', {
        fileName: file.name,
        confidence: `${(validationResult.confidence * 100).toFixed(1)}%`,
        certificateType: validationResult.certificateType || 'Unknown',
        requiresFullScan: validationResult.requiresFullScan || false
      });
    }
  };

  // Real OCR processing function with hybrid approach (Tesseract + OCR.space)
  const processOCR = async (file) => {
    setOcrProcessing(true);
    setOcrResults(null);
    
    try {
      console.log('Starting OCR processing for certificate:', file.name);
      console.log('🔄 Using hybrid OCR approach: Tesseract.js (default) + OCR.space (fallback)');
      
      // Step 1: Process document with hybrid OCR service (Tesseract first, OCR.space fallback)
      console.log('⚡ Step 1: Processing with Tesseract.js...');
      const ocrResult = await ocrService.processDocument(file);
      console.log('📊 Primary OCR Result:', {
        success: ocrResult.success,
        method: ocrResult.method || ocrResult.methods?.used,
        quality: ocrResult.quality ? `${(ocrResult.quality * 100).toFixed(1)}%` : 'N/A',
        textLength: ocrResult.text?.length || 0
      });
      
      // Step 2: If primary OCR failed or quality is low, try OCR.space as fallback
      let finalOcrResult = ocrResult;
      let fallbackOcrResult = null;
      
      if (!ocrResult.success || (ocrResult.quality && ocrResult.quality < 0.5)) {
        console.log('⚠️ Primary OCR failed or low quality, trying OCR.space fallback...');
        try {
          // Try OCR.space by processing with preferOCRspace option
          fallbackOcrResult = await ocrService.processDocument(file, { preferOCRspace: true });
          console.log('📊 Fallback OCR Result:', {
            success: fallbackOcrResult.success,
            method: fallbackOcrResult.method,
            textLength: fallbackOcrResult.text?.length || 0
          });
          
          if (fallbackOcrResult.success) {
            // Compare quality and use the better result
            const primaryQuality = ocrResult.quality || 0;
            const fallbackQuality = ocrService.calculateTextQuality(fallbackOcrResult.text);
            
            if (fallbackQuality > primaryQuality) {
              console.log(`✅ OCR.space result (${(fallbackQuality * 100).toFixed(1)}%) better, using OCR.space`);
              finalOcrResult = fallbackOcrResult;
            } else {
              console.log(`✅ Primary result (${(primaryQuality * 100).toFixed(1)}%) is better, using primary`);
            }
          }
        } catch (fallbackError) {
          console.warn('⚠️ OCR.space fallback failed:', fallbackError);
        }
      }
      
      if (!finalOcrResult.success) {
        throw new Error(finalOcrResult.error || 'OCR processing failed with both methods');
      }
      
      // Step 3: Comprehensive validation with OCR text (double-check approach)
      console.log('🔍 Step 2: Performing comprehensive validation with OCR text...');
      
      // First try seafarer document validation, then fall back to certificate validation
      let validationResult = await imageValidationService.validateImageContent(file, finalOcrResult.text, 'seafarer');
      console.log('📋 Seafarer validation result:', {
        valid: validationResult.valid,
        confidence: `${(validationResult.confidence * 100).toFixed(1)}%`,
        reason: validationResult.reason
      });
      
      // If seafarer validation fails, try certificate validation
      if (!validationResult.valid) {
        console.log('🔍 Seafarer validation failed, trying certificate validation...');
        validationResult = await imageValidationService.validateImageContent(file, finalOcrResult.text, 'certificate');
        console.log('📋 Certificate validation result:', {
          valid: validationResult.valid,
          confidence: `${(validationResult.confidence * 100).toFixed(1)}%`,
          reason: validationResult.reason
        });
      }
      
      // Step 4: If validation still fails, try validating with fallback OCR text (double-check)
      if (!validationResult.valid && fallbackOcrResult && fallbackOcrResult.success && fallbackOcrResult.text) {
        console.log('🔄 Step 3: Primary validation failed, trying validation with OCR.space text (double-check)...');
        const fallbackValidation = await imageValidationService.validateImageContent(file, fallbackOcrResult.text, 'certificate');
        console.log('📋 Fallback validation result:', {
          valid: fallbackValidation.valid,
          confidence: `${(fallbackValidation.confidence * 100).toFixed(1)}%`,
          reason: fallbackValidation.reason
        });
        
        // Use fallback validation if it's better
        if (fallbackValidation.valid || fallbackValidation.confidence > validationResult.confidence) {
          console.log('✅ Fallback validation is better, using fallback OCR result');
          validationResult = fallbackValidation;
          finalOcrResult = fallbackOcrResult;
        }
      }
      
      // Step 5: Final validation check
      if (!validationResult.valid) {
        const errorMessage = `Certificate validation failed: ${validationResult.reason}. Please ensure you're uploading a valid certificate document.`;
        showAnimatedError(errorMessage);
        throw new Error(errorMessage);
      }
      
      console.log(`✅ Validation passed with ${(validationResult.confidence * 100).toFixed(1)}% confidence using ${finalOcrResult.method || 'hybrid'} OCR`);
      
      // Step 6: Extract certificate data from best OCR result
      let extractedData = null;
      if (finalOcrResult.text) {
        extractedData = await dataExtractionService.extractDocumentData(
          finalOcrResult.text, 
          'certificate'
        );
        console.log('Extracted certificate data:', extractedData);
      }
      
      // Use certificate dates from OCR if available
      const certificateDates = finalOcrResult.certificateDates || {};
      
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
        remarks: `OCR extracted from ${file.name} using ${finalOcrResult.method || 'hybrid'} OCR (${finalOcrResult.quality ? (finalOcrResult.quality * 100).toFixed(1) + '% quality' : 'validated'})`,
        
        // Critical certificate information for authenticity verification
        certificateHolder: extractedData?.certificateData?.certificateHolder || '',
        authorizedVesselsService: extractedData?.certificateData?.authorizedVesselsService || '',
        legalBasis: extractedData?.certificateData?.legalBasis || ''
      };
      
      console.log('Combined certificate data:', combinedData);
      
      // Check for duplicate certificate type before auto-filling
      if (combinedData.certificateType && isDuplicateCertificateType(combinedData.certificateType)) {
        const errorMsg = `Duplicate Certificate Type Detected!\n\n` +
                        `The certificate type "${combinedData.certificateType}" already exists for this vessel.\n\n` +
                        `Please select a different certificate type or verify that you're not uploading a duplicate certificate.`;
        showAnimatedError(errorMsg);
        // Still show the form but clear the certificate type so user can select manually
        setOcrResults(combinedData);
        setCertificateForm({
          ...combinedData,
          certificateType: '' // Clear the duplicate type
        });
        setShowForm(true);
        return;
      }
      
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
     
     // Check for duplicate certificate type before saving
     if (isDuplicateCertificateType(certificateForm.certificateType)) {
       showAnimatedError(
         `Cannot Save: Duplicate Certificate Type!\n\n` +
         `The certificate type "${certificateForm.certificateType}" already exists for this vessel.\n\n` +
         `Please select a different certificate type or delete the existing certificate first.`
       );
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
    // Check for duplicate certificate type before updating (exclude current certificate)
    if (isDuplicateCertificateType(certificateForm.certificateType, certificateId)) {
      showAnimatedError(
        `Cannot Update: Duplicate Certificate Type!\n\n` +
        `The certificate type "${certificateForm.certificateType}" already exists for this vessel.\n\n` +
        `Please select a different certificate type.`
      );
      return;
    }
    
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
    setFileValidationStatus(null);
    setValidatingFile(false);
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
  // If dateIssued is provided, use it as the base date, otherwise use today
  const calculateExpiryStatus = (expiryDate, dateIssued = null) => {
    if (!expiryDate) return null;
    
    const expiry = new Date(expiryDate);
    
    // Determine base date: use dateIssued if available, otherwise use today
    let baseDate;
    if (dateIssued) {
      baseDate = new Date(dateIssued);
    } else {
      baseDate = new Date();
    }
    
    // Reset time to start of day for accurate calculation
    baseDate.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    
    // Calculate the difference
    const diffTime = expiry.getTime() - baseDate.getTime();
    const totalDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    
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
    
    // Determine overall status based on total days difference
    let status = 'VALID';
    let statusColor = 'valid';
    
    if (totalDays < 0) {
      status = 'EXPIRED';
      statusColor = 'expired';
    } else if (totalDays <= 30) {
      status = 'EXPIRING SOON';
      statusColor = 'expiring-soon';
    } else if (totalDays <= 90) {
      status = 'VALID (WARNING)';
      statusColor = 'warning';
    }
    
    return {
      days: days, // Calculated remaining days (after years and months)
      totalDays: totalDays, // Total days difference for status calculation
      years,
      months,
      daysRemaining: days,
      status,
      statusColor,
      isExpired: totalDays < 0,
      isExpiringSoon: totalDays <= 30 && totalDays > 0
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
            disabled={uploading || ocrProcessing || validatingFile}
          />
          
          {/* Show validation status */}
          {validatingFile && (
            <div className="validation-status validating">
              <i className="fas fa-spinner fa-spin"></i>
              Validating document...
            </div>
          )}
          
          {fileValidationStatus === 'valid' && selectedFile && (
            <div className="validation-status valid">
              <i className="fas fa-check-circle"></i>
              Document validated as certificate
            </div>
          )}
          
          {fileValidationStatus === 'invalid' && (
            <div className="validation-status invalid">
              <i className="fas fa-times-circle"></i>
              Invalid document detected
            </div>
          )}
          
          <button
            onClick={handleScanCertificate}
            disabled={!selectedFile || uploading || ocrProcessing || validatingFile || fileValidationStatus === 'invalid'}
            className="upload-btn"
          >
            {ocrProcessing ? 'Processing OCR...' : 'Scan Certificate'}
          </button>
          <button
            onClick={handleManualEntry}
            disabled={!selectedFile || uploading || ocrProcessing || validatingFile}
            className="upload-btn"
          >
            {uploading ? 'Please wait...' : 'Enter Details Manually'}
          </button>
        </div>

        {/* File Preview */}
        {previewUrl && fileValidationStatus === 'valid' && (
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
                onChange={(e) => {
                  const selectedType = e.target.value;
                  // Check for duplicate when user selects a certificate type
                  if (selectedType && isDuplicateCertificateType(selectedType, editingCertificate?.id)) {
                    showAnimatedError(
                      `Duplicate Certificate Type!\n\n` +
                      `The certificate type "${selectedType}" already exists for this vessel.\n\n` +
                      `Please select a different certificate type.`
                    );
                    // Don't update the form if it's a duplicate
                    return;
                  }
                  setCertificateForm(prev => ({ ...prev, certificateType: selectedType }));
                }}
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
                   const expiryStatus = calculateExpiryStatus(certificateForm.expiryDate, certificateForm.dateIssued);
                   if (!expiryStatus) return null;
                   
                   // Debug logging
                   console.log('Expiry Status Calculation:', {
                     dateIssued: certificateForm.dateIssued,
                     expiryDate: certificateForm.expiryDate,
                     expiryStatus,
                     days: expiryStatus.days,
                     months: expiryStatus.months,
                     years: expiryStatus.years,
                     status: expiryStatus.status,
                     statusColor: expiryStatus.statusColor
                   });
                   
                   return (
                     <div className="expiry-status-container">
                       <div className="expiry-time-boxes">
                         <div className="time-box">
                           <div className="time-label">DAYS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.totalDays < 0 ? `-${Math.abs(expiryStatus.days)}` : expiryStatus.days}
                           </div>
                         </div>
                         <div className="time-box">
                           <div className="time-label">MONTHS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.totalDays < 0 ? `-${expiryStatus.months}` : expiryStatus.months}
                           </div>
                         </div>
                         <div className="time-box">
                           <div className="time-label">YEARS</div>
                           <div className={`time-value ${expiryStatus.statusColor}`}>
                             {expiryStatus.totalDays < 0 ? `-${expiryStatus.years}` : expiryStatus.years}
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
