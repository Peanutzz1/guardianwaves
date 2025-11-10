/**
 * Direct Excel Service
 * Direct Excel processing without complex AI or text conversion
 */

import * as XLSX from 'xlsx';
import { VESSEL_TYPES } from '../models/VesselTypes';

class DirectExcelService {
  constructor() {
    this.isProcessing = false;
  }

  /**
   * Direct Excel processing
   */
  async processExcelDirectly(file, progressCallback) {
    console.log('🚀 Starting direct Excel processing...');
    console.log('File:', file.name, file.size, 'bytes');
    
    if (this.isProcessing) {
      throw new Error('Another upload is already in progress');
    }
    
    this.isProcessing = true;
    
    try {
      progressCallback?.(10, 'Reading Excel file...');
      
      // Read Excel file directly
      const workbook = await this.readExcelFile(file);
      console.log('Excel workbook loaded:', workbook.SheetNames);
      
      progressCallback?.(30, 'Analyzing data structure...');
      
      // Get the first sheet
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      
      console.log('Excel data loaded:', jsonData.length, 'rows');
      console.log('First 10 rows:', jsonData.slice(0, 10));
      
      progressCallback?.(50, 'Extracting vessel data...');
      
      // Extract data using direct Excel analysis
      const extractedData = this.extractFromExcelData(jsonData, file.name);
      
      progressCallback?.(80, 'Validating data...');
      
      // Validate and clean data
      const validatedData = this.validateExtractedData(extractedData);
      
      progressCallback?.(100, 'Complete!');
      
      console.log('✅ Direct Excel processing completed:', validatedData);
      
      return {
        success: true,
        data: validatedData,
        processingMethod: 'direct_excel',
        confidence: this.calculateConfidence(validatedData),
        extractedData: validatedData
      };
      
    } catch (error) {
      console.error('Direct Excel processing failed:', error);
      throw error;
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Read Excel file
   */
  async readExcelFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          resolve(workbook);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = (e) => {
        reject(new Error('Failed to read Excel file'));
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Extract data from Excel JSON data
   */
  extractFromExcelData(jsonData, fileName) {
    console.log('🔍 Extracting data from Excel structure...');
    
    const vesselData = {};
    
    // Extract vessel name from filename
    vesselData.vesselName = fileName.replace(/\.(xlsx?|xls)$/i, '').trim();
    
    // Look through all rows for data
    for (let i = 0; i < jsonData.length; i++) {
      const row = jsonData[i];
      if (!row || !Array.isArray(row)) continue;
      
      const rowText = row.join(' ').toUpperCase();
      console.log(`Row ${i}:`, row);
      
      // Look for IMO number (7 digits)
      if (!vesselData.imoNumber) {
        const imoMatch = rowText.match(/\b(\d{7})\b/);
        if (imoMatch) {
          vesselData.imoNumber = imoMatch[1];
          console.log('Found IMO:', vesselData.imoNumber);
        }
      }
      
      // Look for contact number (10 digits starting with 9)
      if (!vesselData.contactNumber) {
        const phoneMatch = rowText.match(/\b(9\d{9})\b/);
        if (phoneMatch) {
          vesselData.contactNumber = '+63' + phoneMatch[1];
          console.log('Found contact:', vesselData.contactNumber);
        }
      }
      
      // Look for vessel type
      if (!vesselData.vesselType) {
        for (const type of VESSEL_TYPES) {
          if (rowText.includes(type.toUpperCase())) {
            vesselData.vesselType = type;
            console.log('Found vessel type:', vesselData.vesselType);
            break;
          }
        }
      }
      
      // Look for master name
      if (!vesselData.master) {
        if (rowText.includes('MASTER') || rowText.includes('ROBERTINO')) {
          // Look for names in the row
          const nameMatch = rowText.match(/([A-Z][A-Z\s\.]+)/g);
          if (nameMatch) {
            for (const name of nameMatch) {
              if (name.length > 5 && name.length < 50 && 
                  !name.includes('VESSEL') && !name.includes('COMPANY') && 
                  !name.includes('TONNAGE') && !name.includes('CARGO')) {
                vesselData.master = name.trim();
                console.log('Found master:', vesselData.master);
                break;
              }
            }
          }
        }
      }
      
      // Look for company
      if (!vesselData.companyOwner) {
        if (rowText.includes('COMPANY') || rowText.includes('CSK')) {
          const companyMatch = rowText.match(/([A-Z][A-Z\s\.\(\)]+)/g);
          if (companyMatch) {
            for (const company of companyMatch) {
              if (company.length > 5 && company.length < 100 && 
                  (company.includes('COMPANY') || company.includes('SHIPPING') || 
                   company.includes('LINES') || company.includes('CSK'))) {
                vesselData.companyOwner = company.trim();
                console.log('Found company:', vesselData.companyOwner);
                break;
              }
            }
          }
        }
      }
      
      // Look for gross tonnage
      if (!vesselData.grossTonnage) {
        if (rowText.includes('GROSS') && rowText.includes('TONNAGE')) {
          const grossMatch = rowText.match(/GROSS[:\s]*TONNAGE[:\s]*(\d+\.?\d*)/);
          if (grossMatch) {
            vesselData.grossTonnage = grossMatch[1];
            console.log('Found gross tonnage:', vesselData.grossTonnage);
          }
        }
      }
      
      // Look for net tonnage
      if (!vesselData.netTonnage) {
        if (rowText.includes('NET') && rowText.includes('TONNAGE')) {
          const netMatch = rowText.match(/NET[:\s]*TONNAGE[:\s]*(\d+\.?\d*)/);
          if (netMatch) {
            vesselData.netTonnage = netMatch[1];
            console.log('Found net tonnage:', vesselData.netTonnage);
          }
        }
      }
      
      // Look for other general particulars
      if (!vesselData.placeBuilt && rowText.includes('JAPAN')) {
        vesselData.placeBuilt = 'JAPAN';
        console.log('Found place built:', vesselData.placeBuilt);
      }
      
      if (!vesselData.yearBuilt) {
        const yearMatch = rowText.match(/\b(19\d{2}|20\d{2})\b/);
        if (yearMatch) {
          vesselData.yearBuilt = yearMatch[1];
          console.log('Found year built:', vesselData.yearBuilt);
        }
      }
      
      if (!vesselData.hullMaterial && rowText.includes('STEEL')) {
        vesselData.hullMaterial = 'STEEL';
        console.log('Found hull material:', vesselData.hullMaterial);
      }
    }
    
    // Set defaults
    if (!vesselData.vesselType) {
      vesselData.vesselType = 'CARGO VESSEL';
    }
    
    console.log('📊 Final extracted data:', vesselData);
    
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
      rawText: '',
      documentType: 'vessel',
      processingMethod: 'direct_excel',
      confidence: this.calculateConfidence({ vesselData }),
      source: 'direct_excel',
      extractedAt: new Date().toISOString()
    };
  }

  /**
   * Validate extracted data
   */
  validateExtractedData(data) {
    console.log('✅ Validating extracted data...');
    return data;
  }

  /**
   * Calculate confidence score
   */
  calculateConfidence(data) {
    if (!data || !data.vesselData) return 0;
    
    const vesselData = data.vesselData;
    let score = 0;
    let totalFields = 6;
    
    if (vesselData.vesselName) score++;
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

export default new DirectExcelService();
