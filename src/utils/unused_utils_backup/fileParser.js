import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import Papa from 'papaparse';

// Parse Excel files (.xlsx, .xls)
export const parseExcelFile = (file) => {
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
        
        // Extract headers and data
        const headers = jsonData[0];
        const rows = jsonData.slice(1);
        
        resolve({
          type: 'excel',
          headers,
          data: rows,
          rawData: jsonData
        });
      } catch (error) {
        reject(new Error('Failed to parse Excel file: ' + error.message));
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
};

// Parse CSV files
export const parseCSVFile = (file) => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      complete: (results) => {
        if (results.errors.length > 0) {
          reject(new Error('CSV parsing errors: ' + results.errors.map(e => e.message).join(', ')));
          return;
        }
        
        if (results.data.length === 0) {
          reject(new Error('File appears to be empty'));
          return;
        }
        
        const headers = results.data[0];
        const rows = results.data.slice(1);
        
        resolve({
          type: 'csv',
          headers,
          data: rows,
          rawData: results.data
        });
      },
      error: (error) => {
        reject(new Error('Failed to parse CSV file: ' + error.message));
      }
    });
  });
};

// Parse Word documents (.docx, .doc)
export const parseWordFile = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      mammoth.extractRawText({ arrayBuffer: e.target.result })
        .then((result) => {
          const text = result.value;
          
          if (!text.trim()) {
            reject(new Error('File appears to be empty'));
            return;
          }
          
          // Try to extract structured data from text
          const lines = text.split('\n').filter(line => line.trim());
          
          resolve({
            type: 'word',
            text,
            lines,
            rawData: text
          });
        })
        .catch((error) => {
          reject(new Error('Failed to parse Word file: ' + error.message));
        });
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
};

// Main file parser function
export const parseFile = async (file) => {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();
  
  console.log('=== FILE PARSER DEBUG ===');
  console.log('Parsing file:', fileName);
  console.log('File type:', fileType);
  console.log('File size:', file.size);
  
  try {
    let result;
    
    if (fileType.includes('spreadsheet') || fileType.includes('excel') || 
        fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      console.log('Detected Excel file, parsing...');
      result = await parseExcelFile(file);
    } else if (fileType === 'text/csv' || fileName.endsWith('.csv')) {
      console.log('Detected CSV file, parsing...');
      result = await parseCSVFile(file);
    } else if (fileType.includes('word') || 
               fileName.endsWith('.docx') || fileName.endsWith('.doc')) {
      console.log('Detected Word file, parsing...');
      result = await parseWordFile(file);
    } else {
      throw new Error('Unsupported file type');
    }
    
    console.log('Parse result:', result);
    console.log('Headers found:', result.headers);
    console.log('Data rows:', result.data?.length);
    
    return result;
  } catch (error) {
    console.error('File parsing error:', error);
    throw new Error(`File parsing failed: ${error.message}`);
  }
};

