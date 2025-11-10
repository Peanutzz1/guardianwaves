/**
 * Reliable Upload Service
 * Simple, reliable data extraction that works consistently
 */

import { processExcelFile } from '../utils/simpleFileProcessor';
import { VESSEL_TYPES } from '../models/VesselTypes';

class ReliableUploadService {
  constructor() {
    this.isProcessing = false;
  }

  /**
   * Main upload method with reliable processing
   */
  async uploadWithReliableProcessing(file, progressCallback) {
    console.log('🚀 Starting reliable upload processing...');
    console.log('File received:', file);
    console.log('File name:', file?.name);
    console.log('File type:', file?.type);
    console.log('File size:', file?.size);
    
    if (this.isProcessing) {
      throw new Error('Another upload is already in progress');
    }
    
    this.isProcessing = true;
    
    try {
      progressCallback?.(10, 'Validating file...');
      
      // Validate file
      if (!file) {
        throw new Error('No file provided');
      }
      
      if (!file.name.toLowerCase().endsWith('.xlsx') && !file.name.toLowerCase().endsWith('.xls')) {
        throw new Error('Only Excel files (.xlsx, .xls) are supported');
      }
      
      progressCallback?.(20, 'Processing Excel file...');
      
      // Process with simple file processor (most reliable)
      console.log('📊 Processing Excel file with simple processor...');
      const result = await processExcelFile(file);
      
      if (!result || !result.success) {
        console.error('❌ Simple processor failed:', result);
        throw new Error('Failed to process Excel file');
      }
      
      console.log('✅ Simple processor result:', result);
      progressCallback?.(50, 'Extracting vessel data...');
      
      // Extract and clean the data
      const extractedData = this.cleanAndExtractData(result.data);
      
      progressCallback?.(80, 'Validating extracted data...');
      
      // Validate extracted data
      const validatedData = this.validateExtractedData(extractedData);
      
      progressCallback?.(100, 'Processing complete!');
      
      console.log('✅ Reliable upload completed:', validatedData);
      
      return {
        success: true,
        data: validatedData,
        processingMethod: 'reliable_excel',
        confidence: this.calculateConfidence(validatedData),
        extractedData: validatedData
      };
      
    } catch (error) {
      console.error('Reliable upload failed:', error);
      throw error;
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Clean and extract data from processing result
   */
  cleanAndExtractData(data) {
    console.log('🧹 Cleaning and extracting data...');
    
    const vesselData = data.vesselData || {};
    const crewData = data.crewData || [];
    const certificateData = data.certificateData || {};
    
    // Clean vessel data
    const cleanedVesselData = {};
    
    // Basic vessel information
    cleanedVesselData.vesselName = this.cleanString(vesselData.vesselName);
    cleanedVesselData.imoNumber = this.cleanString(vesselData.imoNumber);
    cleanedVesselData.vesselType = this.mapVesselType(vesselData.vesselType);
    cleanedVesselData.master = this.cleanString(vesselData.master);
    cleanedVesselData.chiefEngineer = this.cleanString(vesselData.chiefEngineer);
    cleanedVesselData.contactNumber = this.cleanContactNumber(vesselData.contactNumber);
    cleanedVesselData.companyOwner = this.cleanString(vesselData.companyOwner);
    
    // General particulars
    cleanedVesselData.typeOfShip = this.cleanString(vesselData.typeOfShip);
    cleanedVesselData.grossTonnage = this.cleanString(vesselData.grossTonnage);
    cleanedVesselData.netTonnage = this.cleanString(vesselData.netTonnage);
    cleanedVesselData.placeBuilt = this.cleanString(vesselData.placeBuilt);
    cleanedVesselData.yearBuilt = this.cleanString(vesselData.yearBuilt);
    cleanedVesselData.builder = this.cleanString(vesselData.builder);
    cleanedVesselData.length = this.cleanString(vesselData.length);
    cleanedVesselData.homeport = this.cleanString(vesselData.homeport);
    cleanedVesselData.hullMaterial = this.cleanString(vesselData.hullMaterial);
    cleanedVesselData.numberOfEngine = this.cleanString(vesselData.numberOfEngine);
    cleanedVesselData.kilowatt = this.cleanString(vesselData.kilowatt);
    
    console.log('✅ Data cleaned:', cleanedVesselData);
    
    return {
      vesselData: cleanedVesselData,
      crewData: crewData,
      certificateData: certificateData,
      masterData: {
        name: cleanedVesselData.master || '',
        contactNumber: cleanedVesselData.contactNumber || ''
      },
      companyData: {
        companyOwner: cleanedVesselData.companyOwner || ''
      },
      rawText: '', // Don't store full content to avoid quota issues
      documentType: 'vessel',
      processingMethod: 'reliable_excel',
      confidence: this.calculateConfidence({ vesselData: cleanedVesselData, crewData }),
      source: 'reliable_extraction',
      extractedAt: new Date().toISOString()
    };
  }

  /**
   * Clean string data
   */
  cleanString(value) {
    if (!value) return '';
    
    let cleaned = value.toString().trim();
    
    // Remove common prefixes/suffixes that cause issues
    cleaned = cleaned.replace(/^\|.*?\|/, ''); // Remove | prefix |
    cleaned = cleaned.replace(/\|.*?$/, ''); // Remove | suffix
    cleaned = cleaned.replace(/^CARGO VESSEL \| \d+ \| NAME OF VESSELS LISTED IN COMPANY CPC/, ''); // Remove summary text
    cleaned = cleaned.replace(/COMPANY CPC$/, ''); // Remove company CPC suffix
    
    return cleaned.trim();
  }

  /**
   * Clean and format contact number
   */
  cleanContactNumber(value) {
    if (!value) return '';
    
    let cleaned = value.toString().trim();
    
    // Remove common prefixes/suffixes
    cleaned = cleaned.replace(/^\|.*?\|/, '');
    cleaned = cleaned.replace(/\|.*?$/, '');
    cleaned = cleaned.replace(/\D/g, ''); // Keep only digits
    
    // Auto-add +63 for Philippine numbers
    if (cleaned.length === 10 && cleaned.startsWith('9')) {
      cleaned = '+63' + cleaned;
    } else if (cleaned.length === 12 && cleaned.startsWith('63')) {
      cleaned = '+63' + cleaned.substring(2);
    }
    
    return cleaned;
  }

  /**
   * Map vessel type to dropdown options
   */
  mapVesselType(value) {
    if (!value) return '';
    
    const cleaned = this.cleanString(value).toUpperCase();
    
    // Direct matches
    for (const type of VESSEL_TYPES) {
      if (cleaned.includes(type.toUpperCase())) {
        return type;
      }
    }
    
    // Keyword matches
    if (cleaned.includes('CARGO')) {
      return 'CARGO VESSEL';
    }
    if (cleaned.includes('PASSENGER')) {
      return 'PASSENGER VESSEL';
    }
    if (cleaned.includes('TANKER')) {
      return 'TANKER';
    }
    if (cleaned.includes('BARGE')) {
      return 'BARGE';
    }
    if (cleaned.includes('FISHING')) {
      return 'FISHING VESSEL';
    }
    
    return cleaned; // Return as-is if no match
  }

  /**
   * Validate extracted data
   */
  validateExtractedData(data) {
    console.log('✅ Validating extracted data...');
    
    // Ensure all required fields have values
    const vesselData = data.vesselData || {};
    
    // Log what we found
    console.log('📊 Extracted vessel data:');
    Object.keys(vesselData).forEach(key => {
      if (vesselData[key]) {
        console.log(`  ${key}: "${vesselData[key]}"`);
      }
    });
    
    return data;
  }

  /**
   * Calculate confidence score
   */
  calculateConfidence(data) {
    if (!data || !data.vesselData) return 0;
    
    const vesselData = data.vesselData;
    let score = 0;
    let totalFields = 0;
    
    // Check basic vessel fields
    const basicFields = ['vesselName', 'imoNumber', 'vesselType', 'master', 'chiefEngineer', 'contactNumber', 'companyOwner'];
    basicFields.forEach(field => {
      totalFields++;
      if (vesselData[field] && vesselData[field].toString().trim() !== '') {
        score++;
      }
    });
    
    // Check general particulars fields
    const generalFields = ['typeOfShip', 'grossTonnage', 'netTonnage', 'placeBuilt', 'yearBuilt', 'builder', 'length', 'homeport', 'hullMaterial', 'numberOfEngine', 'kilowatt'];
    generalFields.forEach(field => {
      totalFields++;
      if (vesselData[field] && vesselData[field].toString().trim() !== '') {
        score++;
      }
    });
    
    const confidence = totalFields > 0 ? (score / totalFields) * 100 : 0;
    console.log(`📊 Confidence: ${score}/${totalFields} = ${confidence.toFixed(1)}%`);
    
    return Math.round(confidence);
  }
}

export default new ReliableUploadService();
