// Google Cloud Vision API OCR Service
// Enhanced for certificate date extraction

import { ocrConfig } from '../config/ocrConfig';
import EnhancedImagePreprocessingService from './enhancedImagePreprocessingService';

class OCRService {
  constructor() {
    this.settings = ocrConfig.settings;
    this.ocrSpaceConfig = ocrConfig.ocrSpace;
    this.preprocessingService = new EnhancedImagePreprocessingService();
    // Cache for processed files to avoid re-scanning
    this.processedFilesCache = new Map();
    this.cacheMaxSize = 50; // Maximum number of cached files
  }

  // Generate cache key for file
  generateCacheKey(file) {
    return `${file.name}_${file.size}_${file.lastModified}`;
  }

  // Check if file is already processed
  getCachedResult(file) {
    const cacheKey = this.generateCacheKey(file);
    return this.processedFilesCache.get(cacheKey);
  }

  // Cache processed result
  setCachedResult(file, result) {
    const cacheKey = this.generateCacheKey(file);
    
    // Implement LRU cache eviction if needed
    if (this.processedFilesCache.size >= this.cacheMaxSize) {
      const firstKey = this.processedFilesCache.keys().next().value;
      this.processedFilesCache.delete(firstKey);
    }
    
    this.processedFilesCache.set(cacheKey, result);
  }

  // Extract text from image or PDF using Tesseract.js (optimized)
  async extractText(file) {
    try {
      console.log('🔍 Starting OCR processing for file:', file.name);
      
      // Cache disabled for testing - always process fresh
      console.log('🔄 Fresh OCR processing (cache disabled for testing):', file.name);
      
      // Use Tesseract.js directly (no Google Cloud Vision API)
      console.log('⚡ Using Tesseract.js for fast OCR processing...');
      return await this.extractTextWithTesseract(file);
      
    } catch (error) {
      console.error('OCR extraction error:', error);
      return {
        success: false,
        text: '',
        error: error.message
      };
    }
  }


  // OCR using Tesseract.js for client-side processing (primary method)
  async extractTextWithTesseract(file) {
    try {
      // Check if preprocessing is needed for Tesseract OCR
      let processedFile = file;
      if (this.preprocessingService.needsPreprocessing(file)) {
        // Use fast mode for SIRB files
        const isSIRBFile = file.name.toLowerCase().includes('sirb') || 
                          file.name.toLowerCase().includes('seafarer') ||
                          file.name.toLowerCase().includes('marina');
        
        if (isSIRBFile) {
          console.log('⚡ SIRB file detected, using fast preprocessing for Tesseract.js...');
          processedFile = await this.preprocessingService.preprocessImage(file, true);
        } else {
          console.log('🖼️ Non-SIRB file, applying full preprocessing for Tesseract.js...');
          processedFile = await this.preprocessingService.preprocessImage(file, false);
        }
        console.log('✅ Image preprocessing completed for Tesseract.js');
      }
      
      // Dynamic import to avoid bundling issues
      const { createWorker } = await import('tesseract.js');
      
      console.log('🔧 Initializing Tesseract.js with enhanced settings...');
      const worker = await createWorker('eng');
      
      // Configure Tesseract for better document recognition
      await worker.setParameters({
        tessedit_pageseg_mode: '6', // Assume a single uniform block of text
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:/-()[]{}| ',
        preserve_interword_spaces: '1',
        tessedit_ocr_engine_mode: '3' // Default neural nets LSTM engine
      });
      
      console.log('📄 Processing document with Tesseract.js...');
      const ret = await worker.recognize(processedFile);
      await worker.terminate();

      console.log('✅ Tesseract OCR completed. Text length:', ret.data.text.length);
      console.log('📝 Extracted text preview:', ret.data.text.substring(0, 200) + '...');

      const result = {
        success: true,
        text: ret.data.text,
        method: 'tesseract'
      };
      
      // Cache disabled for testing - fresh processing each time
      console.log('🔄 Fresh OCR result (no caching)');
      return result;
    } catch (error) {
      console.error('❌ Tesseract OCR error:', error);
      const result = {
        success: false,
        text: '',
        error: error.message,
        method: 'tesseract'
      };
      
      // Cache disabled for testing - fresh processing each time
      console.log('🔄 Fresh OCR error result (no caching)');
      return result;
    }
  }

