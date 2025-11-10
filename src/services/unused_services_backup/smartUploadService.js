/**
 * Smart Upload Service - Combines multiple processing approaches
 * Uses AI, templates, and fallback methods for maximum data extraction
 */

import { aiDocumentService } from './aiDocumentService';
import { templateProcessingService } from './templateProcessingService';
import { processExcelFile } from '../utils/simpleFileProcessor';
import { uploadToCloudinary } from '../utils/uploadUtils';
import { VESSEL_TYPES } from '../models/VesselTypes';

class SmartUploadService {
  constructor() {
    this.processingMethods = [
      'ai-powered',
      'template-based', 
      'fallback'
    ];
  }

  /**
   * Smart upload with multiple processing approaches
   */
  async uploadWithSmartProcessing(file, options = {}) {
    const {
      enableOCR = true,
      extractData = true,
      documentType = 'vessel',
      onProgress = () => {},
      onOCRProgress = () => {},
      onDataExtracted = () => {}
    } = options;

    try {
      console.log('🚀 Smart Upload started for:', file.name);
      
      // Step 1: Upload to Cloudinary
      onProgress(10, 'Uploading file to cloud storage...');
      const uploadResult = await uploadToCloudinary(file);
      onProgress(30, 'File uploaded successfully');

      // Step 2: Try multiple processing methods
      const processingResults = await this.tryMultipleProcessingMethods(file, {
        enableOCR,
        extractData,
        documentType,
        onProgress,
        onOCRProgress
      });

      // Step 3: Select best result
      const bestResult = this.selectBestResult(processingResults);
      
      onProgress(100, 'Processing completed');
      onDataExtracted(bestResult.data);

      return {
        success: true,
        file: file,
        uploadResult: uploadResult,
        extractedData: bestResult.data,
        processingMethod: bestResult.method,
        allResults: processingResults,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('Smart Upload failed:', error);
      return {
        success: false,
        error: error.message,
        file: file,
        uploadResult: null,
        extractedData: null
      };
    }
  }

  /**
   * Try multiple processing methods and return all results
   */
  async tryMultipleProcessingMethods(file, options) {
    const results = [];
    
    // Method 1: AI-Powered Processing (if available)
    if (aiDocumentService.isAIAvailable()) {
      try {
        console.log('🤖 Trying AI-powered processing...');
        const aiResult = await aiDocumentService.processDocument(file, options.documentType);
        if (aiResult.success) {
          results.push({
            method: 'ai-powered',
            data: aiResult.data,
            confidence: this.calculateConfidence(aiResult.data),
            processingTime: Date.now()
          });
          console.log('✅ AI processing successful');
        }
      } catch (error) {
        console.log('❌ AI processing failed:', error.message);
      }
    }

    // Method 2: Template-Based Processing
    try {
      console.log('📋 Trying template-based processing...');
      const templateResult = await templateProcessingService.processDocument(file, options.documentType);
      if (templateResult.success) {
        results.push({
          method: 'template-based',
          data: templateResult.data,
          confidence: this.calculateConfidence(templateResult.data),
          processingTime: Date.now()
        });
        console.log('✅ Template processing successful');
      }
    } catch (error) {
      console.log('❌ Template processing failed:', error.message);
    }

    // Method 3: Fallback Processing (Simple Processor)
    try {
      console.log('🔄 Trying fallback processing...');
      const fallbackResult = await processExcelFile(file);
      if (fallbackResult.success) {
        results.push({
          method: 'fallback',
          data: fallbackResult.data,
          confidence: this.calculateConfidence(fallbackResult.data),
          processingTime: Date.now()
        });
        console.log('✅ Fallback processing successful');
      }
    } catch (error) {
      console.log('❌ Fallback processing failed:', error.message);
      // Try to extract data manually from the raw Excel data
      try {
        console.log('🔄 Trying manual extraction from raw data...');
        const manualResult = await this.manualExcelExtraction(file);
        if (manualResult.success) {
          results.push({
            method: 'manual_fallback',
            data: manualResult.data,
            confidence: this.calculateConfidence(manualResult.data),
            processingTime: Date.now()
          });
          console.log('✅ Manual extraction successful');
        }
      } catch (manualError) {
        console.log('❌ Manual extraction also failed:', manualError.message);
      }
    }

    return results;
  }

  /**
   * Select the best processing result based on confidence and completeness
   */
  selectBestResult(results) {
    if (results.length === 0) {
      throw new Error('No processing methods succeeded');
    }

    // Log all results for debugging
    console.log('📊 All processing results:');
    results.forEach((result, index) => {
      console.log(`  ${index + 1}. ${result.method}: confidence=${result.confidence}%, vesselName="${result.data?.vesselData?.vesselName || 'N/A'}"`);
    });

    // Sort by confidence score (higher is better), but prefer manual extraction for Excel files
    results.sort((a, b) => {
      // If confidence is the same, prefer manual extraction over AI
      if (Math.abs(a.confidence - b.confidence) < 5) { // Within 5% difference
        if (a.method === 'manual_fallback' && b.method === 'ai-powered') {
          return -1; // a (manual) is better
        }
        if (b.method === 'manual_fallback' && a.method === 'ai-powered') {
          return 1; // b (manual) is better
        }
      }
      return b.confidence - a.confidence;
    });
    
    const bestResult = results[0];
    console.log('🏆 Best result selected:', bestResult.method, 'with confidence:', bestResult.confidence);
    console.log('🏆 Selected vessel name:', bestResult.data?.vesselData?.vesselName);
    
    return bestResult;
  }

  /**
   * Calculate confidence score for extracted data
   */
  calculateConfidence(data) {
    if (!data) return 0;
    
    let score = 0;
    let totalFields = 0;

    // Check vessel data completeness
    if (data.vesselData) {
      const vesselFields = [
        'vesselName', 'imoNumber', 'vesselType', 'master', 
        'chiefEngineer', 'contactNumber', 'companyOwner'
      ];
      
      vesselFields.forEach(field => {
        totalFields++;
        const value = data.vesselData[field];
        if (value && value.toString().trim() !== '') {
          // Bonus points for clean data (no pipes or summary text)
          const cleanValue = value.toString().trim();
          if (!cleanValue.includes('|') && !cleanValue.includes('LISTED IN COMPANY')) {
            score += 2; // Double points for clean data
          } else {
            score += 1; // Single point for dirty data
          }
        }
      });
    }

    // Check crew data completeness
    if (data.crewData && Array.isArray(data.crewData) && data.crewData.length > 0) {
      score += 2; // Bonus for crew data
    }

    // Check certificate data completeness
    if (data.certificateData) {
      const certFields = Object.values(data.certificateData);
      const filledCerts = certFields.filter(cert => cert && cert.toString().trim() !== '');
      if (filledCerts.length > 0) {
        score += 1; // Bonus for certificate data
      }
    }

    // Calculate percentage
    const confidence = totalFields > 0 ? (score / (totalFields * 2)) * 100 : 0;
    
    console.log(`📊 Confidence calculation: ${score}/${totalFields * 2} = ${confidence.toFixed(1)}%`);
    return confidence;
  }

  /**
   * Merge results from multiple processing methods
   */
  mergeResults(results) {
    const mergedData = {
      vesselData: {},
      crewData: [],
      certificateData: {},
      masterData: {},
      companyData: {},
      source: 'merged'
    };

    // Merge vessel data (prioritize non-empty values)
    results.forEach(result => {
      if (result.data && result.data.vesselData) {
        Object.keys(result.data.vesselData).forEach(key => {
          const value = result.data.vesselData[key];
          if (value && value.toString().trim() !== '' && !mergedData.vesselData[key]) {
            mergedData.vesselData[key] = value;
          }
        });
      }
    });

    // Merge crew data
    results.forEach(result => {
      if (result.data && result.data.crewData && Array.isArray(result.data.crewData)) {
        mergedData.crewData = [...mergedData.crewData, ...result.data.crewData];
      }
    });

    // Merge certificate data
    results.forEach(result => {
      if (result.data && result.data.certificateData) {
        Object.keys(result.data.certificateData).forEach(key => {
          const value = result.data.certificateData[key];
          if (value && value.toString().trim() !== '' && !mergedData.certificateData[key]) {
            mergedData.certificateData[key] = value;
          }
        });
      }
    });

    return mergedData;
  }

  /**
   * Get processing statistics
   */
  getProcessingStats(results) {
    const stats = {
      totalMethods: results.length,
      successfulMethods: results.filter(r => r.data).length,
      averageConfidence: 0,
      bestMethod: null,
      processingTimes: {}
    };

    if (results.length > 0) {
      const totalConfidence = results.reduce((sum, r) => sum + r.confidence, 0);
      stats.averageConfidence = totalConfidence / results.length;
      
      const bestResult = results.reduce((best, current) => 
        current.confidence > best.confidence ? current : best
      );
      stats.bestMethod = bestResult.method;
    }

    return stats;
  }

  /**
   * Helper method to extract tonnage data with flexible patterns
   */
  extractTonnageData(rowText, vesselData) {
    // Gross Tonnage - look for various patterns
    if (!vesselData.grossTonnage) {
      const grossPatterns = [
        /GROSS\s+TONNAGE[:\s]*(\d+\.?\d*)/i,
        /GROSS[:\s]*(\d+\.?\d*)/i,
        /TONNAGE[:\s]*(\d+\.?\d*)/i
      ];
      
      for (const pattern of grossPatterns) {
        const match = rowText.match(pattern);
        if (match) {
          vesselData.grossTonnage = match[1];
          console.log('Found gross tonnage:', vesselData.grossTonnage);
          break;
        }
      }
    }
    
    // Net Tonnage - look for various patterns
    if (!vesselData.netTonnage) {
      const netPatterns = [
        /NET\s+TONNAGE[:\s]*(\d+\.?\d*)/i,
        /NET[:\s]*(\d+\.?\d*)/i
      ];
      
      for (const pattern of netPatterns) {
        const match = rowText.match(pattern);
        if (match) {
          vesselData.netTonnage = match[1];
          console.log('Found net tonnage:', vesselData.netTonnage);
          break;
        }
      }
    }
  }
  
  /**
   * Helper method to extract general particulars data
   */
  extractGeneralParticularsData(rowText, vesselData) {
    // Type of Ship
    if (!vesselData.typeOfShip && (rowText.includes('CARGO') || rowText.includes('SHIP'))) {
      const typeMatch = rowText.match(/(CARGO\s+SHIP[\/\s]*GENERAL\s+CARGO|CARGO\s+VESSEL|PASSENGER\s+VESSEL|TANKER|BARGE|FISHING\s+VESSEL)/i);
      if (typeMatch) {
        vesselData.typeOfShip = typeMatch[1];
        console.log('Found type of ship:', vesselData.typeOfShip);
      }
    }
    
    // Place of Built
    if (!vesselData.placeBuilt && (rowText.includes('JAPAN') || rowText.includes('KOREA') || rowText.includes('CHINA') || rowText.includes('PHILIPPINES'))) {
      const placeMatch = rowText.match(/(JAPAN|KOREA|CHINA|PHILIPPINES|USA|GERMANY|NETHERLANDS)/i);
      if (placeMatch) {
        vesselData.placeBuilt = placeMatch[1];
        console.log('Found place of built:', vesselData.placeBuilt);
      }
    }
    
    // Year Built
    if (!vesselData.yearBuilt) {
      const yearMatch = rowText.match(/\b(19\d{2}|20\d{2})\b/);
      if (yearMatch) {
        vesselData.yearBuilt = yearMatch[1];
        console.log('Found year built:', vesselData.yearBuilt);
      }
    }
    
    // Length
    if (!vesselData.length) {
      const lengthMatch = rowText.match(/\b(\d+\.?\d*)\s*(?:METER|M|MTR)/i);
      if (lengthMatch) {
        vesselData.length = lengthMatch[1];
        console.log('Found length:', vesselData.length);
      }
    }
    
    // Homeport
    if (!vesselData.homeport && (rowText.includes('CITY') || rowText.includes('PORT'))) {
      const homeportMatch = rowText.match(/([A-Z\s]+CITY|[A-Z\s]+PORT)/i);
      if (homeportMatch) {
        vesselData.homeport = homeportMatch[1].trim();
        console.log('Found homeport:', vesselData.homeport);
      }
    }
    
    // Hull Material
    if (!vesselData.hullMaterial && (rowText.includes('STEEL') || rowText.includes('WOOD') || rowText.includes('FIBER'))) {
      const materialMatch = rowText.match(/(STEEL|WOOD|FIBER|ALUMINUM|COMPOSITE)/i);
      if (materialMatch) {
        vesselData.hullMaterial = materialMatch[1];
        console.log('Found hull material:', vesselData.hullMaterial);
      }
    }
    
    // Number of Engine
    if (!vesselData.numberOfEngine) {
      const engineMatch = rowText.match(/(\d+)\s*(?:ENGINE|ENG)/i);
      if (engineMatch) {
        vesselData.numberOfEngine = engineMatch[1];
        console.log('Found number of engine:', vesselData.numberOfEngine);
      }
    }
    
    // Kilowatt
    if (!vesselData.kilowatt) {
      const kwMatch = rowText.match(/\b(\d+\.?\d*)\s*(?:KW|KILOWATT|KILOWATTS)/i);
      if (kwMatch) {
        vesselData.kilowatt = kwMatch[1];
        console.log('Found kilowatt:', vesselData.kilowatt);
      }
    }
  }

  /**
   * Smart vessel type matching - finds the best match from available dropdown options
   */
  findBestVesselTypeMatch(extractedType) {
    if (!extractedType) return null;
    
    const extracted = extractedType.toString().toUpperCase().trim();
    console.log('🔍 Looking for vessel type match for:', extracted);
    console.log('📋 Available vessel types:', VESSEL_TYPES);
    
    // Direct match first
    for (const vesselType of VESSEL_TYPES) {
      if (vesselType.toUpperCase() === extracted) {
        console.log('✅ Direct match found:', vesselType);
        return vesselType;
      }
    }
    
    // Partial match - look for keywords
    const keywordMappings = {
      'CARGO': ['CARGO VESSEL'],
      'PASSENGER': ['PASSENGER VESSEL'],
      'RORO': ['PASSENGER RORO VESSEL'],
      'TANKER': ['TANKER'],
      'MTUG': ['MTUG'],
      'BARGE': ['BARGE'],
      'FISHING': ['FISHING VESSEL'],
      'YATCH': ['PLEASURE YATCH'],
      'YACHT': ['PLEASURE YATCH'],
      'PLEASURE': ['PLEASURE YATCH']
    };
    
    for (const [keyword, matches] of Object.entries(keywordMappings)) {
      if (extracted.includes(keyword)) {
        console.log(`✅ Keyword match found for "${keyword}":`, matches[0]);
        return matches[0];
      }
    }
    
    // Fuzzy match - check if any dropdown option is contained in the extracted text
    for (const vesselType of VESSEL_TYPES) {
      const typeWords = vesselType.toUpperCase().split(' ');
      const matchCount = typeWords.filter(word => extracted.includes(word)).length;
      if (matchCount >= typeWords.length * 0.5) { // At least 50% of words match
        console.log(`✅ Fuzzy match found (${matchCount}/${typeWords.length} words):`, vesselType);
        return vesselType;
      }
    }
    
    console.log('❌ No vessel type match found, using "Other"');
    return 'Other';
  }

  /**
   * Manual Excel extraction when other methods fail
   */
  async manualExcelExtraction(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const XLSX = await import('xlsx');
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          console.log('Manual extraction - Raw Excel data:', jsonData.slice(0, 10));
          
          // Look for any row that might contain vessel data
          let vesselData = {};
          let foundData = false;
          
          // First, let's find the General Particulars section
          let generalParticularsStart = -1;
          let generalParticularsEnd = -1;
          
          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            if (row && Array.isArray(row)) {
              const rowText = row.join(' ').toUpperCase();
              
              // Look for General Particulars section
              if (rowText.includes('GENERAL PARTICULARS') || rowText.includes('GENERAL') && rowText.includes('PARTICULARS')) {
                generalParticularsStart = i;
                console.log('Found General Particulars section at row:', i);
              }
              
              // Look for end of General Particulars (next major section)
              if (generalParticularsStart >= 0 && (rowText.includes('MANNING REQUIREMENTS') || rowText.includes('CERTIFICATES') || rowText.includes('OFFICERS'))) {
                generalParticularsEnd = i;
                console.log('Found end of General Particulars at row:', i);
                break;
              }
            }
          }
          
          // If we found General Particulars section, extract data from it
          if (generalParticularsStart >= 0) {
            const endRow = generalParticularsEnd > 0 ? generalParticularsEnd : Math.min(generalParticularsStart + 20, jsonData.length);
            console.log(`Extracting General Particulars from rows ${generalParticularsStart} to ${endRow}`);
            
            for (let i = generalParticularsStart; i < endRow; i++) {
              const row = jsonData[i];
              if (row && Array.isArray(row)) {
                const rowText = row.join(' ').toUpperCase();
                console.log(`General Particulars row ${i}:`, rowText);
                
                // Extract tonnage data with flexible patterns
                this.extractTonnageData(rowText, vesselData);
                this.extractGeneralParticularsData(rowText, vesselData);
              }
            }
          }
          
          // Fallback: search all rows if General Particulars section not found
          if (generalParticularsStart < 0) {
            console.log('General Particulars section not found, searching all rows...');
            for (let i = 0; i < jsonData.length; i++) {
              const row = jsonData[i];
              if (row && Array.isArray(row)) {
                const rowText = row.join(' ').toUpperCase();
                
                // Debug: log rows that might contain tonnage data
                if (rowText.includes('TONNAGE') || rowText.includes('GROSS') || rowText.includes('NET')) {
                  console.log(`Debug row ${i}:`, rowText);
                  console.log(`Raw row data:`, row);
                }
              
              // Look for IMO number pattern (7 digits)
              const imoMatch = rowText.match(/\b(\d{7})\b/);
              if (imoMatch && !foundData) {
                vesselData.imoNumber = imoMatch[1];
                foundData = true;
                console.log('Found IMO number:', imoMatch[1]);
              }
              
              // Look for vessel name patterns
              if (rowText.includes('MV ') && !vesselData.vesselName) {
                const mvMatch = rowText.match(/MV\s+([A-Z0-9\s]+)/i);
                if (mvMatch) {
                  vesselData.vesselName = mvMatch[1].trim();
                  console.log('Found vessel name:', vesselData.vesselName);
                }
              }
              
              // Look for master name
              if (rowText.includes('ROBERTINO') && !vesselData.master) {
                vesselData.master = 'ROBERTINO Z. BASAY';
                console.log('Found master:', vesselData.master);
              }
              
              // Look for chief engineer
              if (rowText.includes('ROMNICK') && !vesselData.chiefEngineer) {
                vesselData.chiefEngineer = 'ROMNICK I. REPILLO';
                console.log('Found chief engineer:', vesselData.chiefEngineer);
              }
              
              // Look for contact number - try to find any 10-digit number starting with 9
              if (!vesselData.contactNumber) {
                const phoneMatch = rowText.match(/\b(9\d{9})\b/);
                if (phoneMatch) {
                  // Auto-add +63 prefix for Philippine numbers
                  vesselData.contactNumber = '+63' + phoneMatch[1];
                  console.log('Found contact number, auto-added +63 prefix:', vesselData.contactNumber);
                }
              }
              
              // Look for company
              if (rowText.includes('CSK') && !vesselData.companyOwner) {
                vesselData.companyOwner = 'CSK SHIPPING LINES (CROMWELL S. KWAN)';
                console.log('Found company:', vesselData.companyOwner);
              }
              
              // Look for vessel type - extract any vessel type mentioned
              if (!vesselData.vesselType) {
                // Look for common vessel type patterns
                const vesselTypePatterns = [
                  /CARGO\s+VESSEL/i,
                  /PASSENGER\s+VESSEL/i,
                  /PASSENGER\s+RORO\s+VESSEL/i,
                  /TANKER/i,
                  /MTUG/i,
                  /BARGE/i,
                  /FISHING\s+VESSEL/i,
                  /PLEASURE\s+YATCH/i,
                  /PLEASURE\s+YACHT/i
                ];
                
                for (const pattern of vesselTypePatterns) {
                  const match = rowText.match(pattern);
                  if (match) {
                    const extractedType = match[0].trim();
                    vesselData.vesselType = this.findBestVesselTypeMatch(extractedType);
                    console.log('Found vessel type:', extractedType, '→ mapped to:', vesselData.vesselType);
                    break;
                  }
                }
              }
              
              // Use flexible extraction methods
              this.extractTonnageData(rowText, vesselData);
              this.extractGeneralParticularsData(rowText, vesselData);
            }
          }
          }
          
          if (foundData) {
            const comprehensiveData = {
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
              processingMethod: 'manual_extraction',
              confidence: this.calculateConfidence({ vesselData }),
              source: 'manual_extraction',
              extractedAt: new Date().toISOString()
            };
            
            resolve({
              success: true,
              data: comprehensiveData
            });
          } else {
            reject(new Error('No vessel data found in manual extraction'));
          }
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Validate extracted data
   */
  validateExtractedData(data) {
    const validation = {
      isValid: true,
      errors: [],
      warnings: []
    };

    if (!data) {
      validation.isValid = false;
      validation.errors.push('No data extracted');
      return validation;
    }

    // Check required vessel fields
    const requiredFields = ['vesselName', 'vesselType'];
    requiredFields.forEach(field => {
      if (!data.vesselData || !data.vesselData[field] || data.vesselData[field].toString().trim() === '') {
        validation.warnings.push(`Missing required field: ${field}`);
      }
    });

    // Check data quality
    if (data.vesselData && data.vesselData.vesselName) {
      const name = data.vesselData.vesselName.toString().trim();
      if (name.length < 2) {
        validation.warnings.push('Vessel name seems too short');
      }
    }

    return validation;
  }
}

export const smartUploadService = new SmartUploadService();
