/**
 * Template-Based Document Processing Service
 * Uses predefined templates to extract data from common maritime document formats
 */

class TemplateProcessingService {
  constructor() {
    this.templates = {
      // Vessel Particulars Sheet Template
      vesselParticulars: {
        name: 'Vessel Particulars Sheet',
        patterns: {
          vesselName: [
            'NAME OF VESSEL',
            'VESSEL NAME',
            'SHIP NAME',
            'VESSEL',
            'SHIP'
          ],
          imoNumber: [
            'IMO NUMBER',
            'IMO',
            'IMO NO',
            'INTERNATIONAL MARITIME ORGANIZATION NUMBER'
          ],
          callSign: [
            'CALL SIGN',
            'CALLSIGN',
            'CALL SIGN/IDENTIFICATION'
          ],
          vesselType: [
            'TYPE',
            'VESSEL TYPE',
            'TYPE OF VESSEL',
            'SHIP TYPE'
          ],
          flagState: [
            'FLAG STATE',
            'FLAG',
            'FLAG OF REGISTRY',
            'REGISTRY'
          ],
          portOfRegistry: [
            'PORT OF REGISTRY',
            'REGISTRY PORT',
            'PORT OF REGISTRATION'
          ],
          homeport: [
            'HOMEPORT',
            'HOME PORT',
            'PORT OF OPERATION'
          ],
          yearBuilt: [
            'YEAR BUILT',
            'BUILT',
            'YEAR OF BUILD',
            'CONSTRUCTION YEAR'
          ],
          placeBuilt: [
            'PLACE BUILT',
            'BUILT AT',
            'YARD',
            'SHIPYARD'
          ],
          builder: [
            'BUILDER',
            'SHIPBUILDER',
            'CONSTRUCTION YARD'
          ],
          hullMaterial: [
            'HULL MATERIAL',
            'MATERIAL',
            'CONSTRUCTION MATERIAL'
          ],
          length: [
            'LENGTH',
            'LENGTH OVERALL',
            'LOA',
            'LENGTH O.A.'
          ],
          breadth: [
            'BREADTH',
            'BEAM',
            'BREADTH MOULDED',
            'BREADTH M'
          ],
          depth: [
            'DEPTH',
            'DEPTH MOULDED',
            'DEPTH M'
          ],
          grossTonnage: [
            'GROSS TONNAGE',
            'GT',
            'GROSS TONS',
            'GROSS TON'
          ],
          netTonnage: [
            'NET TONNAGE',
            'NT',
            'NET TONS',
            'NET TON'
          ],
          deadweight: [
            'DEADWEIGHT',
            'DWT',
            'DEAD WEIGHT TONNAGE'
          ],
          numberOfEngine: [
            'NUMBER OF ENGINE',
            'ENGINE',
            'MAIN ENGINE',
            'ENGINES'
          ],
          kilowatt: [
            'KILOWATT',
            'KW',
            'POWER',
            'ENGINE POWER'
          ],
          authorizedCrew: [
            'AUTHORIZED CREW',
            'CREW',
            'CREW COMPLEMENT',
            'MANNING'
          ],
          passengerAccommodation: [
            'PASSENGER ACCOMMODATION',
            'PASSENGERS',
            'PASSENGER CAPACITY'
          ]
        }
      },

      // Crew List Template
      crewList: {
        name: 'Crew List',
        patterns: {
          name: [
            'NAME',
            'FULL NAME',
            'CREW NAME',
            'OFFICER NAME'
          ],
          position: [
            'POSITION',
            'RANK',
            'RATING',
            'DUTY',
            'JOB TITLE'
          ],
          nationality: [
            'NATIONALITY',
            'COUNTRY',
            'CITIZENSHIP'
          ],
          licenseNumber: [
            'LICENSE NUMBER',
            'LICENSE NO',
            'CERTIFICATE NUMBER',
            'CERT NO',
            'LICENSE'
          ],
          expiryDate: [
            'EXPIRY DATE',
            'EXPIRES',
            'VALID UNTIL',
            'EXPIRATION'
          ]
        }
      },

      // Certificate Template
      certificates: {
        name: 'Certificates',
        patterns: {
          safetyManagementCertificate: [
            'SAFETY MANAGEMENT CERTIFICATE',
            'SMC',
            'ISM CERTIFICATE'
          ],
          internationalLoadLineCertificate: [
            'INTERNATIONAL LOAD LINE CERTIFICATE',
            'LOAD LINE CERTIFICATE',
            'LOADLINE'
          ],
          cargoShipSafetyConstructionCertificate: [
            'CARGO SHIP SAFETY CONSTRUCTION CERTIFICATE',
            'SAFETY CONSTRUCTION CERTIFICATE'
          ],
          cargoShipSafetyEquipmentCertificate: [
            'CARGO SHIP SAFETY EQUIPMENT CERTIFICATE',
            'SAFETY EQUIPMENT CERTIFICATE'
          ],
          cargoShipSafetyRadioCertificate: [
            'CARGO SHIP SAFETY RADIO CERTIFICATE',
            'SAFETY RADIO CERTIFICATE'
          ],
          cargoShipSafetyCertificate: [
            'CARGO SHIP SAFETY CERTIFICATE',
            'SAFETY CERTIFICATE'
          ],
          internationalOilPollutionPreventionCertificate: [
            'INTERNATIONAL OIL POLLUTION PREVENTION CERTIFICATE',
            'IOPP CERTIFICATE',
            'OIL POLLUTION PREVENTION'
          ],
          internationalSewagePollutionPreventionCertificate: [
            'INTERNATIONAL SEWAGE POLLUTION PREVENTION CERTIFICATE',
            'SEWAGE POLLUTION PREVENTION'
          ],
          airPollutionPreventionCertificate: [
            'AIR POLLUTION PREVENTION CERTIFICATE',
            'AIR POLLUTION PREVENTION'
          ]
        }
      }
    };
  }