  // Enhanced certificate date extraction specifically for Philippine maritime certificates
  extractCertificateDates(text) {
    console.log('Extracting certificate dates from text...');
    
    const datePatterns = {
      // Philippine maritime certificate date formats
      issued: [
        // "07 September 2017" format
        /(?:dated|issued\s+on|granted\s+on|decision\s+dated)\s+(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i,
        // Standard date formats
        /(?:date\s+issued|issued\s+date|issued\s+on)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
        /(?:issued)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
        // Look for dates after "decision dated"
        /decision\s+dated\s+(\d{1,2}\s+\w+\s+\d{4})/i
      ],
      expiry: [
        // "07 September 2042" format for expiry - handle OCR typos
        /(?:valid\s+until|expires?\s+on|expiry\s+date|until\s+)(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|Soptember|Soptembor|Septembor|October|November|December)\s+\d{4})/i,
        // Look for "to operate the ships" followed by date (common in CPC certificates)
        /to\s+operate\s+the\s+ships[^.]*?(\d{1,2}\s+\w+\s+\d{4})/i,
        // Look for "until" followed by date (common pattern)
        /until\s+(\d{1,2}\s+\w+\s+\d{4})/i,
        // Look for "from date thereof or until" pattern (CPC specific)
        /from\s+date\s+thereof\s+or\s+until\s+(\d{1,2}\s+\w+\s+\d{4})/i,
        // Standard expiry formats
        /(?:expiry\s+date|expires\s+on|valid\s+until|expiry)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
        /(?:valid\s+until)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
      ]
    };

    const extractedDates = {};

    // Extract issued date
    for (const pattern of datePatterns.issued) {
      const match = text.match(pattern);
      if (match) {
        extractedDates.dateIssued = this.normalizeDate(match[1].trim());
        console.log('Found issued date:', extractedDates.dateIssued);
        break;
      }
    }

    // Extract expiry date
    for (const pattern of datePatterns.expiry) {
      const match = text.match(pattern);
      if (match) {
        extractedDates.expiryDate = this.normalizeDate(match[1].trim());
        console.log('Found expiry date:', extractedDates.expiryDate);
        break;
      }
    }

    // Extract certificate type
    const typePatterns = [
      /CERTIFICATE\s+OF\s+PUBLIC\s+CONVENIENCE/i,
      /SAFETY\s+MANAGEMENT\s+CERTIFICATE/i,
      /CARGO\s+SECURING\s+MANUAL\s+COMPLIANCE\s+CERTIFICATE/i,
      /CERTIFICATE\s+OF\s+REGISTRY/i
    ];

    for (const pattern of typePatterns) {
      const match = text.match(pattern);
      if (match) {
        extractedDates.certificateType = match[0].toUpperCase();
        console.log('Found certificate type:', extractedDates.certificateType);
        break;
      }
    }

    return extractedDates;
  }

