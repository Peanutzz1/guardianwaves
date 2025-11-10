import * as XLSX from 'xlsx';

/**
 * Excel Parser Service
 * Handles parsing of Excel files and extracting structured data
 */
class ExcelParserService {
  constructor() {
    this.supportedFormats = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv' // .csv
    ];
  }

  /**
   * Parse Excel file and extract data from all sheets
   * @param {File} file - The Excel file to parse
   * @returns {Promise<Object>} Parsed data structure
   */
  async parseExcelFile(file) {
    try {
      console.log('📊 Starting Excel parsing for file:', file.name);
      
      // Read the file as array buffer
      const arrayBuffer = await this.readFileAsArrayBuffer(file);
      
      // Parse the workbook
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      
      console.log('📋 Workbook sheets:', workbook.SheetNames);
      
      // Extract data from all sheets
      const parsedData = {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        parsedAt: new Date().toISOString(),
        sheets: {}
      };

      // Process each sheet
      for (const sheetName of workbook.SheetNames) {
        console.log(`📄 Processing sheet: ${sheetName}`);
        const sheetData = this.parseSheet(workbook.Sheets[sheetName], sheetName);
        parsedData.sheets[sheetName] = sheetData;
      }

      // Identify the main data sheet and extract structured data
      const structuredData = this.extractStructuredData(parsedData.sheets);
      parsedData.structuredData = structuredData;

      console.log('✅ Excel parsing completed successfully');
      return parsedData;

    } catch (error) {
      console.error('❌ Excel parsing failed:', error);
      throw new Error(`Failed to parse Excel file: ${error.message}`);
    }
  }

  /**
   * Read file as ArrayBuffer
   * @param {File} file - File to read
   * @returns {Promise<ArrayBuffer>} File content as ArrayBuffer
   */
  async readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(new Error('Failed to read file'));
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Parse individual sheet
   * @param {Object} worksheet - XLSX worksheet object
   * @param {string} sheetName - Name of the sheet
   * @returns {Object} Parsed sheet data
   */
  parseSheet(worksheet, sheetName) {
    try {
      // Convert sheet to JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        header: 1, // Use array format to preserve empty cells
        defval: '', // Default value for empty cells
        raw: false // Convert all values to strings
      });

      if (jsonData.length === 0) {
        return {
          name: sheetName,
          type: 'empty',
          headers: [],
          data: [],
          rowCount: 0
        };
      }

      // Extract headers (first row)
      const headers = jsonData[0] || [];
      const dataRows = jsonData.slice(1).filter(row => 
        row.some(cell => cell && cell.toString().trim() !== '')
      );

      // Determine sheet type based on headers and content
      const sheetType = this.determineSheetType(sheetName, headers, dataRows);

      return {
        name: sheetName,
        type: sheetType,
        headers: headers.map(h => h ? h.toString().trim() : ''),
        data: dataRows,
        rowCount: dataRows.length,
        rawJson: XLSX.utils.sheet_to_json(worksheet, { raw: false })
      };

    } catch (error) {
      console.error(`❌ Failed to parse sheet ${sheetName}:`, error);
      return {
        name: sheetName,
        type: 'error',
        headers: [],
        data: [],
        rowCount: 0,
        error: error.message
      };
    }
  }

  /**
   * Determine the type of sheet based on headers and content
   * @param {string} sheetName - Name of the sheet
   * @param {Array} headers - Headers from the sheet
   * @param {Array} dataRows - Data rows from the sheet
   * @returns {string} Sheet type
   */
  determineSheetType(sheetName, headers, dataRows) {
    const sheetNameLower = sheetName.toLowerCase();
    const headersLower = headers.map(h => h.toLowerCase());

    // Check for combined database structure (like the user's file)
    // Look for "D A T A B A S E" pattern or vessel-related content in data
    if (headersLower.some(h => h.includes('database')) || 
        headersLower.some(h => h.includes('d a t a b a s e')) ||
        (dataRows && dataRows.some(row => 
          row && row.some(cell => 
            cell && (cell.toString().toUpperCase().includes('VESSEL INFORMATION') ||
                    cell.toString().toUpperCase().includes('GENERAL PARTICULARS') ||
                    cell.toString().toUpperCase().includes('MANNING REQUIREMENTS') ||
                    cell.toString().toUpperCase().includes('CERTIFICATES') ||
                    cell.toString().toUpperCase().includes('OFFICERS & CREW'))
          )
        ))) {
      return 'combined_database';
    }

    // Check for vessel information patterns
    if (sheetNameLower.includes('vessel') || 
        headersLower.some(h => h.includes('vessel') || h.includes('imo') || h.includes('master'))) {
      return 'vessel_information';
    }

    // Check for general particulars patterns
    if (sheetNameLower.includes('particular') || 
        headersLower.some(h => h.includes('tonnage') || h.includes('built') || h.includes('length'))) {
      return 'general_particulars';
    }

    // Check for manning requirements patterns
    if (sheetNameLower.includes('manning') || 
        headersLower.some(h => h.includes('position') && h.includes('license'))) {
      return 'manning_requirements';
    }

    // Check for certificates patterns
    if (sheetNameLower.includes('certificate') || 
        headersLower.some(h => h.includes('certificate') || h.includes('expiry') || h.includes('issued'))) {
      return 'certificates';
    }

    // Check for officers & crew patterns
    if (sheetNameLower.includes('officer') || sheetNameLower.includes('crew') || 
        headersLower.some(h => h.includes('name') && h.includes('position'))) {
      return 'officers_crew';
    }

    return 'unknown';
  }

  /**
   * Extract structured data from all sheets
   * @param {Object} sheets - All parsed sheets
   * @returns {Object} Structured data ready for form mapping
   */
  extractStructuredData(sheets) {
    const structuredData = {
      vesselInformation: {},
      generalParticulars: {},
      manningRequirements: {
        deck: [],
        engine: []
      },
      certificates: [],
      officersCrew: []
    };

    // Process each sheet based on its type
    Object.values(sheets).forEach(sheet => {
      switch (sheet.type) {
        case 'combined_database':
          // Handle combined database structure like the user's file
          const combinedData = this.extractCombinedDatabase(sheet);
          structuredData.vesselInformation = combinedData.vesselInformation;
          structuredData.generalParticulars = combinedData.generalParticulars;
          structuredData.manningRequirements = combinedData.manningRequirements;
          structuredData.certificates = combinedData.certificates;
          structuredData.officersCrew = combinedData.officersCrew;
          
          // Also store the extracted data in the sheet object for mapping
          sheet.vesselInformation = combinedData.vesselInformation;
          sheet.generalParticulars = combinedData.generalParticulars;
          sheet.manningRequirements = combinedData.manningRequirements;
          sheet.certificates = combinedData.certificates;
          sheet.officersCrew = combinedData.officersCrew;
          sheet.competencyCertificates = combinedData.competencyCertificates;
          
          console.log('📊 Stored extracted data in sheet for mapping:', {
            vesselInformation: sheet.vesselInformation,
            generalParticulars: sheet.generalParticulars,
            manningRequirements: sheet.manningRequirements,
            certificates: sheet.certificates,
            officersCrew: sheet.officersCrew,
            competencyCertificates: sheet.competencyCertificates
          });
          break;
        case 'vessel_information':
          structuredData.vesselInformation = this.extractVesselInformation(sheet);
          break;
        case 'general_particulars':
          structuredData.generalParticulars = this.extractGeneralParticulars(sheet);
          break;
        case 'manning_requirements':
          const manningData = this.extractManningRequirements(sheet);
          if (manningData.deck) structuredData.manningRequirements.deck = manningData.deck;
          if (manningData.engine) structuredData.manningRequirements.engine = manningData.engine;
          break;
        case 'certificates':
          structuredData.certificates = this.extractCertificates(sheet);
          break;
        case 'officers_crew':
          structuredData.officersCrew = this.extractOfficersCrew(sheet);
          break;
        default:
          console.log(`⚠️ Unknown sheet type: ${sheet.type} for sheet: ${sheet.name}`);
      }
    });

    return structuredData;
  }

  /**
   * Extract data from combined database structure (like user's Excel file)
   * @param {Object} sheet - Parsed sheet data
   * @returns {Object} Combined structured data
   */
  extractCombinedDatabase(sheet) {
    console.log('🔍 Extracting from combined database structure');
    console.log('Sheet data length:', sheet.data ? sheet.data.length : 0);
    console.log('First few rows:', sheet.data ? sheet.data.slice(0, 5) : 'No data');
    
    const result = {
      vesselInformation: {},
      generalParticulars: {},
      manningRequirements: { deck: [], engine: [] },
      certificates: [],
      officersCrew: [],
      competencyCertificates: []
    };

    if (!sheet.data || sheet.data.length === 0) {
      console.log('❌ No sheet data available');
      return result;
    }

    // Find section boundaries by looking for section headers
    const vesselInfoStart = this.findSectionStart(sheet.data, 'VESSEL INFORMATION');
    const generalParticularsStart = this.findSectionStart(sheet.data, 'GENERAL PARTICULARS');
    const manningStart = this.findSectionStart(sheet.data, 'MANNING REQUIREMENTS');
    const certificatesStart = this.findSectionStart(sheet.data, 'SHIP DOCUMENTS') || this.findSectionStart(sheet.data, 'CERTIFICATES');
    const officersCrewStart = this.findSectionStart(sheet.data, 'OFFICERS & CREW');

    console.log('📍 Section boundaries found:');
    console.log('Vessel Info:', vesselInfoStart);
    console.log('General Particulars:', generalParticularsStart);
    console.log('Manning:', manningStart);
    console.log('Certificates:', certificatesStart);
    console.log('Officers & Crew:', officersCrewStart);

    // Extract Vessel Information
    if (vesselInfoStart !== -1) {
      result.vesselInformation = this.extractVesselInfoFromCombined(sheet.data, vesselInfoStart);
    }

    // Extract General Particulars
    if (generalParticularsStart !== -1) {
      result.generalParticulars = this.extractGeneralParticularsFromCombined(sheet.data, generalParticularsStart);
    }

    // Extract Manning Requirements
    if (manningStart !== -1) {
      result.manningRequirements = this.extractManningFromCombined(sheet.data, manningStart);
    }

    // Extract Certificates
    if (certificatesStart !== -1) {
      result.certificates = this.extractCertificatesFromCombined(sheet.data, certificatesStart);
    }

    // Extract Officers & Crew
    if (officersCrewStart !== -1) {
      const officersCrewData = this.extractOfficersCrewFromCombined(sheet.data, officersCrewStart);
      result.officersCrew = officersCrewData.officersCrew || [];
      result.competencyCertificates = officersCrewData.competencyCertificates || [];
    }

    return result;
  }

  /**
   * Find the start row of a section
   * @param {Array} data - Sheet data
   * @param {string} sectionName - Name of the section to find
   * @returns {number} Row index or -1 if not found
   */
  findSectionStart(data, sectionName) {
    console.log(`🔍 Looking for section: ${sectionName}`);
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (row && row.some(cell => cell && cell.toString().toUpperCase().includes(sectionName))) {
        console.log(`✅ Found ${sectionName} at row ${i}:`, row);
        return i;
      }
    }
    console.log(`❌ Section ${sectionName} not found`);
    return -1;
  }

  /**
   * Extract vessel information from combined database
   * @param {Array} data - Sheet data
   * @param {number} startRow - Starting row of vessel information section
   * @returns {Object} Vessel information
   */
  extractVesselInfoFromCombined(data, startRow) {
    console.log('🚢 Extracting vessel information from row:', startRow);
    const vesselInfo = {};
    
    // First check if there's a TYPE OF VESSEL in the row before the VESSEL INFORMATION section
    if (startRow > 0) {
      const prevRow = data[startRow - 1];
      if (prevRow && prevRow[0] && prevRow[0].toString().toUpperCase().includes('TYPE OF VESSEL') && prevRow[1]) {
        vesselInfo.vesselType = prevRow[1].toString();
        console.log(`Found TYPE OF VESSEL in previous row: ${vesselInfo.vesselType}`);
      }
    }
    
    // In your data structure, the vessel info is in individual rows, not columns
    // Look for specific patterns in the data
    for (let i = startRow; i < data.length && i < startRow + 20; i++) {
      const row = data[i];
      if (!row) continue;
      
      const firstCell = row[0] ? row[0].toString().toUpperCase() : '';
      const secondCell = row[1] ? row[1].toString() : '';
      
      console.log(`Row ${i}:`, firstCell, '->', secondCell);
      
      if (firstCell.includes('TYPE OF VESSEL') && secondCell) {
        vesselInfo.vesselType = secondCell;
      } else if (firstCell.includes('VESSEL NAME') && secondCell) {
        vesselInfo.vesselName = secondCell;
      } else if (firstCell.includes('IMO NUMBER') && secondCell) {
        vesselInfo.imoNumber = secondCell;
      } else if (firstCell.includes('COMPANY/OWNER') && secondCell) {
        vesselInfo.companyOwner = secondCell;
      } else if (firstCell.includes('CONTACT NUMBER') && secondCell) {
        vesselInfo.contactNumber = secondCell;
      } else if (firstCell.includes('MASTER') && secondCell) {
        vesselInfo.master = secondCell;
      } else if (firstCell.includes('CHIEF ENGINEER') && secondCell) {
        vesselInfo.chiefEngineer = secondCell;
      }
    }

    console.log('✅ Extracted vessel info:', vesselInfo);
    return vesselInfo;
  }

  /**
   * Extract general particulars from combined database
   * @param {Array} data - Sheet data
   * @param {number} startRow - Starting row of general particulars section
   * @returns {Object} General particulars
   */
  extractGeneralParticularsFromCombined(data, startRow) {
    console.log('📋 Extracting general particulars from row:', startRow);
    const particulars = {};
    
    // Look for specific patterns in the data rows
    // The data is structured as: [Header Row] -> [Data Row]
    for (let i = startRow; i < data.length && i < startRow + 30; i++) {
      const row = data[i];
      if (!row) continue;
      
      const firstCell = row[0] ? row[0].toString().toUpperCase() : '';
      const secondCell = row[1] ? row[1].toString() : '';
      const thirdCell = row[2] ? row[2].toString() : '';
      
      console.log(`Row ${i}: ${firstCell} -> ${secondCell} | ${thirdCell}`);
      
      // Check if this is a header row (contains "TYPE OF SHIP", "GROSS TONNAGE", etc.)
      if (firstCell.includes('TYPE OF SHIP') && secondCell.includes('GROSS TONNAGE')) {
        // This is the header row, get data from next row
        const nextRow = data[i + 1];
        if (nextRow) {
          const nextFirstCell = nextRow[0] ? nextRow[0].toString() : '';
          const nextSecondCell = nextRow[1] ? nextRow[1].toString() : '';
          const nextThirdCell = nextRow[2] ? nextRow[2].toString() : '';
          
          console.log(`Data row ${i + 1}: ${nextFirstCell} -> ${nextSecondCell} | ${nextThirdCell}`);
          
          // Map the data based on the header structure
          if (nextFirstCell) particulars.typeOfShip = nextFirstCell;
          if (nextSecondCell) particulars.grossTonnage = nextSecondCell;
          if (nextThirdCell) particulars.netTonnage = nextThirdCell;
        }
        i++; // Skip the data row since we processed it
      } else if (firstCell.includes('PLACE OF BUILT') && secondCell.includes('YEAR BUILT')) {
        // This is the header row for place/year/builder, get data from next row
        const nextRow = data[i + 1];
        if (nextRow) {
          const nextFirstCell = nextRow[0] ? nextRow[0].toString() : '';
          const nextSecondCell = nextRow[1] ? nextRow[1].toString() : '';
          const nextThirdCell = nextRow[2] ? nextRow[2].toString() : '';
          
          console.log(`Data row ${i + 1}: ${nextFirstCell} -> ${nextSecondCell} | ${nextThirdCell}`);
          
          if (nextFirstCell) particulars.placeBuilt = nextFirstCell;
          if (nextSecondCell) particulars.yearBuilt = nextSecondCell;
          if (nextThirdCell) particulars.builder = nextThirdCell;
        }
        i++; // Skip the data row since we processed it
      } else if (firstCell.includes('LENGTH') && secondCell.includes('HOMEPORT')) {
        // This is the header row for length/homeport/material, get data from next row
        const nextRow = data[i + 1];
        if (nextRow) {
          const nextFirstCell = nextRow[0] ? nextRow[0].toString() : '';
          const nextSecondCell = nextRow[1] ? nextRow[1].toString() : '';
          const nextThirdCell = nextRow[2] ? nextRow[2].toString() : '';
          
          console.log(`Data row ${i + 1}: ${nextFirstCell} -> ${nextSecondCell} | ${nextThirdCell}`);
          
          if (nextFirstCell) particulars.length = nextFirstCell;
          if (nextSecondCell) particulars.homeport = nextSecondCell;
          if (nextThirdCell) particulars.hullMaterial = nextThirdCell;
        }
        i++; // Skip the data row since we processed it
      } else if (firstCell.includes('NUMBER OF ENGINE') && secondCell.includes('KILOWATT')) {
        // This is the header row for engine/kw, get data from next row
        const nextRow = data[i + 1];
        if (nextRow) {
          const nextFirstCell = nextRow[0] ? nextRow[0].toString() : '';
          const nextSecondCell = nextRow[1] ? nextRow[1].toString() : '';
          
          console.log(`Data row ${i + 1}: ${nextFirstCell} -> ${nextSecondCell}`);
          
          if (nextFirstCell) particulars.numberOfEngine = nextFirstCell;
          if (nextSecondCell) particulars.kilowatt = nextSecondCell;
        }
        i++; // Skip the data row since we processed it
      }
    }

    console.log('✅ Extracted general particulars:', particulars);
    return particulars;
  }

  /**
   * Extract manning requirements from combined database
   * @param {Array} data - Sheet data
   * @param {number} startRow - Starting row of manning requirements section
   * @returns {Object} Manning requirements
   */
  extractManningFromCombined(data, startRow) {
    console.log('👥 Extracting manning requirements from row:', startRow);
    const manning = { deck: [], engine: [], pssc: {} };
    
    // Look for manning data in the structure
    let inDeckSection = false;
    let inEngineSection = false;
    let inPSSCSection = false;
    
    for (let i = startRow; i < data.length && i < startRow + 50; i++) {
      const row = data[i];
      if (!row) continue;
      
      const firstCell = row[0] ? row[0].toString().toUpperCase() : '';
      const secondCell = row[1] ? row[1].toString() : '';
      const thirdCell = row[2] ? row[2].toString() : '';
      
      console.log(`Row ${i}: ${firstCell} | ${secondCell} | ${thirdCell}`);
      
      // Debug section flags for PSSC rows
      if (i >= 33 && i <= 40) {
        console.log(`🔍 Row ${i} section flags: deck=${inDeckSection}, engine=${inEngineSection}, pssc=${inPSSCSection}`);
      }
      
      if (firstCell.includes('DECK DEPARTMENT')) {
        inDeckSection = true;
        inEngineSection = false;
        inPSSCSection = false;
        continue;
      } else if (firstCell.includes('ENGINE DEPARTMENT')) {
        inDeckSection = false;
        inEngineSection = true;
        inPSSCSection = false;
        console.log(`🔍 Found ENGINE DEPARTMENT at row ${i}, resetting PSSC section`);
        continue;
      } else if (firstCell.includes('TOTAL NUMBER OF PERSONS ALLOWED ONBOARD')) {
        inDeckSection = false;
        inEngineSection = false;
        inPSSCSection = true;
        console.log(`🔍 Found PSSC section at row ${i}`);
        console.log(`🔍 PSSC section state: inPSSCSection = ${inPSSCSection}`);
        continue;
      } else if (firstCell.includes('POSITION') && secondCell.includes('LICENSE') && thirdCell.includes('NUMBER')) {
        // Skip header row
        continue;
      } else if (firstCell.includes('TOTAL') && !inPSSCSection) {
        // Skip total rows (but not PSSC total)
        continue;
      } else if (inPSSCSection && firstCell) {
        // Handle PSSC data (don't require thirdCell) - MUST come before manning processing
        console.log(`🔍 Processing PSSC row ${i} (inPSSCSection=${inPSSCSection}): "${firstCell}" | "${secondCell}" | "${thirdCell || 'N/A'}"`);
        console.log(`🔍 PSSC row ${i} condition check: inPSSCSection=${inPSSCSection}, firstCell="${firstCell}"`);
        if (firstCell.includes('PASSENGER WITH ACCOMMODATION')) {
          // This is the header row, skip it
          console.log(`⏭️ Skipping PSSC header row`);
          continue;
        } else if (firstCell === 'N.A' || firstCell === 'NA' || firstCell.includes('N.A') || firstCell.includes('NA')) {
          // This is the data row for PSSC
          manning.pssc.passengerAccommodation = firstCell;
          manning.pssc.authorizedCrew = parseInt(secondCell) || 0;
          manning.pssc.others = parseInt(thirdCell) || 0;
          console.log(`✅ Added PSSC data: Passenger=${firstCell}, Crew=${secondCell}, Others=${thirdCell || 'N/A'}`);
        } else if (firstCell.includes('TOTAL') && secondCell && !isNaN(parseInt(secondCell))) {
          manning.pssc.total = parseInt(secondCell);
          console.log(`✅ Added PSSC total: ${secondCell}`);
          // Reset PSSC section after processing total
          inPSSCSection = false;
          console.log(`🔍 PSSC section completed, resetting flag`);
        }
      } else if (firstCell && secondCell && thirdCell && !firstCell.includes('MANNING REQUIREMENTS')) {
        // This is a manning requirement row
        console.log(`🔍 Processing manning row ${i}: "${firstCell}" | "${secondCell}" | "${thirdCell}" (inPSSCSection=${inPSSCSection})`);
        const position = firstCell;
        const license = secondCell;
        const number = thirdCell;
        
        if (number && !isNaN(parseInt(number))) {
          const requirement = {
            position: position,
            license: license,
            number: parseInt(number)
          };
          
          if (inDeckSection) {
            manning.deck.push(requirement);
            console.log(`✅ Added deck requirement: ${position} - ${license} - ${number}`);
          } else if (inEngineSection) {
            manning.engine.push(requirement);
            console.log(`✅ Added engine requirement: ${position} - ${license} - ${number}`);
          }
        }
      }
    }

    console.log('✅ Extracted manning requirements:', manning);
    console.log('🔍 PSSC data in manning:', manning.pssc);
    console.log('🔍 PSSC keys:', Object.keys(manning.pssc));
    return manning;
  }

  /**
   * Extract certificates from combined database
   * @param {Array} data - Sheet data
   * @param {number} startRow - Starting row of certificates section
   * @returns {Array} Certificates array
   */
  extractCertificatesFromCombined(data, startRow) {
    console.log('📜 Extracting certificates from row:', startRow);
    const certificates = [];
    
    // Look for certificate data in the structure
    let inCertificateSection = false;
    let inNoExpirySection = false;
    let inWithExpirySection = false;
    let inIssuedDateSection = false;
    
    for (let i = startRow; i < data.length && i < startRow + 100; i++) {
      const row = data[i];
      if (!row) continue;
      
      const firstCell = row[0] ? row[0].toString().toUpperCase().trim() : '';
      const secondCell = row[1] ? row[1].toString() : '';
      const thirdCell = row[2] ? row[2].toString() : '';
      
      console.log(`🔍 Row ${i}: ${firstCell} | ${secondCell} | ${thirdCell}`);
      
      if (firstCell.includes('SHIP DOCUMENTS')) {
        inCertificateSection = true;
        console.log('✅ Found SHIP DOCUMENTS section');
        continue;
      } else if (firstCell.includes('NO EXPIRY')) {
        inNoExpirySection = true;
        inWithExpirySection = false;
        console.log('✅ Found NO EXPIRY section');
        continue;
      } else if (firstCell.includes('WITH EXPIRY')) {
        inWithExpirySection = true;
        inNoExpirySection = false;
        console.log('✅ Found WITH EXPIRY section');
        continue;
      } else if (firstCell.includes('EXPIRED WITHIN SIX') || firstCell.includes('ENDORSEMENT EVERY FIVE')) {
        // This is a special section for certificates with issued dates
        inIssuedDateSection = true;
        inNoExpirySection = false;
        inWithExpirySection = false;
        console.log('✅ Found EXPIRED WITHIN SIX section - looking for issued dates');
        continue;
      } else if (firstCell.includes('OFFICERS & CREW') || firstCell.includes('SEAFARER')) {
        // End of certificates section
        console.log('✅ End of certificates section');
        break;
      } else if (inCertificateSection && firstCell && secondCell && 
                 !firstCell.includes('TYPE OF CERTIFICATE') && 
                 !firstCell.includes('DATE') && 
                 !firstCell.includes('REMARKS') &&
                 !firstCell.includes('SHIP DOCUMENTS') &&
                 !firstCell.includes('NO EXPIRY') &&
                 !firstCell.includes('WITH EXPIRY')) {
        // This is a certificate row
        let certificate = {
          certificateType: firstCell,
          category: inNoExpirySection ? 'NO_EXPIRY' : (inWithExpirySection || inIssuedDateSection) ? 'WITH_EXPIRY' : 'UNKNOWN'
        };
        
        if (inNoExpirySection) {
          // NO EXPIRY certificates: TYPE | DATE ISSUED | REMARKS
          certificate.dateIssued = secondCell;
          certificate.remarks = thirdCell || '';
        } else if (inWithExpirySection) {
          // WITH EXPIRY certificates: TYPE | DATE OF EXPIRATION | DAY/S | MONTH/S | YEAR/S
          certificate.dateExpiration = secondCell;
          certificate.days = thirdCell || '';
          certificate.months = row[3] || '';
          certificate.years = row[4] || '';
          // For WITH EXPIRY, we don't have dateIssued in this section, it might be in another section
          certificate.dateIssued = '';
          certificate.remarks = '';
        } else if (inIssuedDateSection) {
          // ISSUED DATE section: TYPE | DATE ISSUED | CURRENT DATE
          certificate.dateIssued = secondCell;
          certificate.currentDate = thirdCell || '';
          certificate.remarks = '';
          // For this section, we don't have expiration date directly, but we can try to find it
          // by looking for the same certificate in the WITH EXPIRY section
          certificate.dateExpiration = '';
        } else {
          // Fallback for unknown sections
          certificate.dateIssued = secondCell;
          certificate.remarks = thirdCell || '';
        }
        
        console.log(`🔍 Processing certificate: ${certificate.certificateType} (category: ${certificate.category})`);
        
        if (certificate.certificateType && certificate.certificateType !== 'NO EXPIRY' && certificate.certificateType !== 'WITH EXPIRY') {
          certificates.push(certificate);
          console.log(`✅ Added certificate: ${certificate.certificateType}`);
        }
      }
    }

    // Post-process to merge certificates with same name but different data
    const mergedCertificates = this.mergeCertificates(certificates);
    
    console.log('✅ Extracted certificates:', mergedCertificates);
    return mergedCertificates;
  }

  /**
   * Merge certificates with the same name but different data (e.g., expiration vs issued dates)
   * @param {Array} certificates - Array of certificates
   * @returns {Array} Merged certificates array
   */
  mergeCertificates(certificates) {
    console.log('🔗 Merging certificates with same names...');
    const mergedMap = new Map();
    
    certificates.forEach(cert => {
      const key = cert.certificateType.toUpperCase().trim();
      
      if (mergedMap.has(key)) {
        // Merge with existing certificate
        const existing = mergedMap.get(key);
        const merged = {
          ...existing,
          ...cert,
          // Preserve the category from the first occurrence (usually WITH_EXPIRY)
          category: existing.category || cert.category,
          // Merge dates - prefer non-empty values
          dateIssued: cert.dateIssued || existing.dateIssued || '',
          dateExpiration: cert.dateExpiration || existing.dateExpiration || '',
          // Merge other fields
          days: cert.days || existing.days || '',
          months: cert.months || existing.months || '',
          years: cert.years || existing.years || '',
          remarks: cert.remarks || existing.remarks || ''
        };
        mergedMap.set(key, merged);
        console.log(`🔗 Merged certificate: ${key} (issued: ${merged.dateIssued}, expiry: ${merged.dateExpiration})`);
      } else {
        mergedMap.set(key, cert);
      }
    });
    
    const mergedArray = Array.from(mergedMap.values());
    console.log(`✅ Merged ${certificates.length} certificates into ${mergedArray.length} unique certificates`);
    return mergedArray;
  }

  /**
   * Extract officers & crew from combined database
   * @param {Array} data - Sheet data
   * @param {number} startRow - Starting row of officers & crew section
   * @returns {Array} Officers & crew array
   */
  extractOfficersCrewFromCombined(data, startRow) {
    console.log('👨‍✈️ Extracting officers & crew from row:', startRow);
    const officersCrew = [];
    const competencyCertificates = [];
    
    // Look for crew data in the structure
    let inCrewSection = false;
    let foundHeader = false;
    let processedCount = 0;
    
    for (let i = startRow; i < data.length && i < startRow + 50; i++) { // Reduced range to 50 rows
      const row = data[i];
      if (!row) continue;
      
      const firstCell = row[0] ? row[0].toString().trim() : '';
      const secondCell = row[1] ? row[1].toString().trim() : '';
      const thirdCell = row[2] ? row[2].toString().trim() : '';
      
      console.log(`🔍 Row ${i}: "${firstCell}" | "${secondCell}" | "${thirdCell}"`);
      
      // Check for section start
      if (firstCell.includes('OFFICERS & CREW') || firstCell.includes('SEAFARER')) {
        inCrewSection = true;
        foundHeader = false;
        processedCount = 0;
        console.log('✅ Found OFFICERS & CREW section');
        continue;
      }
      
      // Check for section end (only major sections that indicate we've left officers & crew)
      // Don't stop for DOCUMENT CERTIFICATE or LICENSE as these are sub-sections within officers & crew
      if (inCrewSection && (
        firstCell.includes('VESSEL INFORMATION') ||
        firstCell.includes('GENERAL PARTICULARS') ||
        firstCell.includes('MANNING REQUIREMENTS') ||
        firstCell.includes('SHIP DOCUMENTS') ||
        (firstCell.includes('CERTIFICATES') && !firstCell.includes('DOCUMENT CERTIFICATE')) ||
        firstCell.includes('TYPE OF VESSEL') ||
        firstCell.includes('HOME') || // End marker in your Excel file
        processedCount >= 25 // Increased limit to handle more officers
      )) {
        console.log(`✅ End of OFFICERS & CREW section (processed ${processedCount} entries)`);
        break;
      }
      
      // Check for DOCUMENT CERTIFICATE OF COMPETENCY section
      if (inCrewSection && firstCell.includes('DOCUMENT CERTIFICATE OF COMPETENCY')) {
        console.log('✅ Found DOCUMENT CERTIFICATE OF COMPETENCY section');
        foundHeader = false; // Reset header flag for competency section
        
        // Process competency certificate data immediately
        console.log('🔍 Processing competency certificate section...');
        // Look for competency certificate data in the next few rows
        for (let j = i + 1; j < Math.min(i + 15, data.length); j++) {
          const compRow = data[j];
          if (!compRow) continue;
          
          const compFirstCell = compRow[0] ? compRow[0].toString().trim() : '';
          const compSecondCell = compRow[1] ? compRow[1].toString().trim() : '';
          const compThirdCell = compRow[2] ? compRow[2].toString().trim() : '';
          
          console.log(`🔍 Comp Row ${j}: "${compFirstCell}" | "${compSecondCell}" | "${compThirdCell}"`);
          
          // Check if this is a competency certificate header row
          if (compFirstCell.includes('NAME') && compSecondCell.includes('POSITION')) {
            console.log('✅ Found competency certificate header row');
            continue;
          }
          
          // Check if this is a competency certificate data row
          // Accept both numbered format (1. NAME) and direct name format (NAME)
          // Filter out header rows and section titles
          if (compFirstCell && compSecondCell && 
              !compFirstCell.includes('NAME') && !compFirstCell.includes('POSITION') && 
              !compFirstCell.includes('DOCUMENT') && !compFirstCell.includes('LICENSE') &&
              !compFirstCell.includes('TYPE OF') && !compFirstCell.includes('DATE OF') &&
              compFirstCell.length > 1 && compSecondCell.length > 1) {
            const competencyCert = {
              name: compFirstCell.replace(/^\d+\.\s*/, '').trim(),
              position: compSecondCell,
              dateExpiry: compThirdCell || '',
              days: compRow[3] || '',
              months: compRow[4] || '',
              years: compRow[5] || ''
            };
            
            console.log(`🔍 Processing competency cert: ${competencyCert.name} - ${competencyCert.position}`);
            
            if (competencyCert.name && competencyCert.position) {
              // Add competency certificate data to the existing officer if found
              const existingOfficer = officersCrew.find(officer => 
                officer.name.toLowerCase() === competencyCert.name.toLowerCase()
              );
              
              if (existingOfficer) {
                existingOfficer.competencyCertificates = competencyCert.position;
                existingOfficer.competencyDateExpiry = competencyCert.dateExpiry;
                console.log(`✅ Added competency certificate for ${competencyCert.name}: ${competencyCert.position}`);
              } else {
                // If no existing officer found, create a new competency certificate entry
                const newCompetencyEntry = {
                  name: competencyCert.name,
                  position: competencyCert.position,
                  seafarerID_expiration: competencyCert.dateExpiry,
                  competencyCertificates: competencyCert.position,
                  competencyDateExpiry: competencyCert.dateExpiry,
                  days: competencyCert.days,
                  months: competencyCert.months,
                  years: competencyCert.years
                };
                officersCrew.push(newCompetencyEntry);
                console.log(`✅ Added new competency certificate entry: ${competencyCert.name} (${competencyCert.position})`);
              }
              
              // Also add to the separate competencyCertificates array
              competencyCertificates.push({
                id: competencyCertificates.length + 1,
                name: competencyCert.name,
                position: competencyCert.position,
                dateExpiry: competencyCert.dateExpiry,
                days: competencyCert.days,
                months: competencyCert.months,
                years: competencyCert.years
              });
            }
          }
          
          // Stop if we hit another section or empty row
          if (compFirstCell.includes('VESSEL') || 
              (compFirstCell === '' && compSecondCell === '' && compThirdCell === '')) {
            console.log('🔍 Stopping competency certificate processing at row:', j);
            break;
          }
        }
        continue;
      }
      
      // Check for LICENSE section
      if (inCrewSection && firstCell.includes('LICENSE')) {
        console.log('✅ Found LICENSE section');
        foundHeader = false; // Reset header flag for license section
        
        // Process license data immediately
        console.log('🔍 Processing license section...');
        // Look for license data in the next few rows
        for (let j = i + 1; j < Math.min(i + 15, data.length); j++) {
          const licenseRow = data[j];
          if (!licenseRow) continue;
          
          const licenseFirstCell = licenseRow[0] ? licenseRow[0].toString().trim() : '';
          const licenseSecondCell = licenseRow[1] ? licenseRow[1].toString().trim() : '';
          const licenseThirdCell = licenseRow[2] ? licenseRow[2].toString().trim() : '';
          
          console.log(`🔍 License Row ${j}: "${licenseFirstCell}" | "${licenseSecondCell}" | "${licenseThirdCell}"`);
          
          // Check if this is a license header row
          if (licenseFirstCell.includes('NAME') && licenseSecondCell.includes('TYPE OF LICENSE')) {
            console.log('✅ Found license header row');
            continue;
          }
          
          // Check if this is a license data row
          // Accept both numbered format (1. NAME) and direct name format (NAME)
          // Filter out header rows and section titles
          if (licenseFirstCell && licenseSecondCell && 
              !licenseFirstCell.includes('NAME') && !licenseSecondCell.includes('TYPE OF LICENSE') && 
              !licenseFirstCell.includes('DOCUMENT') && !licenseFirstCell.includes('LICENSE') &&
              !licenseFirstCell.includes('TYPE OF') && !licenseFirstCell.includes('DATE OF') &&
              licenseFirstCell.length > 1 && licenseSecondCell.length > 1) {
            const licenseData = {
              name: licenseFirstCell.replace(/^\d+\.\s*/, '').trim(),
              licenseType: licenseSecondCell,
              licenseExpiry: this.normalizeDate(licenseThirdCell) || ''
            };
            
            console.log(`🔍 Processing license: ${licenseData.name} - ${licenseData.licenseType}`);
            
            if (licenseData.name && licenseData.licenseType) {
              // Add license data to the existing officer if found
              const existingOfficer = officersCrew.find(officer => 
                officer.name.toLowerCase() === licenseData.name.toLowerCase()
              );
              
              if (existingOfficer) {
                existingOfficer.licenseType = licenseData.licenseType;
                existingOfficer.licenseExpiry = licenseData.licenseExpiry;
                console.log(`✅ Added license for ${licenseData.name}: ${licenseData.licenseType}`);
              } else {
                console.log(`⚠️ No existing officer found for license: ${licenseData.name}`);
              }
            }
          }
          
          // Stop if we hit another section or empty row
          if (licenseFirstCell.includes('VESSEL') || 
              (licenseFirstCell === '' && licenseSecondCell === '' && licenseThirdCell === '')) {
            console.log('🔍 Stopping license processing at row:', j);
            break;
          }
        }
        continue;
      }
      
      // Check for header row
      if (inCrewSection && firstCell.includes('NAME') && secondCell.includes('POSITION')) {
        foundHeader = true;
        console.log('✅ Found officers & crew header row');
        continue;
      }
      
      // Process crew member rows (only after header is found and limit to 16 entries)
      // Accept both numbered format (1. NAME) and direct name format (NAME)
      // Filter out header rows, section titles, and empty rows
      if (inCrewSection && foundHeader && firstCell && secondCell && 
          !firstCell.includes('NAME') && !firstCell.includes('POSITION') && 
          !firstCell.includes('DOCUMENT') && !firstCell.includes('LICENSE') &&
          !firstCell.includes('SEAFARER') && !firstCell.includes('CERTIFICATE') &&
          !firstCell.includes('TYPE OF') && !firstCell.includes('DATE OF') &&
          firstCell.length > 1 && secondCell.length > 1 && // Must have substantial content
          processedCount < 16) {
        // This is a crew member row
        const member = {
          name: firstCell.replace(/^\d+\.\s*/, '').trim(), // Remove number and dot
          position: secondCell,
          seafarerID_expiration: thirdCell || '',
          days: row[3] || '',
          months: row[4] || '',
          years: row[5] || ''
        };
        
        console.log(`🔍 Processing crew member: "${member.name}" - "${member.position}" - "${member.seafarerID_expiration}"`);
        
        if (member.name && member.position) {
          officersCrew.push(member);
          processedCount++;
          console.log(`✅ Added officer/crew member ${processedCount}: ${member.name} (${member.position}) - Total officers so far: ${officersCrew.length}`);
        } else {
          console.log(`❌ Skipped invalid crew member - name: "${member.name}", position: "${member.position}"`);
        }
      }
      
    }

    console.log(`✅ Extracted ${officersCrew.length} officers & crew (limited to 25):`, officersCrew);
    
    if (officersCrew.length === 0) {
      console.log('⚠️ WARNING: No officers & crew were extracted! Check the Excel file format and section detection.');
    }
    console.log(`✅ Extracted ${competencyCertificates.length} competency certificates:`, competencyCertificates);
    
    // Debug: Log the final officers data with license information
    console.log('🔍 Final officers data with license info:');
    officersCrew.forEach((officer, index) => {
      console.log(`Officer ${index + 1}: ${officer.name}`, {
        name: officer.name,
        position: officer.position,
        seafarerIdExpiry: officer.seafarerIdExpiry,
        licenseType: officer.licenseType,
        licenseExpiry: officer.licenseExpiry,
        competencyCertificates: officer.competencyCertificates
      });
      
      // Specifically check for license data
      if (officer.licenseType) {
        console.log(`✅ ${officer.name} has license: ${officer.licenseType} (expires: ${officer.licenseExpiry})`);
      } else {
        console.log(`❌ ${officer.name} has NO license data`);
      }
    });
    
    return {
      officersCrew: officersCrew,
      competencyCertificates: competencyCertificates
    };
  }

  /**
   * Normalize date string to YYYY-MM-DD format
   * @param {string} dateString - Date string to normalize
   * @returns {string} Normalized date string
   */
  normalizeDate(dateString) {
    if (!dateString || dateString.trim() === '') return '';
    
    try {
      // Handle various date formats
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return '';
      
      // Return in YYYY-MM-DD format
      return date.toISOString().split('T')[0];
    } catch (error) {
      console.warn('Failed to normalize date:', dateString, error);
      return '';
    }
  }

  /**
   * Extract vessel information from sheet
   * @param {Object} sheet - Parsed sheet data
   * @returns {Object} Vessel information
   */
  extractVesselInformation(sheet) {
    const vesselInfo = {};
    
    if (sheet.rawJson && sheet.rawJson.length > 0) {
      // Use the first row of data
      const firstRow = sheet.rawJson[0];
      
      // Map headers to values
      sheet.headers.forEach((header, index) => {
        if (header && firstRow[header] !== undefined) {
          vesselInfo[header] = firstRow[header];
        }
      });
    }

    return vesselInfo;
  }

  /**
   * Extract general particulars from sheet
   * @param {Object} sheet - Parsed sheet data
   * @returns {Object} General particulars
   */
  extractGeneralParticulars(sheet) {
    const particulars = {};
    
    if (sheet.rawJson && sheet.rawJson.length > 0) {
      const firstRow = sheet.rawJson[0];
      
      sheet.headers.forEach((header, index) => {
        if (header && firstRow[header] !== undefined) {
          particulars[header] = firstRow[header];
        }
      });
    }

    return particulars;
  }

  /**
   * Extract manning requirements from sheet
   * @param {Object} sheet - Parsed sheet data
   * @returns {Object} Manning requirements
   */
  extractManningRequirements(sheet) {
    const manningData = { deck: [], engine: [] };
    
    if (sheet.rawJson && sheet.rawJson.length > 0) {
      sheet.rawJson.forEach(row => {
        const requirement = {};
        sheet.headers.forEach(header => {
          if (header && row[header] !== undefined) {
            requirement[header] = row[header];
          }
        });
        
        // Determine if it's deck or engine based on position
        const position = (requirement.position || '').toLowerCase();
        if (position.includes('master') || position.includes('officer') || position.includes('rating')) {
          manningData.deck.push(requirement);
        } else if (position.includes('engine') || position.includes('engineer')) {
          manningData.engine.push(requirement);
        } else {
          // Default to deck if unclear
          manningData.deck.push(requirement);
        }
      });
    }

    return manningData;
  }

  /**
   * Extract certificates from sheet
   * @param {Object} sheet - Parsed sheet data
   * @returns {Array} Certificates array
   */
  extractCertificates(sheet) {
    const certificates = [];
    
    if (sheet.rawJson && sheet.rawJson.length > 0) {
      sheet.rawJson.forEach(row => {
        const certificate = {};
        sheet.headers.forEach(header => {
          if (header && row[header] !== undefined) {
            certificate[header] = row[header];
          }
        });
        certificates.push(certificate);
      });
    }

    return certificates;
  }

  /**
   * Extract officers & crew from sheet
   * @param {Object} sheet - Parsed sheet data
   * @returns {Array} Officers & crew array
   */
  extractOfficersCrew(sheet) {
    const officersCrew = [];
    
    if (sheet.rawJson && sheet.rawJson.length > 0) {
      sheet.rawJson.forEach(row => {
        const member = {};
        sheet.headers.forEach(header => {
          if (header && row[header] !== undefined) {
            member[header] = row[header];
          }
        });
        officersCrew.push(member);
      });
    }

    return officersCrew;
  }

  /**
   * Check if file is supported
   * @param {File} file - File to check
   * @returns {boolean} Whether file is supported
   */
  isFileSupported(file) {
    return this.supportedFormats.includes(file.type);
  }

  /**
   * Get file validation info
   * @param {File} file - File to validate
   * @returns {Object} Validation info
   */
  getFileValidationInfo(file) {
    if (!this.isFileSupported(file)) {
      return {
        isValid: false,
        message: 'File type not supported. Please upload Excel (.xlsx, .xls) or CSV files.',
        supportedTypes: ['.xlsx', '.xls', '.csv']
      };
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      return {
        isValid: false,
        message: 'File size too large. Please upload files smaller than 10MB.',
        maxSize: '10MB'
      };
    }

    return {
      isValid: true,
      message: 'File is valid and ready for processing.',
      fileType: file.type,
      fileSize: file.size
    };
  }
}

// Export singleton instance
export default new ExcelParserService();