  /**
   * Process document using template matching
   */
  async processDocument(file, documentType = 'vessel') {
    try {
      console.log('📋 Template Processing started for:', file.name);
      
      // Extract text content
      const textContent = await this.extractTextContent(file);
      
      // Determine document template
      const template = this.detectTemplate(textContent, documentType);
      
      // Extract data using template
      const extractedData = await this.extractUsingTemplate(textContent, template);
      
      return {
        success: true,
        data: extractedData,
        template: template.name,
        processingMethod: 'template-based'
      };
      
    } catch (error) {
      console.error('Template Processing failed:', error);
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Extract text content from file
   */
  async extractTextContent(file) {
    if (file.type.includes('excel') || file.type.includes('spreadsheet')) {
      return await this.extractFromExcel(file);
    } else if (file.type.includes('pdf')) {
      return await this.extractFromPDF(file);
    } else if (file.type.includes('image')) {
      return await this.extractFromImage(file);
    } else {
      throw new Error(`Unsupported file type: ${file.type}`);
    }
  }

  /**
   * Extract from Excel files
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
          
          // Convert to structured format
          const structuredData = this.structureExcelData(jsonData);
          resolve(structuredData);
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Structure Excel data for template processing
   */
  structureExcelData(jsonData) {
    const structured = {
      rows: [],
      headers: [],
      dataRows: []
    };

    // Find header row
    let headerRowIndex = -1;
    for (let i = 0; i < jsonData.length; i++) {
      const row = jsonData[i];
      if (row && Array.isArray(row)) {
        const textCells = row.filter(cell => cell && typeof cell === 'string' && cell.trim() !== '');
        if (textCells.length >= 3) { // At least 3 text columns
          headerRowIndex = i;
          structured.headers = row;
          break;
        }
      }
    }

    // Extract data rows
    if (headerRowIndex >= 0) {
      for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
        const row = jsonData[i];
        if (row && Array.isArray(row) && row.some(cell => cell && cell.toString().trim() !== '')) {
          structured.dataRows.push(row);
        }
      }
    }

    structured.rows = jsonData;
    return structured;
  }

  /**
   * Detect appropriate template for document
   */
  detectTemplate(textContent, documentType) {
    if (documentType === 'vessel' || documentType === 'vesselParticulars') {
      return this.templates.vesselParticulars;
    } else if (documentType === 'crew') {
      return this.templates.crewList;
    } else if (documentType === 'certificates') {
      return this.templates.certificates;
    } else {
      // Auto-detect based on content
      if (this.containsCrewData(textContent)) {
        return this.templates.crewList;
      } else if (this.containsCertificateData(textContent)) {
        return this.templates.certificates;
      } else {
        return this.templates.vesselParticulars;
      }
    }
  }

  /**
   * Check if content contains crew data
   */
  containsCrewData(textContent) {
    const crewKeywords = ['CREW', 'OFFICER', 'MASTER', 'CHIEF ENGINEER', 'RANK', 'POSITION'];
    return crewKeywords.some(keyword => 
      textContent.toUpperCase().includes(keyword)
    );
  }

  /**
   * Check if content contains certificate data
   */
  containsCertificateData(textContent) {
    const certKeywords = ['CERTIFICATE', 'SAFETY', 'POLLUTION', 'LOAD LINE'];
    return certKeywords.some(keyword => 
      textContent.toUpperCase().includes(keyword)
    );
  }

  /**
   * Extract data using template patterns
   */
  async extractUsingTemplate(textContent, template) {
    const extractedData = {
      vesselData: {},
      crewData: [],
      certificateData: {},
      masterData: {},
      companyData: {}
    };

    if (template === this.templates.vesselParticulars) {
      extractedData.vesselData = await this.extractVesselData(textContent, template);
    } else if (template === this.templates.crewList) {
      extractedData.crewData = await this.extractCrewData(textContent, template);
    } else if (template === this.templates.certificates) {
      extractedData.certificateData = await this.extractCertificateData(textContent, template);
    }

    return extractedData;
  }

  /**
   * Extract vessel data using patterns
   */
  async extractVesselData(textContent, template) {
    const vesselData = {};
    const patterns = template.patterns;

    for (const [field, searchTerms] of Object.entries(patterns)) {
      const value = this.findValueByPatterns(textContent, searchTerms);
      if (value) {
        vesselData[field] = this.cleanValue(value);
      }
    }

    return vesselData;
  }

  /**
   * Extract crew data using patterns
   */
  async extractCrewData(textContent, template) {
    const crewData = [];
    
    // This would parse crew lists from the document
    // For now, return empty array
    return crewData;
  }

  /**
   * Extract certificate data using patterns
   */
  async extractCertificateData(textContent, template) {
    const certificateData = {};
    const patterns = template.patterns;

    for (const [field, searchTerms] of Object.entries(patterns)) {
      const value = this.findValueByPatterns(textContent, searchTerms);
      if (value) {
        certificateData[field] = this.cleanValue(value);
      }
    }

    return certificateData;
  }

  /**
   * Find value using multiple search patterns
   */
  findValueByPatterns(textContent, patterns) {
    for (const pattern of patterns) {
      const regex = new RegExp(`${pattern}[\\s:]*([^\\n\\r]+)`, 'i');
      const match = textContent.match(regex);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    return null;
  }

  /**
   * Clean extracted value
   */
  cleanValue(value) {
    if (!value) return null;
    
    // Remove extra whitespace
    let cleaned = value.toString().trim();
    
    // Remove common prefixes/suffixes
    cleaned = cleaned.replace(/^[:\-\s]+/, '');
    cleaned = cleaned.replace(/[:\-\s]+$/, '');
    
    // Convert numbers
    if (/^\d+$/.test(cleaned)) {
      return parseInt(cleaned);
    }
    
    if (/^\d+\.\d+$/.test(cleaned)) {
      return parseFloat(cleaned);
    }
    
    return cleaned;
  }

  /**
   * Extract from PDF (placeholder)
   */
  async extractFromPDF(file) {
    // This would use PDF.js or similar
    return `PDF content from ${file.name}`;
  }

  /**
   * Extract from Image (placeholder)
   */
  async extractFromImage(file) {
    // This would use OCR
    return `Image content from ${file.name}`;
  }
}

export const templateProcessingService = new TemplateProcessingService();
