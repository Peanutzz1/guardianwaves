// Enhanced Upload Service with OCR and Data Extraction
// Integrates with existing Cloudinary upload and adds OCR processing

import { uploadToCloudinary } from '../utils/uploadUtils';
import ocrService from './ocrService';
import dataExtractionService from './dataExtractionService';

class EnhancedUploadService {
  constructor() {
    this.supportedFileTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg', 
      'image/png',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv'
    ];
  }

  // Main upload method with OCR processing
  async uploadWithOCR(file, options = {}) {
    const {
      documentType = 'auto',
      enableOCR = true,
      extractData = true,
      onProgress = () => {},
      onOCRProgress = () => {}
    } = options;

    console.log('Starting enhanced upload process...');
    console.log('File:', file.name, 'Type:', file.type, 'Size:', file.size);

    try {
      // Step 1: Validate file
      if (!this.isValidFile(file)) {
        throw new Error('Invalid file type or size');
      }

      // Step 2: Upload to Cloudinary
      onProgress(10, 'Uploading file to cloud storage...');
      const uploadResult = await uploadToCloudinary(file);
      onProgress(50, 'File uploaded successfully');

      let ocrResult = null;
      let extractedData = null;

      // Step 3: OCR Processing (if enabled and file type supports it)
      if (enableOCR && this.supportsOCR(file)) {
        onProgress(60, 'Processing document with OCR...');
        onOCRProgress(0, 'Starting OCR...');
        
        ocrResult = await ocrService.processDocument(file);
        
        if (ocrResult.success) {
          onOCRProgress(50, 'OCR completed, extracting data...');
          console.log('OCR successful, extracted text length:', ocrResult.text.length);
          
          // Step 4: Data Extraction
          if (extractData) {
            onProgress(80, 'Extracting structured data...');
            extractedData = await dataExtractionService.extractDocumentData(
              ocrResult.text, 
              documentType
            );
            onOCRProgress(100, 'Data extraction completed');
          }
        } else {
          console.warn('OCR failed:', ocrResult.error);
          onOCRProgress(100, 'OCR failed, manual entry required');
        }
      }

      // Step 5: Prepare final result
      const result = {
        success: true,
        upload: uploadResult,
        ocr: ocrResult,
        extractedData: extractedData,
        fileInfo: {
          name: file.name,
          type: file.type,
          size: file.size,
          uploadTime: new Date().toISOString()
        }
      };

      onProgress(100, 'Upload and processing completed');
      console.log('Enhanced upload completed:', result);
      
      return result;

    } catch (error) {
      console.error('Enhanced upload error:', error);
      throw new Error(`Upload failed: ${error.message}`);
    }
  }

  // Check if file is valid for upload
  isValidFile(file) {
    // Check file type
    if (!this.supportedFileTypes.includes(file.type)) {
      return false;
    }

    // Check file size (10MB max)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return false;
    }

    return true;
  }

  // Check if file type supports OCR
  supportsOCR(file) {
    const ocrSupportedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png'
    ];
    return ocrSupportedTypes.includes(file.type);
  }

  // Upload multiple files with OCR
  async uploadMultipleWithOCR(files, options = {}) {
    const results = [];
    const errors = [];

    for (let i = 0; i < files.length; i++) {
      try {
        const file = files[i];
        const fileOptions = {
          ...options,
          onProgress: (progress, message) => {
            options.onProgress?.(progress, message, i, files.length);
          }
        };

        const result = await this.uploadWithOCR(file, fileOptions);
        results.push(result);
      } catch (error) {
        errors.push({
          fileName: files[i].name,
          error: error.message
        });
      }
    }

    return {
      success: errors.length === 0,
      results,
      errors,
      totalFiles: files.length,
      successfulUploads: results.length,
      failedUploads: errors.length
    };
  }

  // Get upload status and progress
  getUploadStatus(uploadId) {
    // This could be enhanced to track uploads in a database
    // For now, return basic status
    return {
      id: uploadId,
      status: 'completed',
      timestamp: new Date().toISOString()
    };
  }

  // Process existing uploaded file with OCR
  async processExistingFile(fileUrl, fileType, options = {}) {
    try {
      // Download file from URL
      const response = await fetch(fileUrl);
      const blob = await response.blob();
      const file = new File([blob], 'downloaded_file', { type: fileType });

      // Process with OCR
      return await this.uploadWithOCR(file, {
        ...options,
        skipUpload: true // Skip Cloudinary upload since file already exists
      });
    } catch (error) {
      console.error('Error processing existing file:', error);
      throw new Error(`Failed to process existing file: ${error.message}`);
    }
  }

  // Extract data from structured files (Excel, CSV, Word)
  async processStructuredFile(file, options = {}) {
    try {
      console.log('Processing structured file:', file.name);
      
      // Import file parser utilities
      const { parseFile, extractVesselData, extractCrewData } = await import('../utils/fileParser');
      
      // Parse the file
      const parsedData = await parseFile(file);
      
      // Extract specific data based on file type
      let extractedData = {};
      
      if (parsedData.type === 'excel' || parsedData.type === 'csv') {
        // Extract vessel data
        extractedData.vesselData = extractVesselData(parsedData);
        
        // Extract crew data
        extractedData.crewData = extractCrewData(parsedData);
      } else if (parsedData.type === 'word') {
        // For Word documents, try to extract structured data
        extractedData.rawText = parsedData.text;
        extractedData.lines = parsedData.lines;
      }

      return {
        success: true,
        fileInfo: {
          name: file.name,
          type: file.type,
          size: file.size
        },
        parsedData,
        extractedData,
        method: 'structured_parsing'
      };

    } catch (error) {
      console.error('Structured file processing error:', error);
      throw new Error(`Failed to process structured file: ${error.message}`);
    }
  }
}

export default new EnhancedUploadService();
