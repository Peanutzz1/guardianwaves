/**
 * Header Mapping Service
 * Maps messy Excel headers to clean form keys
 */
class HeaderMappingService {
  constructor() {
    // Define comprehensive header mappings based on the Excel scheme provided
    this.headerMaps = {
      // Vessel Information mappings
      vesselInformation: {
        'Vessel Name': 'vesselName',
        'VESSEL NAME': 'vesselName',
        'vesselName': 'vesselName',
        'Ship Name': 'vesselName',
        'SHIP NAME': 'vesselName',
        'Vessel': 'vesselName',
        'VESSEL': 'vesselName',
        'MV GUARDIAN WAVES': 'vesselName', // Handle data values as headers
        
        'IMO Number': 'imoNumber',
        'IMO NUMBER': 'imoNumber',
        'imoNumber': 'imoNumber',
        'IMO': 'imoNumber',
        'IMO No': 'imoNumber',
        'IMO No.': 'imoNumber',
        'IMO #': 'imoNumber',
        
        'Company/Owner': 'companyOwner',
        'COMPANY/OWNER': 'companyOwner',
        'companyOwner': 'companyOwner',
        'Company Owner': 'companyOwner',
        'COMPANY OWNER': 'companyOwner',
        'Owner': 'companyOwner',
        'OWNER': 'companyOwner',
        'Company': 'companyOwner',
        'COMPANY': 'companyOwner',
        
        'Contact No.': 'contactNumber',
        'CONTACT NO.': 'contactNumber',
        'contactNumber': 'contactNumber',
        'Contact Number': 'contactNumber',
        'CONTACT NUMBER': 'contactNumber',
        'Phone': 'contactNumber',
        'PHONE': 'contactNumber',
        'Telephone': 'contactNumber',
        'TELEPHONE': 'contactNumber',
        'Mobile': 'contactNumber',
        'MOBILE': 'contactNumber',
        
        'Type of Vessel': 'vesselType',
        'TYPE OF VESSEL': 'vesselType',
        'vesselType': 'vesselType',
        'Vessel Type': 'vesselType',
        'VESSEL TYPE': 'vesselType',
        'Type': 'vesselType',
        'TYPE': 'vesselType',
        'Ship Type': 'vesselType',
        'SHIP TYPE': 'vesselType',
        
        'Master': 'master',
        'MASTER': 'master',
        'master': 'master',
        'Captain': 'master',
        'CAPTAIN': 'master',
        'Skipper': 'master',
        'SKIPPER': 'master',
        
        'Chief Engineer': 'chiefEngineer',
        'CHIEF ENGINEER': 'chiefEngineer',
        'chiefEngineer': 'chiefEngineer',
        'Chief Eng': 'chiefEngineer',
        'CHIEF ENG': 'chiefEngineer',
        'C/E': 'chiefEngineer',
        'C.E.': 'chiefEngineer'
      },

      // General Particulars mappings
      generalParticulars: {
        'Type of Ship': 'typeOfShip',
        'TYPE OF SHIP': 'typeOfShip',
        'typeOfShip': 'typeOfShip',
        'Ship Type': 'typeOfShip',
        'SHIP TYPE': 'typeOfShip',
        
        'Gross Tonnage': 'grossTonnage',
        'GROSS TONNAGE': 'grossTonnage',
        'grossTonnage': 'grossTonnage',
        'GT': 'grossTonnage',
        'Gross Ton': 'grossTonnage',
        'GROSS TON': 'grossTonnage',
        
        'Net Tonnage': 'netTonnage',
        'NET TONNAGE': 'netTonnage',
        'netTonnage': 'netTonnage',
        'NT': 'netTonnage',
        'Net Ton': 'netTonnage',
        'NET TON': 'netTonnage',
        
        'Place Built': 'placeBuilt',
        'PLACE BUILT': 'placeBuilt',
        'placeBuilt': 'placeBuilt',
        'Built At': 'placeBuilt',
        'BUILT AT': 'placeBuilt',
        'Construction Place': 'placeBuilt',
        'CONSTRUCTION PLACE': 'placeBuilt',
        
        'Year Built': 'yearBuilt',
        'YEAR BUILT': 'yearBuilt',
        'yearBuilt': 'yearBuilt',
        'Built Year': 'yearBuilt',
        'BUILT YEAR': 'yearBuilt',
        'Construction Year': 'yearBuilt',
        'CONSTRUCTION YEAR': 'yearBuilt',
        
        'Builder': 'builder',
        'BUILDER': 'builder',
        'builder': 'builder',
        'Shipyard': 'builder',
        'SHIPYARD': 'builder',
        'Constructor': 'builder',
        'CONSTRUCTOR': 'builder',
        
        'Length': 'length',
        'LENGTH': 'length',
        'length': 'length',
        'LOA': 'length',
        'Length Overall': 'length',
        'LENGTH OVERALL': 'length',
        
        'Homeport': 'homeport',
        'HOMEPORT': 'homeport',
        'homeport': 'homeport',
        'Port of Registry': 'homeport',
        'PORT OF REGISTRY': 'homeport',
        'Registry Port': 'homeport',
        'REGISTRY PORT': 'homeport',
        
        'Hull Material': 'hullMaterial',
        'HULL MATERIAL': 'hullMaterial',
        'hullMaterial': 'hullMaterial',
        'Material': 'hullMaterial',
        'MATERIAL': 'hullMaterial',
        'Construction Material': 'hullMaterial',
        'CONSTRUCTION MATERIAL': 'hullMaterial',
        
        'Number of Engine': 'numberOfEngine',
        'NUMBER OF ENGINE': 'numberOfEngine',
        'numberOfEngine': 'numberOfEngine',
        'Engine Count': 'numberOfEngine',
        'ENGINE COUNT': 'numberOfEngine',
        'No. of Engines': 'numberOfEngine',
        'NO. OF ENGINES': 'numberOfEngine',
        
        'Kilowatt': 'kilowatt',
        'KILOWATT': 'kilowatt',
        'kilowatt': 'kilowatt',
        'KW': 'kilowatt',
        'Power': 'kilowatt',
        'POWER': 'kilowatt',
        'Engine Power': 'kilowatt',
        'ENGINE POWER': 'kilowatt'
      },

      // Manning Requirements mappings
      manningRequirements: {
        'Position': 'position',
        'POSITION': 'position',
        'position': 'position',
        'Job Title': 'position',
        'JOB TITLE': 'position',
        'Role': 'position',
        'ROLE': 'position',
        'Rank': 'position',
        'RANK': 'position',
        
        'License': 'license',
        'LICENSE': 'license',
        'license': 'license',
        'Qualification': 'license',
        'QUALIFICATION': 'license',
        'Certification': 'license',
        'CERTIFICATION': 'license',
        'Certificate': 'license',
        'CERTIFICATE': 'license',
        
        'Number': 'number',
        'NUMBER': 'number',
        'number': 'number',
        'Count': 'number',
        'COUNT': 'number',
        'Quantity': 'number',
        'QUANTITY': 'number',
        'Required': 'number',
        'REQUIRED': 'number'
      },

      // Certificates mappings
      certificates: {
        'Certificate Type': 'certificateType',
        'CERTIFICATE TYPE': 'certificateType',
        'certificateType': 'certificateType',
        'Type': 'certificateType',
        'TYPE': 'certificateType',
        'Certificate': 'certificateType',
        'CERTIFICATE': 'certificateType',
        
        'Date Issued': 'dateIssued',
        'DATE ISSUED': 'dateIssued',
        'dateIssued': 'dateIssued',
        'Issue Date': 'dateIssued',
        'ISSUE DATE': 'dateIssued',
        'Issued': 'dateIssued',
        'ISSUED': 'dateIssued',
        'Date of Issue': 'dateIssued',
        'DATE OF ISSUE': 'dateIssued',
        
        'Date Expiration': 'dateExpiration',
        'DATE EXPIRATION': 'dateExpiration',
        'dateExpiration': 'dateExpiration',
        'Expiry Date': 'dateExpiration',
        'EXPIRY DATE': 'dateExpiration',
        'Expiration Date': 'dateExpiration',
        'EXPIRATION DATE': 'dateExpiration',
        'Expires': 'dateExpiration',
        'EXPIRES': 'dateExpiration',
        'Valid Until': 'dateExpiration',
        'VALID UNTIL': 'dateExpiration',
        
        'Remarks': 'remarks',
        'REMARKS': 'remarks',
        'remarks': 'remarks',
        'Note': 'remarks',
        'NOTE': 'remarks',
        'Comments': 'remarks',
        'COMMENTS': 'remarks',
        'Description': 'remarks',
        'DESCRIPTION': 'remarks',
        
        'Status': 'status',
        'STATUS': 'status',
        'status': 'status',
        'Valid': 'status',
        'VALID': 'status',
        'Validity': 'status',
        'VALIDITY': 'status'
      },

      // Officers & Crew mappings
      officersCrew: {
        'Name': 'name',
        'NAME': 'name',
        'name': 'name',
        'Full Name': 'name',
        'FULL NAME': 'name',
        'Seafarer Name': 'name',
        'SEAFARER NAME': 'name',
        
        'Position': 'position',
        'POSITION': 'position',
        'position': 'position',
        'Job Title': 'position',
        'JOB TITLE': 'position',
        'Rank': 'position',
        'RANK': 'position',
        'Role': 'position',
        'ROLE': 'position',
        
        'Date of Expiration': 'seafarerID_expiration',
        'DATE OF EXPIRATION': 'seafarerID_expiration',
        'seafarerID_expiration': 'seafarerID_expiration',
        'Expiry Date': 'seafarerID_expiration',
        'EXPIRY DATE': 'seafarerID_expiration',
        'Expiration Date': 'seafarerID_expiration',
        'EXPIRATION DATE': 'seafarerID_expiration',
        'ID Expiry': 'seafarerID_expiration',
        'ID EXPIRY': 'seafarerID_expiration',
        
        'Competency Certificates': 'competencyCertificates',
        'COMPETENCY CERTIFICATES': 'competencyCertificates',
        'competencyCertificates': 'competencyCertificates',
        'Certificates': 'competencyCertificates',
        'CERTIFICATES': 'competencyCertificates',
        'Competencies': 'competencyCertificates',
        'COMPETENCIES': 'competencyCertificates',
        
        'License Type': 'licenseType',
        'LICENSE TYPE': 'licenseType',
        'licenseType': 'licenseType',
        'License': 'licenseType',
        'LICENSE': 'licenseType',
        'Qualification': 'licenseType',
        'QUALIFICATION': 'licenseType',
        
        'License Expiration': 'licenseExpiration',
        'LICENSE EXPIRATION': 'licenseExpiration',
        'licenseExpiration': 'licenseExpiration',
        'License Expiry': 'licenseExpiration',
        'LICENSE EXPIRY': 'licenseExpiration',
        'License Valid Until': 'licenseExpiration',
        'LICENSE VALID UNTIL': 'licenseExpiration'
      }
    };
  }