  // Normalize date format to YYYY-MM-DD
  normalizeDate(dateString) {
    if (!dateString) return null;
    
    console.log('Normalizing date:', dateString);
    
    // Handle Philippine format: "07 September 2017" - also handle OCR typos
    const monthNames = {
      'january': '01', 'february': '02', 'march': '03', 'april': '04',
      'may': '05', 'june': '06', 'july': '07', 'august': '08',
      'september': '09', 'soptember': '09', 'soptembor': '09', 'septembor': '09', // Handle OCR typos
      'october': '10', 'november': '11', 'december': '12'
    };

    const monthNamePattern = /(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|soptember|soptembor|septembor|october|november|december)\s+(\d{4})/i;
    const monthNameMatch = dateString.match(monthNamePattern);
    
    if (monthNameMatch) {
      const [, day, monthName, year] = monthNameMatch;
      const month = monthNames[monthName.toLowerCase()];
      const normalizedDate = `${year}-${month}-${day.padStart(2, '0')}`;
      console.log('Normalized month name date:', normalizedDate);
      return normalizedDate;
    }

    // Handle other date formats
    const formats = [
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/, // MM/DD/YYYY or DD/MM/YYYY
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})/, // MM/DD/YY or DD/MM/YY
    ];

    for (const format of formats) {
      const match = dateString.match(format);
      if (match) {
        let [, part1, part2, year] = match;
        
        // Convert 2-digit year to 4-digit
        if (year.length === 2) {
          year = parseInt(year) > 50 ? `19${year}` : `20${year}`;
        }

        // Assume DD/MM/YYYY format for Philippine dates
        const day = part1.padStart(2, '0');
        const month = part2.padStart(2, '0');
        
        const normalizedDate = `${year}-${month}-${day}`;
        console.log('Normalized standard date:', normalizedDate);
        return normalizedDate;
      }
    }

    console.log('Could not normalize date, returning original:', dateString);
    return dateString; // Return original if no format matched
  }

  // Convert file to base64 for OCR.space API
  async fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1]; // Remove data:image/jpeg;base64, prefix
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // OCR using OCR.space API (fallback for difficult documents)
  async extractTextWithOCRspace(file) {
    try {
      console.log('🌐 Using OCR.space API for OCR processing...');
      
      // Convert file to base64
      const base64Image = await this.fileToBase64(file);
      
      // Prepare form data
      const formData = new FormData();
      formData.append('apikey', this.ocrSpaceConfig.apiKey);
      formData.append('base64Image', `data:${file.type};base64,${base64Image}`);
      formData.append('language', this.ocrSpaceConfig.language);
      formData.append('OCREngine', this.ocrSpaceConfig.ocrEngine);
      formData.append('detectOrientation', this.ocrSpaceConfig.detectOrientation ? 'true' : 'false');
      formData.append('scale', this.ocrSpaceConfig.scale ? 'true' : 'false');
      formData.append('isOverlayRequired', this.ocrSpaceConfig.overlayRequired ? 'true' : 'false');
      
      // Make API request
      const response = await fetch(this.ocrSpaceConfig.apiUrl, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        throw new Error(`OCR.space API error: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      
      // Check for API errors
      if (data.OCRExitCode !== 1) {
        throw new Error(`OCR.space API returned error code: ${data.OCRExitCode}`);
      }
      
      // Extract text from all parsed results
      let extractedText = '';
      if (data.ParsedResults && data.ParsedResults.length > 0) {
        extractedText = data.ParsedResults.map(result => result.ParsedText || '').join('\n');
      }
      
      if (!extractedText || extractedText.trim().length === 0) {
        throw new Error('OCR.space API returned no text');
      }
      
      console.log('✅ OCR.space OCR completed. Text length:', extractedText.length);
      console.log('📝 Extracted text preview:', extractedText.substring(0, 200) + '...');
      
      return {
        success: true,
        text: extractedText,
        method: 'ocrspace',
        confidence: data.ParsedResults?.[0]?.TextOverlay?.HasOverlay ? 0.9 : 0.7 // Estimate confidence
      };
    } catch (error) {
      console.error('❌ OCR.space OCR error:', error);
      return {
        success: false,
        text: '',
        error: error.message,
        method: 'ocrspace'
      };
    }
  }

  // Calculate text quality/confidence score
  calculateTextQuality(text) {
    if (!text || text.length < 50) return 0;
    
    // Check for common certificate keywords
    const certificateKeywords = [
      'certificate', 'maritime', 'authority', 'marina', 'public', 'convenience',
      'issued', 'expiry', 'valid', 'date', 'number', 'holder', 'vessel'
    ];
    
    const lowerText = text.toLowerCase();
    const keywordMatches = certificateKeywords.filter(keyword => 
      lowerText.includes(keyword)
    ).length;
    
    // Check for date patterns
    const datePatterns = [
      /\d{1,2}\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i,
      /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g
    ];
    
    const hasDates = datePatterns.some(pattern => pattern.test(text));
    
    // Calculate confidence based on:
    // - Text length (longer is better, up to a point)
    // - Keyword matches
    // - Presence of dates
    const lengthScore = Math.min(text.length / 500, 1); // Normalize to 500 chars
    const keywordScore = keywordMatches / certificateKeywords.length;
    const dateScore = hasDates ? 0.3 : 0;
    
    const confidence = (lengthScore * 0.3) + (keywordScore * 0.4) + dateScore;
    
    return Math.min(confidence, 1);
  }

  // Main OCR method with hybrid approach (Tesseract.js + OCR.space fallback)
  async processDocument(file, options = {}) {
    console.log('Starting OCR processing for file:', file.name);
    
    // Validate file
    if (!this.isValidFile(file)) {
      return {
        success: false,
        text: '',
        error: 'Invalid file type or size for OCR processing',
        method: 'validation'
      };
    }
    
    // Check if OCR is enabled
    if (!this.settings.enabled) {
      return {
        success: false,
        text: '',
        error: 'OCR processing is disabled',
        method: 'disabled'
      };
    }
    
    const useHybrid = this.settings.useHybridApproach !== false;
    const preferOCRspace = this.settings.preferOCRspace || options.preferOCRspace;
    
    // Step 1: Try primary OCR method
    let primaryResult;
    let fallbackResult;
    
    if (preferOCRspace) {
      // Use OCR.space first, Tesseract as fallback
      console.log('🌐 Using OCR.space as primary OCR method...');
      primaryResult = await this.extractTextWithOCRspace(file);
      
      if (!primaryResult.success && useHybrid) {
        console.log('⚠️ OCR.space failed, falling back to Tesseract.js...');
        fallbackResult = await this.extractTextWithTesseract(file);
      }
    } else {
      // Use Tesseract first (default), OCR.space as fallback
      console.log('⚡ Using Tesseract.js as primary OCR method...');
      primaryResult = await this.extractTextWithTesseract(file);
      
      // Check if we should use fallback
      if (useHybrid) {
        const textQuality = primaryResult.success ? this.calculateTextQuality(primaryResult.text) : 0;
        const shouldUseFallback = !primaryResult.success || 
                                 textQuality < this.settings.tesseractConfidenceThreshold;
        
        if (shouldUseFallback) {
          console.log(`⚠️ Tesseract quality (${(textQuality * 100).toFixed(1)}%) below threshold, trying OCR.space fallback...`);
          fallbackResult = await this.extractTextWithOCRspace(file);
        }
      }
    }
    
    // Step 2: Choose best result
    let bestResult = primaryResult;
    
    if (fallbackResult && fallbackResult.success) {
      const primaryQuality = primaryResult.success ? this.calculateTextQuality(primaryResult.text) : 0;
      const fallbackQuality = this.calculateTextQuality(fallbackResult.text);
      
      if (fallbackQuality > primaryQuality) {
        console.log(`✅ OCR.space result (${(fallbackQuality * 100).toFixed(1)}%) better than Tesseract (${(primaryQuality * 100).toFixed(1)}%), using OCR.space result`);
        bestResult = fallbackResult;
      } else {
        console.log(`✅ Tesseract result (${(primaryQuality * 100).toFixed(1)}%) is sufficient, using Tesseract result`);
      }
    }
    
    // Step 3: Extract certificate dates if successful
    if (bestResult.success) {
      const certificateDates = this.extractCertificateDates(bestResult.text);
      
      return {
        ...bestResult,
        certificateDates: certificateDates,
        methods: {
          primary: primaryResult.method,
          fallback: fallbackResult?.method,
          used: bestResult.method
        },
        quality: this.calculateTextQuality(bestResult.text)
      };
    }
    
    return bestResult;
  }

  // Validate file for OCR processing
  isValidFile(file) {
    // Check file size
    if (file.size > this.settings.maxFileSize) {
      return false;
    }
    
    // Check file type
    return this.settings.supportedTypes.includes(file.type);
  }
}

export default new OCRService();
