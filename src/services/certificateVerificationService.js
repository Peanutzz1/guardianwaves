/**
 * Certificate Verification Service
 * Provides automatic and manual verification capabilities for maritime certificates
 */

import { storage } from '../firebase';
import { ref, getMetadata } from 'firebase/storage';
import ocrService from './ocrService';
import dataExtractionService from './dataExtractionService';

export const certificateVerificationService = {
  /**
   * Perform comprehensive certificate verification
   * @param {Object} certificate - Certificate object with fileUrl, dates, etc.
   * @returns {Object} Verification results
   */
  async performComprehensiveVerification(certificate) {
    try {
      console.log('🔍 Starting comprehensive verification for certificate:', certificate.certificateType);
      console.log('🔍 Certificate data:', certificate);
      
      const results = {
        documentIntegrity: false,
        expiryStatus: 'UNKNOWN',
        formatValidation: false,
        authorityVerification: false,
        dateLogic: false,
        ocrVerification: null
      };

      // Perform each verification check with error handling
      try {
        results.documentIntegrity = await this.checkDocumentIntegrity(certificate);
        console.log('✅ Document integrity check completed');
      } catch (error) {
        console.error('❌ Document integrity check failed:', error);
        results.documentIntegrity = false;
      }

      try {
        results.expiryStatus = this.checkExpiryStatus(certificate.expiryDate);
        console.log('✅ Expiry status check completed');
      } catch (error) {
        console.error('❌ Expiry status check failed:', error);
        results.expiryStatus = 'UNKNOWN';
      }

      try {
        results.formatValidation = this.validateCertificateFormat(certificate);
        console.log('✅ Format validation completed');
      } catch (error) {
        console.error('❌ Format validation failed:', error);
        results.formatValidation = false;
      }

      try {
        results.authorityVerification = await this.verifyIssuingAuthority(certificate.issuingAuthority);
        console.log('✅ Authority verification completed');
      } catch (error) {
        console.error('❌ Authority verification failed:', error);
        results.authorityVerification = false;
      }

      try {
        results.dateLogic = this.validateDateLogic(certificate.dateIssued, certificate.expiryDate);
        console.log('✅ Date logic validation completed');
      } catch (error) {
        console.error('❌ Date logic validation failed:', error);
        results.dateLogic = false;
      }

      try {
        results.ocrVerification = await this.performOCRVerification(certificate);
        console.log('✅ OCR verification completed');
      } catch (error) {
        console.error('❌ OCR verification failed:', error);
        results.ocrVerification = null;
      }

      // Calculate overall verification score
      results.overallScore = this.calculateOverallScore(results);
      results.verificationStatus = this.getVerificationStatus(results.overallScore);
      
      console.log('✅ Verification completed:', results);
      return results;
    } catch (error) {
      console.error('❌ Verification failed:', error);
      return {
        error: error.message,
        verificationStatus: 'FAILED',
        overallScore: 0
      };
    }
  },

  /**
   * Check document integrity and authenticity
   * @param {Object} certificate - Certificate object
   * @returns {boolean} True if document appears authentic
   */
  async checkDocumentIntegrity(certificate) {
    try {
      if (!certificate.fileUrl) {
        console.warn('⚠️ No file URL provided for integrity check');
        return false;
      }

      // Check if it's a Cloudinary URL (most common case)
      if (certificate.fileUrl.includes('cloudinary.com')) {
        console.log('🔍 Checking Cloudinary file integrity:', certificate.fileUrl);
        
        // For Cloudinary files, perform basic URL validation
        const integrityChecks = {
          hasValidUrl: certificate.fileUrl.includes('cloudinary.com'),
          hasValidFormat: this.validateFileFormat(certificate.fileUrl),
          hasValidPath: certificate.fileUrl.includes('/upload/'),
          hasValidExtension: /\.(pdf|jpg|jpeg|png)$/i.test(certificate.fileUrl)
        };
        
        const passedChecks = Object.values(integrityChecks).filter(check => check === true).length;
        const totalChecks = Object.keys(integrityChecks).length;
        
        console.log('🔍 Cloudinary integrity results:', integrityChecks);
        console.log(`📊 Integrity score: ${passedChecks}/${totalChecks}`);
        
        return passedChecks >= totalChecks * 0.75; // 75% threshold
      }

      // For Firebase Storage files, get metadata
      console.log('🔍 Checking Firebase Storage file integrity:', certificate.fileUrl);
      const fileRef = ref(storage, certificate.fileUrl);
      const metadata = await getMetadata(fileRef);
      
      // Perform integrity checks
      const integrityChecks = {
        hasValidMetadata: metadata && metadata.size > 0,
        hasProperFormat: this.validateFileFormat(certificate.fileUrl),
        hasReasonableSize: metadata.size > 1000 && metadata.size < 50000000, // 1KB to 50MB
        hasValidTimestamp: metadata.timeCreated && new Date(metadata.timeCreated) <= new Date(),
        hasValidContentType: this.validateContentType(metadata.contentType)
      };
      
      const passedChecks = Object.values(integrityChecks).filter(check => check === true).length;
      const totalChecks = Object.keys(integrityChecks).length;
      
      console.log('🔍 Firebase integrity results:', integrityChecks);
      console.log(`📊 Integrity score: ${passedChecks}/${totalChecks}`);
      
      return passedChecks >= Math.ceil(totalChecks * 0.8); // 80% threshold
    } catch (error) {
      console.error('❌ Document integrity check failed:', error);
      return false;
    }
  },

  /**
   * Check certificate expiry status
   * @param {string} expiryDate - Certificate expiry date
   * @returns {string} Expiry status
   */
  checkExpiryStatus(expiryDate) {
    if (!expiryDate) return 'NO_EXPIRY_DATE';
    
    const today = new Date();
    const expiry = new Date(expiryDate);
    
    // Handle invalid dates
    if (isNaN(expiry.getTime())) {
      return 'INVALID_DATE';
    }
    
    const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    
    if (daysUntilExpiry < 0) {
      return 'EXPIRED';
    } else if (daysUntilExpiry <= 30) {
      return 'EXPIRING_SOON';
    } else if (daysUntilExpiry <= 90) {
      return 'EXPIRING_WITHIN_3_MONTHS';
    } else {
      return 'VALID';
    }
  },

  /**
   * Validate certificate format and required fields
   * @param {Object} certificate - Certificate object
   * @returns {boolean} True if format is valid
   */
  validateCertificateFormat(certificate) {
    const formatChecks = {
      hasValidType: certificate.certificateType && 
        certificate.certificateType.trim().length > 0,
      hasValidNumber: certificate.certificateNumber && 
        /^[A-Z0-9\-/]+$/.test(certificate.certificateNumber.trim()),
      hasValidAuthority: certificate.issuingAuthority && 
        certificate.issuingAuthority.trim().length > 0,
      hasValidDates: this.validateDateLogic(certificate.dateIssued, certificate.expiryDate),
      hasRequiredFields: this.checkRequiredFields(certificate)
    };
    
    const passedChecks = Object.values(formatChecks).filter(check => check === true).length;
    const totalChecks = Object.keys(formatChecks).length;
    
    console.log('🔍 Format validation results:', formatChecks);
    return passedChecks >= Math.ceil(totalChecks * 0.8); // 80% threshold
  },

  /**
   * Verify issuing authority legitimacy
   * @param {string} authority - Issuing authority name
   * @returns {boolean} True if authority is recognized
   */
  async verifyIssuingAuthority(authority) {
    if (!authority) return false;
    
    const recognizedAuthorities = [
      'MARINA',
      'Maritime Industry Authority',
      'Philippine Coast Guard',
      'PCG',
      'Bureau of Customs',
      'BOC',
      'Bureau of Immigration',
      'BI',
      'Department of Transportation',
      'DOTr',
      'International Maritime Organization',
      'IMO',
      'Classification Society',
      'Lloyd\'s Register',
      'Bureau Veritas',
      'DNV',
      'American Bureau of Shipping',
      'ABS'
    ];
    
    const normalizedAuthority = authority.toLowerCase().trim();
    const isRecognized = recognizedAuthorities.some(recognized => 
      normalizedAuthority.includes(recognized.toLowerCase()) ||
      recognized.toLowerCase().includes(normalizedAuthority)
    );
    
    console.log(`🔍 Authority verification: "${authority}" -> ${isRecognized ? 'RECOGNIZED' : 'UNRECOGNIZED'}`);
    return isRecognized;
  },

  /**
   * Validate date logic (issue date before expiry, etc.)
   * @param {string} dateIssued - Issue date
   * @param {string} expiryDate - Expiry date
   * @returns {boolean} True if dates are logical
   */
  validateDateLogic(dateIssued, expiryDate) {
    if (!dateIssued) return false;
    
    const issued = new Date(dateIssued);
    const expiry = new Date(expiryDate);
    const today = new Date();
    
    // Check for invalid dates
    if (isNaN(issued.getTime())) return false;
    if (expiryDate && isNaN(expiry.getTime())) return false;
    
    const dateChecks = {
      issueDateNotFuture: issued <= today,
      issueDateBeforeExpiry: !expiryDate || issued < expiry,
      expiryDateNotPast: !expiryDate || expiry > today,
      reasonableValidityPeriod: !expiryDate || this.isReasonableValidityPeriod(issued, expiry)
    };
    
    const passedChecks = Object.values(dateChecks).filter(check => check === true).length;
    const totalChecks = Object.keys(dateChecks).length;
    
    console.log('🔍 Date logic validation:', dateChecks);
    return passedChecks === totalChecks;
  },

  /**
   * Perform OCR-based verification
   * @param {Object} certificate - Certificate object
   * @returns {Object|null} OCR verification results
   */
  async performOCRVerification(certificate) {
    try {
      if (!certificate.fileUrl) {
        console.warn('⚠️ No file URL for OCR verification');
        return null;
      }

      // Only perform OCR on image files
      const fileExtension = certificate.fileUrl.split('.').pop().toLowerCase();
      if (!['jpg', 'jpeg', 'png', 'pdf'].includes(fileExtension)) {
        console.log('📄 File type not suitable for OCR verification');
        return null;
      }

      console.log('🔍 Performing OCR verification...');
      const ocrResults = await ocrService.extractText(certificate.fileUrl);
      
      if (!ocrResults || !ocrResults.text) {
        console.warn('⚠️ OCR extraction failed or returned no text');
        return null;
      }

      // Extract certificate data from OCR text
      const extractedData = dataExtractionService.extractCertificateData(ocrResults.text);
      
      const ocrVerification = {
        certificateNumberMatch: this.compareStrings(extractedData.certificateNumber, certificate.certificateNumber),
        authorityMatch: this.compareStrings(extractedData.authority, certificate.issuingAuthority),
        dateMatch: this.compareDates(extractedData.dateIssued, certificate.dateIssued),
        expiryDateMatch: this.compareDates(extractedData.expiryDate, certificate.expiryDate),
        overallConfidence: this.calculateOCRConfidence(extractedData, certificate)
      };
      
      console.log('✅ OCR verification completed:', ocrVerification);
      return ocrVerification;
    } catch (error) {
      console.error('❌ OCR verification failed:', error);
      return null;
    }
  },

  /**
   * Calculate overall verification score
   * @param {Object} results - Verification results
   * @returns {number} Score from 0-100
   */
  calculateOverallScore(results) {
    const weights = {
      documentIntegrity: 0.25,
      expiryStatus: 0.20,
      formatValidation: 0.20,
      authorityVerification: 0.15,
      dateLogic: 0.10,
      ocrVerification: 0.10
    };

    let score = 0;
    let totalWeight = 0;

    // Calculate score for each verification type
    Object.entries(weights).forEach(([key, weight]) => {
      if (results[key] !== undefined && results[key] !== null) {
        if (key === 'expiryStatus') {
          // Special handling for expiry status
          const expiryScore = this.getExpiryScore(results[key]);
          score += expiryScore * weight;
        } else if (key === 'ocrVerification') {
          // Special handling for OCR results
          const ocrScore = results[key] ? results[key].overallConfidence : 0;
          score += ocrScore * weight;
        } else {
          // Boolean results
          score += (results[key] ? 100 : 0) * weight;
        }
        totalWeight += weight;
      }
    });

    return totalWeight > 0 ? Math.round(score / totalWeight) : 0;
  },

  /**
   * Get verification status based on score
   * @param {number} score - Verification score
   * @returns {string} Status
   */
  getVerificationStatus(score) {
    if (score >= 90) return 'EXCELLENT';
    if (score >= 80) return 'GOOD';
    if (score >= 70) return 'FAIR';
    if (score >= 60) return 'POOR';
    return 'FAILED';
  },

  // Helper methods
  validateFileFormat(fileUrl) {
    const validExtensions = ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'];
    const extension = fileUrl.split('.').pop().toLowerCase();
    return validExtensions.includes(extension);
  },

  validateContentType(contentType) {
    const validTypes = [
      'image/jpeg',
      'image/jpg', 
      'image/png',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    return validTypes.includes(contentType);
  },

  checkRequiredFields(certificate) {
    const requiredFields = ['certificateType', 'dateIssued'];
    return requiredFields.every(field => certificate[field] && certificate[field].trim().length > 0);
  },

  isReasonableValidityPeriod(issued, expiry) {
    const validityDays = (expiry - issued) / (1000 * 60 * 60 * 24);
    // Reasonable validity: 1 day to 25 years
    return validityDays >= 1 && validityDays <= (25 * 365);
  },

  compareStrings(str1, str2) {
    if (!str1 || !str2) return 0;
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();
    
    if (s1 === s2) return 100;
    if (s1.includes(s2) || s2.includes(s1)) return 80;
    if (this.calculateSimilarity(s1, s2) > 0.8) return 60;
    return 0;
  },

  compareDates(date1, date2) {
    if (!date1 || !date2) return 0;
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0;
    
    const timeDiff = Math.abs(d1.getTime() - d2.getTime());
    const daysDiff = timeDiff / (1000 * 60 * 60 * 24);
    
    return daysDiff <= 1 ? 100 : daysDiff <= 7 ? 80 : daysDiff <= 30 ? 60 : 0;
  },

  calculateOCRConfidence(extractedData, certificate) {
    const matches = [
      this.compareStrings(extractedData.certificateNumber, certificate.certificateNumber),
      this.compareStrings(extractedData.authority, certificate.issuingAuthority),
      this.compareDates(extractedData.dateIssued, certificate.dateIssued)
    ].filter(score => score > 0);
    
    return matches.length > 0 ? Math.round(matches.reduce((sum, score) => sum + score, 0) / matches.length) : 0;
  },

  getExpiryScore(expiryStatus) {
    const scores = {
      'VALID': 100,
      'EXPIRING_WITHIN_3_MONTHS': 80,
      'EXPIRING_SOON': 60,
      'EXPIRED': 0,
      'NO_EXPIRY_DATE': 90,
      'INVALID_DATE': 0
    };
    return scores[expiryStatus] || 0;
  },

  calculateSimilarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 1.0;
    
    const distance = this.levenshteinDistance(longer, shorter);
    return (longer.length - distance) / longer.length;
  },

  levenshteinDistance(str1, str2) {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }
};

export default certificateVerificationService;