  /**
   * Map headers for a specific data type
   * @param {Array} headers - Array of headers to map
   * @param {string} dataType - Type of data (vesselInformation, generalParticulars, etc.)
   * @returns {Object} Mapped headers object
   */
  mapHeaders(headers, dataType) {
    const mappedData = {};
    const mappingRules = this.headerMaps[dataType] || {};

    headers.forEach(header => {
      if (!header || header.trim() === '') return;

      const cleanHeader = header.trim();
      const mappedKey = this.findMappedKey(cleanHeader, mappingRules);
      
      if (mappedKey) {
        mappedData[mappedKey] = cleanHeader; // Store original header for reference
      }
    });

    return mappedData;
  }

  /**
   * Find the mapped key for a header
   * @param {string} header - Header to find mapping for
   * @param {Object} mappingRules - Mapping rules to search
   * @returns {string|null} Mapped key or null if not found
   */
  findMappedKey(header, mappingRules) {
    // Direct match
    if (mappingRules[header]) {
      return mappingRules[header];
    }

    // Case-insensitive match
    const headerLower = header.toLowerCase();
    for (const [key, value] of Object.entries(mappingRules)) {
      if (key.toLowerCase() === headerLower) {
        return value;
      }
    }

    // Partial match (contains)
    for (const [key, value] of Object.entries(mappingRules)) {
      if (key.toLowerCase().includes(headerLower) || headerLower.includes(key.toLowerCase())) {
        return value;
      }
    }

    return null;
  }

