// OCR Configuration
// Hybrid approach: Tesseract.js (default) + OCR.space (fallback)

export const ocrConfig = {
  // OCR Settings
  settings: {
    // Enable/disable OCR processing
    enabled: true,
    
    // Maximum file size for OCR processing (in bytes)
    maxFileSize: 10 * 1024 * 1024, // 10MB
    
    // Supported file types for OCR
    supportedTypes: [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png'
    ],
    
    // OCR processing timeout (in milliseconds)
    timeout: 30000, // 30 seconds
    
    // Hybrid OCR settings
    useHybridApproach: true, // Enable hybrid OCR (Tesseract + OCR.space fallback)
    tesseractConfidenceThreshold: 0.5, // If Tesseract confidence < this, try OCR.space
    preferOCRspace: false, // Set to true to use OCR.space first, Tesseract as fallback
  },
  
  // OCR.space API Configuration
  ocrSpace: {
    // API Key - same as mobile apps
    apiKey: 'K82969111988957',
    apiUrl: 'https://api.ocr.space/parse/image',
    
    // OCR Settings
    language: 'eng', // English
    ocrEngine: '2', // OCR Engine 2 (highest accuracy)
    detectOrientation: true,
    scale: true,
    overlayRequired: false,
    
    // Image Processing Settings
    maxWidth: 1200,
    compression: 0.8,
    format: 'JPEG',
  }
};

// Hybrid OCR Approach:
// 1. Default: Tesseract.js (free, offline, fast)
// 2. Fallback: OCR.space (for difficult documents, better accuracy)
// 3. Double-check: Both methods validate the document for better accuracy
