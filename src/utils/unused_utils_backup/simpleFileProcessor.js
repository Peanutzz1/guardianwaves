import * as XLSX from 'xlsx';

// Simple file processor that directly extracts data from Excel files
export const processExcelFile = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // Get the first worksheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Convert to JSON
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        if (jsonData.length === 0) {
          reject(new Error('File appears to be empty'));
          return;
        }
        
        console.log('Raw Excel data:', jsonData);
        
        // Find the header row - more flexible search
        let headerRowIndex = -1;
        let headers = [];
        
        // Look for the specific pattern from your Excel file structure
        // Your file has: STN | TYPE | NAME OF VESSEL | NAME OF MASTER | etc.
        console.log('Searching for header row with specific pattern...');
        
        for (let i = 0; i < Math.min(jsonData.length, 15); i++) { // Check first 15 rows
          const row = jsonData[i];
          if (row && Array.isArray(row)) {
            console.log(`Row ${i}:`, row);
            
            // Look for the exact pattern: STN, TYPE, NAME OF VESSEL, NAME OF MASTER
            const hasSTN = row.some(cell => cell && cell.toString().toUpperCase().includes('STN'));
            const hasType = row.some(cell => cell && cell.toString().toUpperCase().includes('TYPE'));
            const hasNameOfVessel = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF VESSEL'));
            const hasNameOfMaster = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF MASTER'));
            
            if (hasSTN && hasType && hasNameOfVessel && hasNameOfMaster) {
              headerRowIndex = i;
              headers = row;
              console.log('✅ Found specific pattern header row at index:', i);
              console.log('Headers found:', headers);
              break;
            }
            
            // Also check for alternative patterns
            const hasVesselName = row.some(cell => cell && cell.toString().toUpperCase().includes('VESSEL NAME'));
            const hasMaster = row.some(cell => cell && cell.toString().toUpperCase().includes('MASTER'));
            
            if (hasVesselName && hasType && hasMaster) {
              headerRowIndex = i;
              headers = row;
              console.log('✅ Found alternative pattern header row at index:', i);
              console.log('Headers found:', headers);
              break;
            }
          }
        }
        
        // Special case: If we found a header row but it doesn't look right, 
        // look for a row that contains both "NAME OF VESSEL" and "TYPE"
        if (headerRowIndex >= 0) {
          const headerRow = headers;
          const hasNameOfVessel = headerRow.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF VESSEL'));
          const hasType = headerRow.some(cell => cell && cell.toString().toUpperCase().includes('TYPE'));
          
          if (!hasNameOfVessel || !hasType) {
            console.log('Header row found but missing key fields, searching for better match...');
            for (let i = headerRowIndex + 1; i < Math.min(jsonData.length, headerRowIndex + 10); i++) {
              const row = jsonData[i];
              if (row && Array.isArray(row)) {
                const hasNameOfVesselInRow = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF VESSEL'));
                const hasTypeInRow = row.some(cell => cell && cell.toString().toUpperCase().includes('TYPE'));
                
                if (hasNameOfVesselInRow && hasTypeInRow) {
                  headerRowIndex = i;
                  headers = row;
                  console.log('Found better header row at index:', i);
                  console.log('Better headers found:', headers);
                  break;
                }
              }
            }
          }
        }
        
        // If no header found with vessel patterns, look for any row with multiple text headers
        if (headerRowIndex === -1) {
          console.log('No vessel header patterns found, looking for any header row...');
          for (let i = 0; i < Math.min(jsonData.length, 10); i++) { // Check first 10 rows
            const row = jsonData[i];
            if (row && Array.isArray(row)) {
              // Count non-null, non-empty string cells
              const textCells = row.filter(cell => cell && typeof cell === 'string' && cell.trim() !== '');
              if (textCells.length >= 5) { // At least 5 text columns
                headerRowIndex = i;
                headers = row;
                console.log('Found potential header row at index:', i, 'with', textCells.length, 'text columns');
                console.log('Headers found:', headers);
                break;
              }
            }
          }
        }
        
        // Final fallback: Look for the specific pattern from your Excel file
        if (headerRowIndex === -1) {
          console.log('No header found, trying specific pattern search...');
          for (let i = 0; i < Math.min(jsonData.length, 10); i++) {
            const row = jsonData[i];
            if (row && Array.isArray(row)) {
              // Look for the exact pattern: STN, TYPE, NAME OF VESSEL, NAME OF MASTER
              const hasSTN = row.some(cell => cell && cell.toString().toUpperCase().includes('STN'));
              const hasType = row.some(cell => cell && cell.toString().toUpperCase().includes('TYPE'));
              const hasNameOfVessel = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF VESSEL'));
              const hasNameOfMaster = row.some(cell => cell && cell.toString().toUpperCase().includes('NAME OF MASTER'));
              
              if (hasSTN && hasType && hasNameOfVessel && hasNameOfMaster) {
                headerRowIndex = i;
                headers = row;
                console.log('Found specific pattern header row at index:', i);
                console.log('Headers found:', headers);
                break;
              }
            }
          }
        }
        
        if (headerRowIndex === -1) {
          console.log('Available data in file:', jsonData.slice(0, 10)); // Show first 10 rows for debugging
          reject(new Error('Could not find header row with vessel information. Please check your Excel file has the correct column headers.'));
          return;
        }
        
        console.log('Header row found at index:', headerRowIndex);
        console.log('Headers:', headers);
        
        // Find the first data row - look for the next non-empty row after header
        let firstDataRow = null;
        let dataRowIndex = headerRowIndex + 1;
        
        // Look for the next row that has actual data (not just empty cells or summary text)
        while (dataRowIndex < jsonData.length) {
          const row = jsonData[dataRowIndex];
          if (row && Array.isArray(row) && row.some(cell => cell && cell.toString().trim() !== '')) {
            // Check if this row contains actual vessel data (not summary text)
            const rowText = row.join(' ').toUpperCase();
            const isSummaryText = rowText.includes('LISTED IN COMPANY') || 
                                 rowText.includes('TOTAL NUMBER') || 
                                 rowText.includes('REGISTERED AS OF') ||
                                 rowText.includes('VESSELS LISTED') ||
                                 rowText.includes('COMPANY CPC');
            
            if (!isSummaryText) {
              firstDataRow = row;
              console.log('✅ Found valid data row at index:', dataRowIndex);
              console.log('Data row content:', row);
              break;
            } else {
              console.log('⚠️ Skipping summary row at index:', dataRowIndex, 'Content:', rowText);
            }
          }
          dataRowIndex++;
        }
        
        if (!firstDataRow) {
          console.log('Available data in file:', jsonData.slice(0, 10)); // Show first 10 rows for debugging
          reject(new Error('Could not find data rows after the header. Please check your Excel file has data in the rows after the header.'));
          return;
        }
        
        console.log('Found data row at index:', dataRowIndex);
        console.log('Data row:', firstDataRow);
        
        // Map the data
        const vesselData = {};
        
        // Find column indices - flexible mapping that searches for partial matches
        const findColumnIndex = (patterns) => {
          for (const pattern of patterns) {
            const exactIndex = headers.indexOf(pattern);
            if (exactIndex !== -1) return exactIndex;
            
            // Try case-insensitive partial match
            const partialIndex = headers.findIndex(header => 
              header && header.toString().toUpperCase().includes(pattern.toUpperCase())
            );
            if (partialIndex !== -1) return partialIndex;
          }
          return -1;
        };
        
        // Map fields based on your Excel structure
        const vesselNameIndex = findColumnIndex(['NAME OF VESSEL', 'VESSEL NAME', 'VESSEL_NAME', 'SHIP NAME', 'VESSEL', 'SHIP']);
        const masterIndex = findColumnIndex(['NAME OF MASTER', 'MASTER', 'CAPTAIN', 'MASTER NAME']);
        const contactIndex = findColumnIndex(['CONTACT NUMBER', 'CONTACT NR', 'CONTACT_NUMBER', 'CONTACT', 'PHONE', 'TELEPHONE', 'MOBILE']);
        const companyIndex = findColumnIndex(['COMPANY/OWNER', 'SHIPPING   COMPANY', 'COMPANY_OWNER', 'COMPANY', 'OWNER', 'SHIPPING COMPANY']);
        const typeIndex = findColumnIndex(['TYPE', 'TYPE OF VESSEL', 'TYPE OF SHIP', 'VESSEL_TYPE', 'VESSEL TYPE', 'SHIP TYPE']);
        
        // Additional comprehensive field mappings - using flexible search with your exact headers
        const imoIndex = findColumnIndex(['IMO NUMBER', 'IMO_NUMBER', 'IMO', 'IMO NO']);
        const chiefEngineerIndex = findColumnIndex(['CHIEF ENGINEER', 'CHIEF_ENGINEER', 'CHIEF ENG']);
        const grossTonnageIndex = findColumnIndex(['GROSS TONNAGE', 'GROSS_TONNAGE', 'GT', 'TONNAGE']);
        const netTonnageIndex = findColumnIndex(['NET TONNAGE', 'NET_TONNAGE', 'NT']);
        const lengthIndex = findColumnIndex(['LENGTH (METERS)', 'LENGTH', 'LOA', 'LENGTH OVERALL']);
        const yearBuiltIndex = findColumnIndex(['YEAR BUILT', 'YEAR_BUILT', 'BUILT', 'YEAR']);
        const placeBuiltIndex = findColumnIndex(['PLACE OF BUILT', 'PLACE_BUILT', 'PLACE BUILT', 'BUILT AT', 'CONSTRUCTION PLACE']);
        const builderIndex = findColumnIndex(['BUILDER', 'SHIPYARD', 'CONSTRUCTED BY']);
        const homeportIndex = findColumnIndex(['HOMEPORT', 'HOME PORT', 'PORT OF REGISTRY']);
        const flagStateIndex = findColumnIndex(['FLAG STATE', 'FLAG_STATE', 'FLAG', 'NATIONALITY']);
        const hullMaterialIndex = findColumnIndex(['HULL MATERIAL', 'HULL_MATERIAL', 'MATERIAL']);
        const numberOfEngineIndex = findColumnIndex(['NUMBER OF ENGINE', 'NUMBER_OF_ENGINE', 'NUMBER OF ENGINES', 'ENGINES', 'ENGINE COUNT']);
        const kilowattIndex = findColumnIndex(['KILOWATT', 'KW', 'POWER', 'ENGINE POWER']);
        const authorizedCrewIndex = findColumnIndex(['AUTHORIZED CREW', 'AUTHORIZED_CREW', 'CREW', 'CREW SIZE']);
        const passengerAccommodationIndex = findColumnIndex(['PASSENGER ACCOMMODATION', 'PASSENGER_ACCOMMODATION', 'PASSENGERS']);
        
        console.log('Column indices:', {
          vesselName: vesselNameIndex,
          master: masterIndex,
          contact: contactIndex,
          company: companyIndex,
          type: typeIndex,
          imo: imoIndex,
          chiefEngineer: chiefEngineerIndex,
          grossTonnage: grossTonnageIndex,
          netTonnage: netTonnageIndex,
          length: lengthIndex,
          yearBuilt: yearBuiltIndex,
          placeBuilt: placeBuiltIndex,
          builder: builderIndex,
          homeport: homeportIndex,
          flagState: flagStateIndex,
          hullMaterial: hullMaterialIndex,
          numberOfEngine: numberOfEngineIndex,
          kilowatt: kilowattIndex,
          authorizedCrew: authorizedCrewIndex,
          passengerAccommodation: passengerAccommodationIndex
        });
        
        console.log('Available headers for mapping:', headers);
        console.log('First data row for extraction:', firstDataRow);
        
        // Extract data - Step 1: Basic Information
        console.log('=== EXTRACTING BASIC INFORMATION ===');
        console.log('Vessel name index:', vesselNameIndex, 'Value:', firstDataRow[vesselNameIndex]);
        console.log('Master index:', masterIndex, 'Value:', firstDataRow[masterIndex]);
        console.log('Contact index:', contactIndex, 'Value:', firstDataRow[contactIndex]);
        console.log('Company index:', companyIndex, 'Value:', firstDataRow[companyIndex]);
        console.log('Type index:', typeIndex, 'Value:', firstDataRow[typeIndex]);
        
        if (vesselNameIndex >= 0 && firstDataRow[vesselNameIndex]) {
          let vesselName = firstDataRow[vesselNameIndex].toString().trim();
          // Clean up vessel name - remove summary text
          if (vesselName.includes('|')) {
            vesselName = vesselName.split('|')[0].trim();
          }
          if (vesselName.includes('LISTED IN COMPANY')) {
            vesselName = vesselName.split('LISTED IN COMPANY')[0].trim();
          }
          vesselData.vesselName = vesselName;
          console.log('✅ Extracted vessel name:', vesselData.vesselName);
        } else {
          console.log('❌ No vessel name found');
        }
        
        if (masterIndex >= 0 && firstDataRow[masterIndex]) {
          vesselData.master = firstDataRow[masterIndex].toString().trim();
          console.log('✅ Extracted master:', vesselData.master);
        } else {
          console.log('❌ No master found');
        }
        
        if (contactIndex >= 0 && firstDataRow[contactIndex]) {
          vesselData.contactNumber = firstDataRow[contactIndex].toString().trim();
          console.log('✅ Extracted contact:', vesselData.contactNumber);
        } else {
          console.log('❌ No contact found');
        }
        
        if (companyIndex >= 0 && firstDataRow[companyIndex]) {
          let companyOwner = firstDataRow[companyIndex].toString().trim();
          // Clean up company name - remove summary text
          if (companyOwner.includes('|')) {
            companyOwner = companyOwner.split('|')[0].trim();
          }
          if (companyOwner.includes('COMPANY CPC')) {
            companyOwner = companyOwner.replace('COMPANY CPC', '').trim();
          }
          vesselData.companyOwner = companyOwner;
          console.log('✅ Extracted company:', vesselData.companyOwner);
        } else {
          console.log('❌ No company found');
        }
        
        if (typeIndex >= 0 && firstDataRow[typeIndex]) {
          const vesselType = firstDataRow[typeIndex].toString().trim();
          // Map common vessel type abbreviations to full names
          const typeMapping = {
            'LCT': 'Landing Craft Transport',
            'MV': 'Motor Vessel',
            'MTUG': 'Motor Tug',
            'BARGE': 'Barge',
            'MTKR': 'Motor Tanker'
          };
          vesselData.vesselType = typeMapping[vesselType] || vesselType;
          console.log('✅ Extracted type:', vesselData.vesselType);
        } else {
          console.log('❌ No type found');
        }
        
        // Step 2: General Particulars - Extract from Excel or initialize with empty values
        if (imoIndex >= 0 && firstDataRow[imoIndex]) {
          vesselData.imoNumber = firstDataRow[imoIndex].toString().trim();
        } else {
          vesselData.imoNumber = '';
        }
        
        if (chiefEngineerIndex >= 0 && firstDataRow[chiefEngineerIndex]) {
          vesselData.chiefEngineer = firstDataRow[chiefEngineerIndex].toString().trim();
        } else {
          vesselData.chiefEngineer = '';
        }
        
        if (grossTonnageIndex >= 0 && firstDataRow[grossTonnageIndex]) {
          vesselData.grossTonnage = firstDataRow[grossTonnageIndex].toString().trim();
        } else {
          vesselData.grossTonnage = '';
        }
        
        if (netTonnageIndex >= 0 && firstDataRow[netTonnageIndex]) {
          vesselData.netTonnage = firstDataRow[netTonnageIndex].toString().trim();
        } else {
          vesselData.netTonnage = '';
        }
        
        if (lengthIndex >= 0 && firstDataRow[lengthIndex]) {
          vesselData.length = firstDataRow[lengthIndex].toString().trim();
        } else {
          vesselData.length = '';
        }
        
        if (yearBuiltIndex >= 0 && firstDataRow[yearBuiltIndex]) {
          vesselData.yearBuilt = firstDataRow[yearBuiltIndex].toString().trim();
        } else {
          vesselData.yearBuilt = '';
        }
        
        if (placeBuiltIndex >= 0 && firstDataRow[placeBuiltIndex]) {
          vesselData.placeBuilt = firstDataRow[placeBuiltIndex].toString().trim();
        } else {
          vesselData.placeBuilt = '';
        }
        
        if (builderIndex >= 0 && firstDataRow[builderIndex]) {
          vesselData.builder = firstDataRow[builderIndex].toString().trim();
        } else {
          vesselData.builder = '';
        }
        
        if (homeportIndex >= 0 && firstDataRow[homeportIndex]) {
          vesselData.homeport = firstDataRow[homeportIndex].toString().trim();
        } else {
          vesselData.homeport = '';
        }
        
        if (flagStateIndex >= 0 && firstDataRow[flagStateIndex]) {
          vesselData.flagState = firstDataRow[flagStateIndex].toString().trim();
        } else {
          vesselData.flagState = '';
        }
        
        if (hullMaterialIndex >= 0 && firstDataRow[hullMaterialIndex]) {
          vesselData.hullMaterial = firstDataRow[hullMaterialIndex].toString().trim();
        } else {
          vesselData.hullMaterial = '';
        }
        
        if (numberOfEngineIndex >= 0 && firstDataRow[numberOfEngineIndex]) {
          vesselData.numberOfEngine = firstDataRow[numberOfEngineIndex].toString().trim();
        } else {
          vesselData.numberOfEngine = '';
        }
        
        if (kilowattIndex >= 0 && firstDataRow[kilowattIndex]) {
          vesselData.kilowatt = firstDataRow[kilowattIndex].toString().trim();
        } else {
          vesselData.kilowatt = '';
        }
        
        if (authorizedCrewIndex >= 0 && firstDataRow[authorizedCrewIndex]) {
          vesselData.authorizedCrew = firstDataRow[authorizedCrewIndex].toString().trim();
        } else {
          vesselData.authorizedCrew = '';
        }
        
        if (passengerAccommodationIndex >= 0 && firstDataRow[passengerAccommodationIndex]) {
          vesselData.passengerAccommodation = firstDataRow[passengerAccommodationIndex].toString().trim();
        } else {
          vesselData.passengerAccommodation = '';
        }
        
        // Add any additional data from Excel if available
        const codeIndex = headers.indexOf('CODE');
        const stnIndex = headers.indexOf('STN');
        
        if (codeIndex >= 0 && firstDataRow[codeIndex]) {
          vesselData.vesselCode = firstDataRow[codeIndex].toString().trim();
        }
        if (stnIndex >= 0 && firstDataRow[stnIndex]) {
          vesselData.station = firstDataRow[stnIndex].toString().trim();
        }
        
        console.log('Extracted vessel data:', vesselData);
        console.log('Non-empty fields found:', Object.entries(vesselData).filter(([key, value]) => value && value.toString().trim() !== ''));
        
        // Extract crew data from all rows (not just first row)
        const crewData = extractCrewDataFromExcel(jsonData, headers, headerRowIndex);
        console.log('Extracted crew data:', crewData);
        
        // Create comprehensive data structure
        const comprehensiveData = {
          vesselData,
          crewData: crewData,
          certificateData: {}, // Will be populated by AI or manual entry
          masterData: {
            name: vesselData.master || '',
            contactNumber: vesselData.contactNumber || '',
            nationality: '',
            licenseNumber: '',
            expiryDate: ''
          },
          companyData: {
            companyOwner: vesselData.companyOwner || '',
            companyAddress: '',
            companyContact: vesselData.contactNumber || ''
          },
          rawText: '', // Not applicable for Excel
          documentType: 'vessel',
          processingMethod: 'simple_processor',
          confidence: calculateConfidence(vesselData, crewData),
          source: 'excel_processor',
          extractedAt: new Date().toISOString()
        };
        
        resolve({
          success: true,
          data: comprehensiveData,
          vesselData,
          crewData,
          headers,
          firstDataRow,
          allData: jsonData
        });
        
      } catch (error) {
        reject(new Error('Failed to process Excel file: ' + error.message));
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
};