  /**
   * Map all data from parsed Excel sheets
   * @param {Object} parsedData - Parsed Excel data
   * @returns {Object} Mapped data ready for form
   */
  mapAllData(parsedData) {
    const mappedData = {
      vesselInformation: {},
      generalParticulars: {},
      manningRequirements: {
        deck: [],
        engine: []
      },
      certificates: [],
      officersCrew: [],
      competencyCertificates: []
    };

    // Map vessel information
    if (parsedData.sheets) {
      Object.values(parsedData.sheets).forEach(sheet => {
        switch (sheet.type) {
          case 'vessel_information':
            mappedData.vesselInformation = this.mapSheetData(sheet, 'vesselInformation');
            break;
          case 'general_particulars':
            mappedData.generalParticulars = this.mapSheetData(sheet, 'generalParticulars');
            break;
          case 'manning_requirements':
            const manningData = this.mapManningRequirements(sheet);
            if (manningData.deck.length > 0) mappedData.manningRequirements.deck = manningData.deck;
            if (manningData.engine.length > 0) mappedData.manningRequirements.engine = manningData.engine;
            break;
          case 'certificates':
            mappedData.certificates = this.mapArrayData(sheet, 'certificates');
            break;
          case 'officers_crew':
            mappedData.officersCrew = this.mapArrayData(sheet, 'officersCrew');
            break;
          case 'combined_database':
            // For combined database, the data is already extracted and structured by the parser
            // We just need to pass it through with minimal mapping
            console.log('🗺️ Mapping combined database data...');
            console.log('📊 Sheet data:', sheet);
            console.log('🔍 Sheet vesselInformation:', sheet.vesselInformation);
            console.log('🔍 Sheet generalParticulars:', sheet.generalParticulars);
            
            if (sheet.vesselInformation) {
              console.log('📝 Mapping vessel information...');
              // For combined database, the data is already in the correct format
              // Just apply header mapping to clean up the keys
              mappedData.vesselInformation = this.mapCombinedData(sheet.vesselInformation, 'vesselInformation');
              console.log('✅ Mapped vessel information:', mappedData.vesselInformation);
            } else {
              console.log('❌ No vessel information in sheet');
            }
            
            if (sheet.generalParticulars) {
              console.log('📝 Mapping general particulars...');
              // For combined database, the data is already in the correct format
              // Just apply header mapping to clean up the keys
              mappedData.generalParticulars = this.mapCombinedData(sheet.generalParticulars, 'generalParticulars');
              console.log('✅ Mapped general particulars:', mappedData.generalParticulars);
            } else {
              console.log('❌ No general particulars in sheet');
            }
            
            if (sheet.manningRequirements) {
              mappedData.manningRequirements = sheet.manningRequirements;
            }
            if (sheet.certificates) {
              mappedData.certificates = sheet.certificates;
            }
            if (sheet.officersCrew) {
              mappedData.officersCrew = sheet.officersCrew;
            }
            if (sheet.competencyCertificates) {
              mappedData.competencyCertificates = sheet.competencyCertificates;
            }
            break;
        }
      });
    }

    return mappedData;
  }

