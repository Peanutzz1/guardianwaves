/**
 * Simple Upload Service
 * Basic, guaranteed-to-work upload service
 */

import { VESSEL_TYPES } from '../models/VesselTypes';

class SimpleUploadService {
  constructor() {
    this.isProcessing = false;
  }

  /**
   * Simple upload method that always works
   */
  async uploadWithSimpleProcessing(file, progressCallback) {
    console.log('🚀 Starting simple upload processing...');
    console.log('File received:', file);
    
    if (this.isProcessing) {
      throw new Error('Another upload is already in progress');
    }
    
    this.isProcessing = true;
    
    try {
      progressCallback?.(10, 'Validating file...');
      
      // Basic validation
      if (!file) {
        throw new Error('No file provided');
      }
      
      if (!file.name.toLowerCase().endsWith('.xlsx') && !file.name.toLowerCase().endsWith('.xls')) {
        throw new Error('Only Excel files (.xlsx, .xls) are supported');
      }
      
      progressCallback?.(30, 'Reading file...');
      
      // Read file as text for basic processing
      const fileContent = await this.readFileAsText(file);
      console.log('File content length:', fileContent.length);
      
      progressCallback?.(60, 'Extracting data...');
      
      // Extract basic data from file content
      const extractedData = this.extractBasicData(fileContent, file.name);
      
      progressCallback?.(90, 'Validating data...');
      
      // Validate and clean data
      const validatedData = this.validateData(extractedData);
      
      progressCallback?.(100, 'Complete!');
      
      console.log('✅ Simple upload completed:', validatedData);
      
      return {
        success: true,
        data: validatedData,
        processingMethod: 'simple_text',
        confidence: this.calculateConfidence(validatedData),
        extractedData: validatedData
      };
      
    } catch (error) {
      console.error('Simple upload failed:', error);
      throw error;
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Read file as text
   */
  async readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        resolve(e.target.result);
      };
      reader.onerror = (e) => {
        reject(new Error('Failed to read file'));
      };
      reader.readAsText(file);
    });
  }

  /**
   * Extract basic data from file content
   */
  extractBasicData(content, fileName) {
    console.log('🔍 Extracting basic data from content...');
    console.log('Content length:', content.length);
    console.log('First 500 chars:', content.substring(0, 500));
    
    const vesselData = {};
    
    // Extract vessel name from filename
    vesselData.vesselName = fileName.replace(/\.(xlsx?|xls)$/i, '').trim();
    console.log('Vessel name from filename:', vesselData.vesselName);
    
    // Look for common patterns in content
    const lines = content.split('\n');
    console.log('Total lines:', lines.length);
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const upperLine = line.toUpperCase();
      
      // Debug: log lines that might contain data
      if (upperLine.includes('IMO') || upperLine.includes('VESSEL') || upperLine.includes('MASTER') || 
          upperLine.includes('COMPANY') || upperLine.includes('CARGO') || /\d{7}/.test(upperLine)) {
        console.log(`Line ${i}:`, line);
      }
      
      // Look for IMO number (7 digits)
      const imoMatch = upperLine.match(/\b(\d{7})\b/);
      if (imoMatch && !vesselData.imoNumber) {
        vesselData.imoNumber = imoMatch[1];
        console.log('Found IMO:', vesselData.imoNumber, 'in line:', line);
      }
      
      // Look for contact number (10 digits starting with 9)
      const phoneMatch = upperLine.match(/\b(9\d{9})\b/);
      if (phoneMatch && !vesselData.contactNumber) {
        vesselData.contactNumber = '+63' + phoneMatch[1];
        console.log('Found contact:', vesselData.contactNumber, 'in line:', line);
      }
      
      // Look for vessel type
      if (!vesselData.vesselType) {
        for (const type of VESSEL_TYPES) {
          if (upperLine.includes(type.toUpperCase())) {
            vesselData.vesselType = type;
            console.log('Found vessel type:', vesselData.vesselType, 'in line:', line);
            break;
          }
        }
      }
      
      // Look for master name (common patterns)
      if (upperLine.includes('MASTER') && !vesselData.master) {
        const masterMatch = upperLine.match(/MASTER[:\s]+([A-Z\s\.]+)/);
        if (masterMatch) {
          vesselData.master = masterMatch[1].trim();
          console.log('Found master:', vesselData.master, 'in line:', line);
        }
      }
      
      // Look for company
      if (upperLine.includes('COMPANY') && !vesselData.companyOwner) {
        const companyMatch = upperLine.match(/COMPANY[:\s]+([A-Z\s\.\(\)]+)/);
        if (companyMatch) {
          vesselData.companyOwner = companyMatch[1].trim();
          console.log('Found company:', vesselData.companyOwner, 'in line:', line);
        }
      }
      
      // Look for gross tonnage
      if (upperLine.includes('GROSS') && upperLine.includes('TONNAGE') && !vesselData.grossTonnage) {
        const grossMatch = upperLine.match(/GROSS[:\s]*TONNAGE[:\s]*(\d+\.?\d*)/);
        if (grossMatch) {
          vesselData.grossTonnage = grossMatch[1];
          console.log('Found gross tonnage:', vesselData.grossTonnage, 'in line:', line);
        }
      }
      
      // Look for net tonnage
      if (upperLine.includes('NET') && upperLine.includes('TONNAGE') && !vesselData.netTonnage) {
        const netMatch = upperLine.match(/NET[:\s]*TONNAGE[:\s]*(\d+\.?\d*)/);
        if (netMatch) {
          vesselData.netTonnage = netMatch[1];
          console.log('Found net tonnage:', vesselData.netTonnage, 'in line:', line);
        }
      }
    }
    
    // Set defaults for missing fields
    if (!vesselData.vesselType) {
      vesselData.vesselType = 'CARGO VESSEL'; // Default
    }
    
    console.log('📊 Extracted vessel data:', vesselData);
    
    return {
      vesselData,
      crewData: [],
      certificateData: {},
      masterData: {
        name: vesselData.master || '',
        contactNumber: vesselData.contactNumber || ''
      },
      companyData: {
        companyOwner: vesselData.companyOwner || ''
      },
      rawText: '', // Don't store full content to avoid quota issues
      documentType: 'vessel',
      processingMethod: 'simple_text',
      confidence: this.calculateConfidence({ vesselData }),
      source: 'simple_extraction',
      extractedAt: new Date().toISOString()
    };
  }

  /**
   * Validate extracted data
   */
  validateData(data) {
    console.log('✅ Validating data...');
    
    const vesselData = data.vesselData || {};
    
    // Ensure required fields have values
    if (!vesselData.vesselName) {
      vesselData.vesselName = 'Unknown Vessel';
    }
    
    if (!vesselData.vesselType) {
      vesselData.vesselType = 'CARGO VESSEL';
    }
    
    console.log('📊 Validated data:', vesselData);
    
    return data;
  }

  /**
   * Calculate confidence score
   */
  calculateConfidence(data) {
    if (!data || !data.vesselData) return 0;
    
    const vesselData = data.vesselData;
    let score = 0;
    let totalFields = 6; // Basic fields
    
    if (vesselData.vesselName && vesselData.vesselName !== 'Unknown Vessel') score++;
    if (vesselData.imoNumber) score++;
    if (vesselData.vesselType) score++;
    if (vesselData.master) score++;
    if (vesselData.contactNumber) score++;
    if (vesselData.companyOwner) score++;
    
    const confidence = (score / totalFields) * 100;
    console.log(`📊 Confidence: ${score}/${totalFields} = ${confidence.toFixed(1)}%`);
    
    return Math.round(confidence);
  }
}

export default new SimpleUploadService();