// Helper method to extract crew data from Excel
function extractCrewDataFromExcel(jsonData, headers, headerRowIndex) {
  const crewData = [];
  
  // Look for crew-related columns
  const nameIndex = findColumnIndex(headers, ['NAME', 'CREW NAME', 'OFFICER NAME', 'PERSONNEL NAME']);
  const positionIndex = findColumnIndex(headers, ['POSITION', 'RANK', 'DESIGNATION', 'ROLE']);
  const nationalityIndex = findColumnIndex(headers, ['NATIONALITY', 'COUNTRY', 'CITIZENSHIP']);
  const licenseIndex = findColumnIndex(headers, ['LICENSE', 'LICENSE NUMBER', 'CERTIFICATE', 'SEAFARER ID']);
  const expiryIndex = findColumnIndex(headers, ['EXPIRY', 'EXPIRY DATE', 'VALID UNTIL', 'EXPIRES']);
  
  console.log('Crew column indices:', { nameIndex, positionIndex, nationalityIndex, licenseIndex, expiryIndex });
  
  // Process all data rows (skip header row)
  for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
    const row = jsonData[i];
    if (!row || !Array.isArray(row)) continue;
    
    // Skip empty rows
    if (!row.some(cell => cell && cell.toString().trim() !== '')) continue;
    
    const crewMember = {
      id: `crew_${i}`,
      name: '',
      position: '',
      seafarerIdExpiry: '',
      competencyCertificates: '',
      licenseType: '',
      licenseExpiry: ''
    };
    
    // Extract name
    if (nameIndex >= 0 && row[nameIndex]) {
      crewMember.name = row[nameIndex].toString().trim();
    }
    
    // Extract position
    if (positionIndex >= 0 && row[positionIndex]) {
      crewMember.position = row[positionIndex].toString().trim();
    }
    
    // Extract nationality
    if (nationalityIndex >= 0 && row[nationalityIndex]) {
      crewMember.nationality = row[nationalityIndex].toString().trim();
    }
    
    // Extract license info
    if (licenseIndex >= 0 && row[licenseIndex]) {
      crewMember.licenseType = row[licenseIndex].toString().trim();
      crewMember.competencyCertificates = row[licenseIndex].toString().trim();
    }
    
    // Extract expiry
    if (expiryIndex >= 0 && row[expiryIndex]) {
      crewMember.licenseExpiry = row[expiryIndex].toString().trim();
      crewMember.seafarerIdExpiry = row[expiryIndex].toString().trim();
    }
    
    // Only add if we have at least a name
    if (crewMember.name && crewMember.name.length > 1) {
      crewData.push(crewMember);
      console.log('Added crew member:', crewMember);
    }
  }
  
  return crewData;
}