  /**
   * Map single row sheet data
   * @param {Object} sheet - Sheet data
   * @param {string} dataType - Type of data
   * @returns {Object} Mapped data
   */
  mapSheetData(sheet, dataType) {
    const mappedData = {};
    const mappingRules = this.headerMaps[dataType] || {};

    if (sheet.rawJson && sheet.rawJson.length > 0) {
      const firstRow = sheet.rawJson[0];
      
      Object.entries(firstRow).forEach(([header, value]) => {
        const mappedKey = this.findMappedKey(header, mappingRules);
        if (mappedKey && value !== undefined && value !== null && value !== '') {
          mappedData[mappedKey] = this.cleanValue(value);
        }
      });
    }

    return mappedData;
  }

  /**
   * Map combined database data (already extracted and structured)
   * @param {Object} data - Extracted data object
   * @param {string} dataType - Type of data
   * @returns {Object} Mapped data
   */
  mapCombinedData(data, dataType) {
    const mappedData = {};
    const mappingRules = this.headerMaps[dataType] || {};

    console.log('🔍 Mapping combined data:', data);
    console.log('🔍 Mapping rules for', dataType, ':', mappingRules);

    Object.entries(data).forEach(([key, value]) => {
      console.log('🔍 Processing key:', key, 'value:', value);
      
      // Find the mapped key for this field
      const mappedKey = this.findMappedKey(key, mappingRules);
      console.log('🔍 Mapped key for', key, ':', mappedKey);
      
      if (mappedKey && value !== undefined && value !== null && value !== '') {
        mappedData[mappedKey] = this.cleanValue(value);
        console.log('✅ Mapped', key, '->', mappedKey, '=', value);
      } else {
        console.log('❌ No mapping found for', key);
      }
    });

    console.log('✅ Final mapped data:', mappedData);
    return mappedData;
  }

  /**
   * Map array data (for certificates, officers & crew)
   * @param {Object} sheet - Sheet data
   * @param {string} dataType - Type of data
   * @returns {Array} Mapped data array
   */
  mapArrayData(sheet, dataType) {
    const mappedData = [];
    const mappingRules = this.headerMaps[dataType] || {};

    if (sheet.rawJson && sheet.rawJson.length > 0) {
      sheet.rawJson.forEach(row => {
        const mappedRow = {};
        
        Object.entries(row).forEach(([header, value]) => {
          const mappedKey = this.findMappedKey(header, mappingRules);
          if (mappedKey && value !== undefined && value !== null && value !== '') {
            mappedRow[mappedKey] = this.cleanValue(value);
          }
        });

        // Only add row if it has at least one mapped field
        if (Object.keys(mappedRow).length > 0) {
          mappedData.push(mappedRow);
        }
      });
    }

    return mappedData;
  }

