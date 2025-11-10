# OCR Implementation Guide

## Overview

This implementation adds comprehensive OCR (Optical Character Recognition) and data extraction capabilities to the GuardianWaves application. The system can process various maritime documents including vessel certificates, crew lists, and vessel information sheets.

## Features

### 🔍 OCR Processing
- **Google Cloud Vision API** integration for high-accuracy text extraction
- **Tesseract.js fallback** for client-side OCR when API is unavailable
- Support for PDF, JPG, PNG, and other image formats
- Automatic file validation and size limits

### 📊 Data Extraction
- **Vessel Information** extraction (name, IMO, tonnage, dimensions, etc.)
- **Certificate Data** extraction (type, dates, issuing authority, etc.)
- **Crew Information** extraction (names, positions, certificates, etc.)
- **Smart Pattern Matching** with maritime-specific terminology

### 🚀 Enhanced Upload Flow
- **Real-time Progress** indicators during upload and OCR processing
- **Data Preview** showing extracted information before form population
- **Automatic Form Population** across all vessel form steps
- **Fallback Processing** for structured files (Excel, CSV, Word)

## File Structure

```
src/
├── services/
│   ├── ocrService.js              # OCR processing service
│   ├── dataExtractionService.js   # Data extraction and parsing
│   └── enhancedUploadService.js   # Enhanced upload with OCR
├── config/
│   └── ocrConfig.js              # OCR configuration and setup
├── components/
│   ├── FileUploadModal.js        # Updated upload modal with OCR
│   └── OCRTestComponent.js       # Testing component
└── styles/
    └── upload-progress.css       # Progress indicators and data preview
```

## Setup Instructions

### 1. Google Cloud Vision API Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the Vision API:
   - Navigate to "APIs & Services" > "Library"
   - Search for "Vision API" and enable it
4. Create credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "API Key"
   - Copy the generated API key
5. Set up environment variable:
   - Create a `.env` file in your project root
   - Add: `REACT_APP_GOOGLE_CLOUD_API_KEY=your_api_key_here`
   - Or update `src/config/ocrConfig.js` directly

### 2. Install Dependencies

The implementation uses these packages (add to package.json if not already present):

```json
{
  "dependencies": {
    "tesseract.js": "^4.1.1"
  }
}
```

Install with:
```bash
npm install tesseract.js
```

### 3. Configuration

Update `src/config/ocrConfig.js` with your settings:

```javascript
export const ocrConfig = {
  apiKey: 'YOUR_GOOGLE_CLOUD_API_KEY_HERE',
  settings: {
    enabled: true,
    enableFallback: true,
    maxFileSize: 10 * 1024 * 1024, // 10MB
    supportedTypes: ['application/pdf', 'image/jpeg', 'image/png']
  }
};
```

## Usage

### Basic Upload with OCR

The enhanced upload modal automatically processes files with OCR:

1. **Upload File**: Select PDF, image, or structured file
2. **OCR Processing**: Text is extracted using Google Cloud Vision or Tesseract.js
3. **Data Extraction**: Maritime data is parsed and categorized
4. **Form Population**: Vessel forms are automatically populated

### Testing OCR Functionality

Use the `OCRTestComponent` to test OCR with sample documents:

```jsx
import OCRTestComponent from './components/OCRTestComponent';

// Add to your app for testing
<OCRTestComponent />
```

### Programmatic Usage

```javascript
import enhancedUploadService from './services/enhancedUploadService';

// Upload with OCR
const result = await enhancedUploadService.uploadWithOCR(file, {
  documentType: 'vessel', // or 'certificate', 'crew', 'auto'
  enableOCR: true,
  extractData: true,
  onProgress: (progress, message) => console.log(progress, message)
});

console.log('Extracted data:', result.extractedData);
```

## Data Extraction Patterns

### Vessel Information
- Vessel name, IMO number, call sign
- Tonnage (gross/net), dimensions, year built
- Flag state, homeport, hull material
- Engine details, crew capacity

### Certificate Data
- Certificate type and number
- Issue and expiry dates
- Issuing authority (MARINA, Coast Guard, etc.)
- Validity periods

### Crew Information
- Officer names and positions
- Certificate numbers and expiry dates
- Nationality and qualifications

## Error Handling

The system includes comprehensive error handling:

- **API Failures**: Automatic fallback to Tesseract.js
- **Invalid Files**: Clear error messages and validation
- **Processing Errors**: Graceful degradation with manual entry options
- **Network Issues**: Retry mechanisms and timeout handling

## Performance Considerations

- **File Size Limits**: 10MB maximum for OCR processing
- **Processing Time**: Google Cloud Vision is faster than Tesseract.js
- **Caching**: OCR results are cached during the session
- **Progressive Loading**: Real-time progress indicators

## Troubleshooting

### Common Issues

1. **"OCR processing failed"**
   - Check Google Cloud API key configuration
   - Verify file format is supported
   - Check file size limits

2. **"No data extracted"**
   - Ensure document contains readable text
   - Check if document type is maritime-related
   - Try with a different file format

3. **"API key not configured"**
   - Set up Google Cloud Vision API
   - Update configuration file
   - Restart development server

### Debug Mode

Enable debug logging by adding to your browser console:
```javascript
localStorage.setItem('debug', 'ocr,extraction');
```

## Future Enhancements

- **Machine Learning**: Custom models for maritime document recognition
- **Batch Processing**: Multiple file upload and processing
- **Advanced Parsing**: More sophisticated data extraction patterns
- **Integration**: Direct database storage of extracted data
- **Validation**: Cross-reference extracted data with maritime databases

## Support

For issues or questions:
1. Check the browser console for error messages
2. Verify API key configuration
3. Test with the OCRTestComponent
4. Review the extracted text for accuracy

## License

This OCR implementation is part of the GuardianWaves application and follows the same licensing terms.