// Helper method to find column index
function findColumnIndex(headers, patterns) {
  for (const pattern of patterns) {
    const exactIndex = headers.indexOf(pattern);
    if (exactIndex !== -1) return exactIndex;
    
    // Try case-insensitive partial match
    const partialIndex = headers.findIndex(header => 
      header && header.toString().toUpperCase().includes(pattern.toUpperCase())
    );
    if (partialIndex !== -1) return partialIndex;
  }
  return -1;
}

// Helper method to calculate confidence
function calculateConfidence(vesselData, crewData) {
  let score = 0;
  let totalFields = 0;
  
  // Check vessel data completeness
  const vesselFields = [
    'vesselName', 'vesselType', 'master', 'companyOwner', 
    'contactNumber', 'imoNumber', 'grossTonnage', 'length'
  ];
  
  vesselFields.forEach(field => {
    totalFields++;
    if (vesselData[field] && vesselData[field].toString().trim() !== '') {
      score += 1;
    }
  });
  
  // Bonus for crew data
  if (crewData && crewData.length > 0) {
    score += Math.min(crewData.length, 5); // Max 5 bonus points for crew
  }
  
  // Calculate percentage
  const confidence = totalFields > 0 ? (score / (totalFields + 5)) * 100 : 0;
  console.log(`📊 Confidence calculation: ${score}/${totalFields + 5} = ${confidence.toFixed(1)}%`);
  return confidence;
}