  /**
   * Map manning requirements data
   * @param {Object} sheet - Sheet data
   * @returns {Object} Mapped manning requirements
   */
  mapManningRequirements(sheet) {
    const mappedData = { deck: [], engine: [] };
    const mappingRules = this.headerMaps.manningRequirements || {};

    if (sheet.rawJson && sheet.rawJson.length > 0) {
      sheet.rawJson.forEach(row => {
        const mappedRow = {};
        
        Object.entries(row).forEach(([header, value]) => {
          const mappedKey = this.findMappedKey(header, mappingRules);
          if (mappedKey && value !== undefined && value !== null && value !== '') {
            mappedRow[mappedKey] = this.cleanValue(value);
          }
        });

        if (Object.keys(mappedRow).length > 0) {
          // Determine if it's deck or engine based on position
          const position = (mappedRow.position || '').toLowerCase();
          if (position.includes('master') || position.includes('officer') || position.includes('rating')) {
            mappedData.deck.push(mappedRow);
          } else if (position.includes('engine') || position.includes('engineer')) {
            mappedData.engine.push(mappedRow);
          } else {
            // Default to deck if unclear
            mappedData.deck.push(mappedRow);
          }
        }
      });
    }

    return mappedData;
  }

  /**
   * Clean and normalize values
   * @param {any} value - Value to clean
   * @returns {any} Cleaned value
   */
  cleanValue(value) {
    if (value === null || value === undefined) return '';
    
    // Convert to string and trim
    let cleaned = value.toString().trim();
    
    // Handle common Excel formatting issues
    if (cleaned === 'N/A' || cleaned === 'n/a' || cleaned === 'N/A' || cleaned === 'NULL') {
      return '';
    }
    
    // Handle date formatting
    if (this.isDateString(cleaned)) {
      return this.normalizeDate(cleaned);
    }
    
    // Handle numeric values
    if (this.isNumericString(cleaned)) {
      return this.normalizeNumber(cleaned);
    }
    
    return cleaned;
  }

  /**
   * Check if string is a date
   * @param {string} str - String to check
   * @returns {boolean} Whether string is a date
   */
  isDateString(str) {
    const datePatterns = [
      /^\d{1,2}\/\d{1,2}\/\d{4}$/, // MM/DD/YYYY or DD/MM/YYYY
      /^\d{4}-\d{1,2}-\d{1,2}$/, // YYYY-MM-DD
      /^\d{1,2}-\d{1,2}-\d{4}$/, // MM-DD-YYYY or DD-MM-YYYY
      /^\d{1,2}\.\d{1,2}\.\d{4}$/ // MM.DD.YYYY or DD.MM.YYYY
    ];
    
    return datePatterns.some(pattern => pattern.test(str));
  }

  /**
   * Normalize date string
   * @param {string} dateStr - Date string to normalize
   * @returns {string} Normalized date string
   */
  normalizeDate(dateStr) {
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr;
      
      return date.toISOString().split('T')[0]; // Return YYYY-MM-DD format
    } catch (error) {
      return dateStr;
    }
  }

  /**
   * Check if string is numeric
   * @param {string} str - String to check
   * @returns {boolean} Whether string is numeric
   */
  isNumericString(str) {
    return !isNaN(str) && !isNaN(parseFloat(str)) && isFinite(str);
  }

  /**
   * Normalize number string
   * @param {string} numStr - Number string to normalize
   * @returns {string|number} Normalized number
   */
  normalizeNumber(numStr) {
    const num = parseFloat(numStr);
    return Number.isInteger(num) ? num : parseFloat(num.toFixed(2));
  }

  /**
   * Get mapping statistics
   * @param {Object} mappedData - Mapped data
   * @returns {Object} Mapping statistics
   */
  getMappingStats(mappedData) {
    const stats = {
      totalMappedFields: 0,
      vesselInformationFields: Object.keys(mappedData.vesselInformation || {}).length,
      generalParticularsFields: Object.keys(mappedData.generalParticulars || {}).length,
      manningRequirementsCount: (mappedData.manningRequirements?.deck?.length || 0) + (mappedData.manningRequirements?.engine?.length || 0),
      certificatesCount: mappedData.certificates?.length || 0,
      officersCrewCount: mappedData.officersCrew?.length || 0
    };

    stats.totalMappedFields = stats.vesselInformationFields + stats.generalParticularsFields + 
                             stats.manningRequirementsCount + stats.certificatesCount + stats.officersCrewCount;

    return stats;
  }
}

// Export singleton instance
export default new HeaderMappingService();
    