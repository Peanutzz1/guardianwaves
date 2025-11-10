// OCR Configuration
// Optimized for Tesseract.js processing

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
  }
};

// Tesseract.js is used for all OCR processing
// No additional setup required - works out of the box!
