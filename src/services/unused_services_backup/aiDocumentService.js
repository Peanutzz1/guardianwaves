/**
 * AI-Powered Document Understanding Service
 * Uses multiple AI services to intelligently extract and structure maritime data
 */

import dataExtractionService from './dataExtractionService';
import { VESSEL_TYPES } from '../models/VesselTypes';

class AIDocumentService {
  constructor() {
    this.apiKey = process.env.REACT_APP_OPENAI_API_KEY || 'your-openai-api-key';
    this.baseURL = 'https://api.openai.com/v1';
  }

  /**
   * Process any document type with AI-powered understanding
   */
  async processDocument(file, documentType = 'vessel') {
    try {
      console.log('🤖 AI Document Processing started for:', file.name);
      
      // Step 1: Extract text content based on file type
      const textContent = await this.extractTextContent(file);
      
      // Step 2: Use AI to understand and structure the data
      const structuredData = await this.understandDocument(textContent, documentType, file.name);
      
      // Step 3: Map to our vessel form structure
      const mappedData = await this.mapToVesselForm(structuredData, documentType);
      
      return {
        success: true,
        data: mappedData,
        rawText: textContent,
        processingMethod: 'ai-powered'
      };
      
    } catch (error) {
      console.error('AI Document Processing failed:', error);
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Extract text content from various file types
   */
  async extractTextContent(file) {
    const fileType = file.type;
    
    if (fileType.includes('pdf')) {
      return await this.extractFromPDF(file);
    } else if (fileType.includes('image')) {
      return await this.extractFromImage(file);
    } else if (fileType.includes('excel') || fileType.includes('spreadsheet')) {
      return await this.extractFromExcel(file);
    } else if (fileType.includes('word')) {
      return await this.extractFromWord(file);
    } else {
      throw new Error(`Unsupported file type: ${fileType}`);
    }
  }

  /**
   * Extract text from PDF using PDF.js
   */
  async extractFromPDF(file) {
    // This would use PDF.js or similar library
    // For now, return a placeholder
    return `PDF content from ${file.name}`;
  }

  /**
   * Extract text from images using OCR
   */
  async extractFromImage(file) {
    // This would use Tesseract.js or Google Vision API
    // For now, return a placeholder
    return `Image content from ${file.name}`;
  }

  /**
   * Extract text from Excel files
   */
  async extractFromExcel(file) {
    return new Promise(async (resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const XLSX = await import('xlsx');
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          // Find the header row first
          let headerRowIndex = -1;
          for (let i = 0; i < Math.min(jsonData.length, 15); i++) {
            const row = jsonData[i];
            if (row && Array.isArray(row)) {
              const hasSTN = row.some(cell => cell && cell.toString().toUpperCase().includes('STN'));
              const hasType = row.some(cell => cell && cell.toString().toUpperCase().includes('TYPE'));
              const hasNameOfVessel = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF VESSEL'));
              const hasNameOfMaster = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF MASTER'));
              
              if (hasSTN && hasType && hasNameOfVessel && hasNameOfMaster) {
                headerRowIndex = i;
                break;
              }
            }
          }
          
          // Convert to readable text format - only include header and data rows
          let textContent = '';
          if (headerRowIndex >= 0) {
            // Add header row
            const headerRow = jsonData[headerRowIndex];
            textContent += `Headers: ${headerRow.join(' | ')}\n\n`;
            
            // Add data rows (skip summary rows)
            for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
              const row = jsonData[i];
              if (row && Array.isArray(row) && row.some(cell => cell && cell.toString().trim() !== '')) {
                const rowText = row.join(' ').toUpperCase();
                const isSummaryText = rowText.includes('LISTED IN COMPANY') || 
                                     rowText.includes('TOTAL NUMBER') || 
                                     rowText.includes('REGISTERED AS OF') ||
                                     rowText.includes('VESSELS LISTED') ||
                                     rowText.includes('COMPANY CPC');
                
                if (!isSummaryText) {
                  textContent += `Data Row ${i - headerRowIndex}: ${row.join(' | ')}\n`;
                }
              }
            }
          } else {
            // Fallback: include all rows but mark them
            jsonData.forEach((row, index) => {
              if (row && row.length > 0) {
                textContent += `Row ${index + 1}: ${row.join(' | ')}\n`;
              }
            });
          }
          
          resolve(textContent);
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Extract text from Word documents
   */
  async extractFromWord(file) {
    // This would use mammoth.js or similar
    // For now, return a placeholder
    return `Word document content from ${file.name}`;
  }

  /**
   * Use AI to understand and structure document content
   */
  async understandDocument(textContent, documentType, fileName) {
    const prompt = this.buildUnderstandingPrompt(textContent, documentType, fileName);
    
    try {
      const response = await fetch(`${this.baseURL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4',
          messages: [
            {
              role: 'system',
              content: 'You are an expert maritime data extraction specialist. Extract structured data from vessel documents with high accuracy.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.1,
          max_tokens: 2000
        })
      });

      if (!response.ok) {
        throw new Error(`AI API error: ${response.status}`);
      }

      const data = await response.json();
      const aiResponse = data.choices[0].message.content;
      
      // Parse AI response as JSON
      return JSON.parse(aiResponse);
      
    } catch (error) {
      console.error('AI understanding failed:', error);
      // Fallback to rule-based extraction
      return await this.fallbackExtraction(textContent, documentType);
    }
  }

  /**
   * Build AI prompt for document understanding
   */
  buildUnderstandingPrompt(textContent, documentType, fileName) {
    return `
Analyze this maritime document and extract all relevant vessel information. Return ONLY a valid JSON object with the following structure:

{
  "vesselData": {
    "vesselName": "string",
    "imoNumber": "string", 
    "callSign": "string",
    "vesselType": "string",
    "flagState": "string",
    "portOfRegistry": "string",
    "homeport": "string",
    "yearBuilt": "number",
    "placeBuilt": "string",
    "builder": "string",
    "hullMaterial": "string",
    "length": "number",
    "breadth": "number", 
    "depth": "number",
    "grossTonnage": "number",
    "netTonnage": "number",
    "deadweight": "number",
    "numberOfEngine": "number",
    "kilowatt": "number",
    "authorizedCrew": "number",
    "passengerAccommodation": "number"
  },
  "crewData": [
    {
      "name": "string",
      "position": "string",
      "nationality": "string",
      "licenseNumber": "string",
      "expiryDate": "string"
    }
  ],
  "certificateData": {
    "safetyManagementCertificate": "string",
    "internationalLoadLineCertificate": "string",
    "cargoShipSafetyConstructionCertificate": "string",
    "cargoShipSafetyEquipmentCertificate": "string",
    "cargoShipSafetyRadioCertificate": "string",
    "cargoShipSafetyCertificate": "string",
    "internationalOilPollutionPreventionCertificate": "string",
    "internationalSewagePollutionPreventionCertificate": "string",
    "airPollutionPreventionCertificate": "string",
    "internationalCertificateOfFitnessForCarriageOfDangerousChemicalsInBulk": "string",
    "internationalCertificateOfFitnessForCarriageOfLiquefiedGasesInBulk": "string",
    "dangerousGoodsEndorsement": "string",
    "certificateOfComplianceForVesselCarryingDangerousChemicals": "string",
    "certificateOfComplianceForVesselCarryingLiquefiedGases": "string",
    "certificateOfFitnessForCarriageOfDangerousChemicalsInBulk": "string",
    "certificateOfFitnessForCarriageOfLiquefiedGasesInBulk": "string"
  },
  "masterData": {
    "name": "string",
    "nationality": "string",
    "licenseNumber": "string",
    "expiryDate": "string",
    "contactNumber": "string"
  },
  "companyData": {
    "companyOwner": "string",
    "companyAddress": "string",
    "companyContact": "string"
  }
}

Document content:
${textContent}

Instructions:
1. Extract ALL available information from the document
2. If a field is not found, use null or empty string
3. Convert numbers to appropriate types
4. Standardize vessel types (e.g., "LCT" → "Landing Craft Transport")
5. Extract crew members from any crew list or manifest
6. Extract certificate information and expiry dates
7. Be thorough and accurate in extraction
`;
  }

  /**
   * Smart vessel type matching - finds the best match from available dropdown options
   */
  findBestVesselTypeMatch(extractedType) {
    if (!extractedType) return null;
    
    const extracted = extractedType.toString().toUpperCase().trim();
    console.log('🔍 AI looking for vessel type match for:', extracted);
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
   * Map AI-extracted data to vessel form structure
   */
  async mapToVesselForm(aiData, documentType) {
    try {
      const mappedData = {
        vesselData: aiData.vesselData || {},
        crewData: aiData.crewData || [],
        certificateData: aiData.certificateData || {},
        masterData: aiData.masterData || {},
        companyData: aiData.companyData || {},
        extractedAt: new Date().toISOString(),
        source: 'ai-powered'
      };

      // Merge master data into vessel data for compatibility
      if (mappedData.masterData.name) {
        mappedData.vesselData.master = mappedData.masterData.name;
        mappedData.vesselData.contactNumber = mappedData.masterData.contactNumber;
      }

      // Merge company data into vessel data
      if (mappedData.companyData.companyOwner) {
        mappedData.vesselData.companyOwner = mappedData.companyData.companyOwner;
      }

      // Map vessel type to form's expected values using smart matching
      if (mappedData.vesselData.vesselType) {
        // Import the smart matching function (we'll need to pass it as a parameter)
        const smartMatch = this.findBestVesselTypeMatch(mappedData.vesselData.vesselType);
        if (smartMatch) {
          mappedData.vesselData.vesselType = smartMatch;
          console.log('🤖 AI mapped vessel type:', mappedData.vesselData.vesselType);
        }
      }

      console.log('🤖 AI Mapped Data:', mappedData);
      return mappedData;

    } catch (error) {
      console.error('AI mapping failed:', error);
      throw error;
    }
  }

  /**
   * Fallback extraction when AI fails
   */
  async fallbackExtraction(textContent, documentType) {
    console.log('🔄 Using fallback extraction...');
    
    // Use existing data extraction service as fallback
    const fallbackData = await dataExtractionService.extractDocumentData(textContent, documentType);
    
    return {
      vesselData: fallbackData.vesselData || {},
      crewData: fallbackData.crewData || [],
      certificateData: fallbackData.certificateData || {},
      masterData: {},
      companyData: {},
      extractedAt: new Date().toISOString(),
      source: 'fallback'
    };
  }

  /**
   * Check if AI service is available
   */
  isAIAvailable() {
    return !!this.apiKey && this.apiKey !== 'your-openai-api-key';
  }
}

export const aiDocumentService = new AIDocumentService();
