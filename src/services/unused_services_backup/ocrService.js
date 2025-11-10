// Google Cloud Vision API OCR Service
// This service handles OCR processing for uploaded documents

import { ocrConfig } from '../config/ocrConfig';

class OCRService {
  constructor() {
    this.apiKey = ocrConfig.apiKey;
    this.baseUrl = 'https://vision.googleapis.com/v1/images:annotate';
    this.settings = ocrConfig.settings;
  }

  // Extract text from image or PDF using Google Cloud Vision API
  async extractText(file) {
    try {
      // Convert file to base64
      const base64 = await this.fileToBase64(file);
      
      const requestBody = {
        requests: [
          {
            image: {
              content: base64
            },
            features: [
              {
                type: 'TEXT_DETECTION',
                maxResults: 1
              }
            ]
          }
        ]
      };

      const response = await fetch(`${this.baseUrl}?key=${this.apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`OCR API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      if (data.responses && data.responses[0] && data.responses[0].textAnnotations) {
        const fullText = data.responses[0].textAnnotations[0].description;
        return {
          success: true,
          text: fullText,
          rawResponse: data.responses[0]
        };
      } else {
        return {
          success: false,
          text: '',
          error: 'No text found in document'
        };
      }
    } catch (error) {
      console.error('OCR extraction error:', error);
      return {
        success: false,
        text: '',
        error: error.message
      };
    }
  }

  // Convert file to base64
  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        // Remove data URL prefix to get just the base64 content
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  }

  // Fallback OCR using Tesseract.js for client-side processing
  async extractTextFallback(file) {
    try {
      // Dynamic import to avoid bundling issues
      const Tesseract = await import('tesseract.js');
      
      const { data: { text } } = await Tesseract.recognize(file, 'eng', {
        logger: m => console.log('OCR Progress:', m)
      });

      return {
        success: true,
        text: text,
        method: 'tesseract'
      };
    } catch (error) {
      console.error('Tesseract OCR error:', error);
      return {
        success: false,
        text: '',
        error: error.message,
        method: 'tesseract'
      };
    }
  }

  // Main OCR method with fallback
  async processDocument(file) {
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
    
    // Try Google Cloud Vision first
    if (this.apiKey && this.apiKey !== 'YOUR_GOOGLE_CLOUD_API_KEY_HERE') {
      try {
        const result = await this.extractText(file);
        if (result.success) {
          console.log('Google Cloud Vision OCR successful');
          return { ...result, method: 'google-cloud' };
        }
        console.log('Google Cloud Vision failed, trying fallback...');
      } catch (error) {
        console.error('Google Cloud Vision error:', error);
      }
    } else {
      console.log('Google Cloud API key not configured, using fallback...');
    }

    // Fallback to Tesseract.js if enabled
    if (this.settings.enableFallback) {
      console.log('Using Tesseract.js fallback OCR');
      return await this.extractTextFallback(file);
    }
    
    return {
      success: false,
      text: '',
      error: 'OCR processing failed and fallback is disabled',
      method: 'failed'
    };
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
