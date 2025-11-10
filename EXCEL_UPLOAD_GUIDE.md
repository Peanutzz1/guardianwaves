# Excel Upload and Auto-Fill Functionality

## Overview

The Guardian Waves application now supports comprehensive Excel file upload and auto-fill functionality. Users can upload Excel files containing vessel data, and the system will automatically parse, map, and populate the vessel form with the extracted information.

## Features

### 🔄 Complete Excel Processing Pipeline
- **File Validation**: Supports .xlsx, .xls, and .csv files up to 10MB
- **Multi-Sheet Parsing**: Automatically processes all sheets in the Excel file
- **Smart Sheet Detection**: Identifies vessel information, general particulars, manning requirements, certificates, and officers & crew data
- **Header Mapping**: Converts messy Excel headers to clean form keys
- **Data Normalization**: Cleans and formats data for optimal form integration
- **Real-time Preview**: Shows extracted data before upload

### 📊 Supported Data Types

#### 1. Vessel Information
- Vessel Name, IMO Number, Company/Owner
- Contact Number, Vessel Type
- Master, Chief Engineer

#### 2. General Particulars
- Type of Ship, Gross/Net Tonnage
- Place Built, Year Built, Builder
- Length, Homeport, Hull Material
- Number of Engines

#### 3. Manning Requirements
- Deck Department positions and licenses
- Engine Department positions and licenses
- Required personnel counts

#### 4. Certificates
- Certificate types and numbers
- Issue and expiration dates
- Issuing authorities and status

#### 5. Officers & Crew
- Names, positions, and qualifications
- License types and expiration dates
- Competency certificates

## How It Works

### 1. File Upload Process
```
User selects Excel file → File validation → Excel parsing → Header mapping → Data normalization → Preview → Auto-fill form
```

### 2. Header Mapping System
The system includes comprehensive header mapping to handle various Excel formats:

```javascript
// Example mappings
"Vessel Name" → "vesselName"
"IMO Number" → "imoNumber"
"Company/Owner" → "companyOwner"
"Contact No." → "contactNumber"
```

### 3. Data Processing Flow
1. **Parse**: Extract data from all Excel sheets
2. **Map**: Convert headers to standardized form keys
3. **Normalize**: Clean and format data values
4. **Preview**: Show extracted data to user
5. **Auto-fill**: Populate vessel form with processed data

## Usage Instructions

### For Users

1. **Upload File**
   - Click "Upload" button on Dashboard
   - Drag and drop Excel file or click to browse
   - Supported formats: .xlsx, .xls, .csv

2. **Review Preview**
   - System automatically processes the file
   - Review extracted data in the preview panel
   - Check processing statistics and data counts

3. **Auto-Fill Form**
   - Click "Upload File" to proceed
   - Navigate to vessel form (auto-filled with data)
   - Review and edit data as needed
   - Submit when ready

### For Developers

#### Services Architecture

```javascript
// Main processing service
excelProcessingService.processExcelFile(file)

// Individual services
excelParserService.parseExcelFile(file)
headerMappingService.mapAllData(parsedData)
dataNormalizationService.normalizeAllData(mappedData)
```

#### Key Components

- **ExcelParserService**: Handles XLSX parsing and sheet extraction
- **HeaderMappingService**: Maps messy headers to clean form keys
- **DataNormalizationService**: Cleans and formats data
- **ExcelProcessingService**: Orchestrates the complete pipeline
- **FileUploadModal**: UI for file upload and preview
- **VesselForm**: Auto-fill integration

## Configuration

### Header Mappings
Edit `src/services/headerMappingService.js` to add new header mappings:

```javascript
const headerMaps = {
  vesselInformation: {
    'Your Custom Header': 'formFieldName',
    // ... more mappings
  }
}
```

### Data Normalization
Customize data cleaning in `src/services/dataNormalizationService.js`:

```javascript
normalizeVesselName(name) {
  // Custom normalization logic
  return name.toString().trim().toUpperCase();
}
```

## Error Handling

The system includes comprehensive error handling:

- **File Validation**: Size, type, and structure validation
- **Processing Errors**: Graceful handling of parsing failures
- **Data Validation**: Checks for required fields and data quality
- **User Feedback**: Clear error messages and suggestions

## Performance Considerations

- **File Size Limit**: 10MB maximum
- **Processing Time**: Typically 1-3 seconds for standard files
- **Memory Usage**: Optimized for large Excel files
- **Browser Compatibility**: Works in all modern browsers

## Testing

### Test Files
Create Excel files with the following structure:

1. **Vessel Information Sheet**
   - Headers: Vessel Name, IMO Number, Company/Owner, etc.
   - Data: Sample vessel information

2. **General Particulars Sheet**
   - Headers: Gross Tonnage, Net Tonnage, Year Built, etc.
   - Data: Technical specifications

3. **Manning Requirements Sheet**
   - Headers: Position, License, Number
   - Data: Crew requirements

4. **Certificates Sheet**
   - Headers: Certificate Type, Date Issued, Date Expiration, etc.
   - Data: Certificate information

5. **Officers & Crew Sheet**
   - Headers: Name, Position, License Type, etc.
   - Data: Personnel information

### Testing Checklist
- [ ] Upload valid Excel file
- [ ] Verify data extraction
- [ ] Check header mapping
- [ ] Confirm data normalization
- [ ] Test auto-fill functionality
- [ ] Validate form submission

## Troubleshooting

### Common Issues

1. **File Not Processing**
   - Check file format (.xlsx, .xls, .csv)
   - Verify file size (< 10MB)
   - Ensure file is not corrupted

2. **Data Not Mapping**
   - Check header names match expected format
   - Review mapping rules in headerMappingService
   - Verify data is in correct sheets

3. **Form Not Auto-Filling**
   - Check browser console for errors
   - Verify sessionStorage data
   - Ensure form fields match mapped data

### Debug Mode
Enable debug logging by opening browser console to see detailed processing information.

## Future Enhancements

- **Template Validation**: Validate Excel structure against templates
- **Batch Processing**: Support multiple file uploads
- **Data Export**: Export processed data back to Excel
- **Advanced Mapping**: AI-powered header detection
- **Real-time Validation**: Live data validation during upload

## Support

For technical support or feature requests, please contact the development team or create an issue in the project repository.