// Extract vessel data from parsed file
export const extractVesselData = (parsedData) => {
  const { headers, data } = parsedData;
  
  if (!headers || !data) {
    throw new Error('No structured data found in file');
  }
  
      // Map common column names to our form fields
    const fieldMapping = {
      // Vessel identification
      'vessel name': 'vesselName',
      'name': 'vesselName',
      'ship name': 'vesselName',
      'vessel': 'vesselName',
      'ship': 'vesselName',
      'name of vessel': 'vesselName',
      'vessel_name': 'vesselName',
      'vesselname': 'vesselName',
    
    // IMO and identification
    'imo number': 'imoNumber',
    'imo': 'imoNumber',
    'imo no': 'imoNumber',
    'imo no.': 'imoNumber',
    'imo_number': 'imoNumber',
    
          // Vessel type
      'vessel type': 'vesselType',
      'type': 'vesselType',
      'type of vessel': 'vesselType',
      'vessel_type': 'vesselType',
      'vessel category': 'vesselType',
    
          // Company/Owner
      'company': 'companyOwner',
      'owner': 'companyOwner',
      'company/owner': 'companyOwner',
      'company owner': 'companyOwner',
      'company_name': 'companyOwner',
      'owner_name': 'companyOwner',
      'shipping company': 'companyOwner',
      'shipping   company': 'companyOwner',
    
          // Master and Chief Engineer
      'master': 'master',
      'captain': 'master',
      'master name': 'master',
      'master_name': 'master',
      'name of master': 'master',
      'chief engineer': 'chiefEngineer',
      'chief eng': 'chiefEngineer',
      'chief_engineer': 'chiefEngineer',
    
          // Contact
      'contact': 'contactNumber',
      'contact number': 'contactNumber',
      'contact nr': 'contactNumber',
      'phone': 'contactNumber',
      'telephone': 'contactNumber',
      'mobile': 'contactNumber',
      'contact_number': 'contactNumber',
    
    // Tonnage
    'gross tonnage': 'grossTonnage',
    'tonnage': 'grossTonnage',
    'gt': 'grossTonnage',
    'gross_tonnage': 'grossTonnage',
    'net tonnage': 'netTonnage',
    'nt': 'netTonnage',
    'net_tonnage': 'netTonnage',
    
    // Physical characteristics
    'length': 'length',
    'loa': 'length',
    'length overall': 'length',
    'overall length': 'length',
    'length_overall': 'length',
    
    // Construction details
    'year built': 'yearBuilt',
    'built': 'yearBuilt',
    'year': 'yearBuilt',
    'construction year': 'yearBuilt',
    'year_built': 'yearBuilt',
    'place built': 'placeBuilt',
    'place of construction': 'placeBuilt',
    'built at': 'placeBuilt',
    'place_built': 'placeBuilt',
    'builder': 'builder',
    'shipyard': 'builder',
    'constructed by': 'builder',
    
    // Port and flag
    'homeport': 'homeport',
    'home port': 'homeport',
    'port of registry': 'homeport',
    'registry port': 'homeport',
    'home_port': 'homeport',
    'flag state': 'flagState',
    'flag': 'flagState',
    'flag_state': 'flagState',
    'nationality': 'flagState',
    
    // Hull and engines
    'hull material': 'hullMaterial',
    'material': 'hullMaterial',
    'hull_material': 'hullMaterial',
    'number of engines': 'numberOfEngine',
    'engines': 'numberOfEngine',
    'engine count': 'numberOfEngine',
    'number_of_engines': 'numberOfEngine',
    'kilowatt': 'kilowatt',
    'kw': 'kilowatt',
    'power': 'kilowatt',
    'engine power': 'kilowatt',
    
    // Crew
    'authorized crew': 'authorizedCrew',
    'crew': 'authorizedCrew',
    'crew size': 'authorizedCrew',
    'authorized_crew': 'authorizedCrew',
    'passenger accommodation': 'passengerAccommodation',
    'passengers': 'passengerAccommodation',
    'passenger_accommodation': 'passengerAccommodation'
  };
  
  // Normalize headers
  const normalizedHeaders = headers.map(h => h ? h.toString().toLowerCase().trim() : '');
  
  // Find matching columns
  const mappedData = {};
  const foundFields = [];
  
  console.log('Headers found in file:', normalizedHeaders);
  console.log('First row of data:', data[0]);
  
  normalizedHeaders.forEach((header, index) => {
    const mappedField = fieldMapping[header];
    if (mappedField && data.length > 0) {
      const value = data[0][index] || '';
      mappedData[mappedField] = value;
      foundFields.push({ original: header, mapped: mappedField, value: value });
      console.log(`Mapped "${header}" -> "${mappedField}" = "${value}"`);
    }
  });
  
  console.log('Mapped vessel data:', mappedData);
  console.log('Found fields:', foundFields);
  
  return {
    vesselData: mappedData,
    foundFields,
    allData: data,
    headers: normalizedHeaders
  };
};

// Extract crew data from parsed file
export const extractCrewData = (parsedData) => {
  const { headers, data } = parsedData;
  
  if (!headers || !data) {
    throw new Error('No structured data found in file');
  }
  
  // Map common column names to our crew fields
  const fieldMapping = {
    'name': 'name',
    'full name': 'name',
    'officer name': 'name',
    'position': 'position',
    'rank': 'position',
    'certificate number': 'certificateNumber',
    'cert no': 'certificateNumber',
    'certificate': 'certificateNumber',
    'expiry date': 'dateExpiry',
    'expiry': 'dateExpiry',
    'valid until': 'dateExpiry',
    'nationality': 'nationality',
    'country': 'nationality'
  };
  
  // Normalize headers
  const normalizedHeaders = headers.map(h => h ? h.toString().toLowerCase().trim() : '');
  
  // Extract crew members
  const crewMembers = data.map((row, index) => {
    const member = {};
    const foundFields = [];
    
    normalizedHeaders.forEach((header, colIndex) => {
      const mappedField = fieldMapping[header];
      if (mappedField && row[colIndex]) {
        member[mappedField] = row[colIndex];
        foundFields.push({ original: header, mapped: mappedField, value: row[colIndex] });
      }
    });
    
    return {
      id: `crew_${index + 1}`,
      ...member,
      foundFields
    };
  }).filter(member => member.name); // Only include members with names
  
  return {
    crewMembers,
    foundFields: normalizedHeaders,
    totalRows: data.length
  };
};
