/**
 * AI Configuration for Document Processing
 */

export const aiConfig = {
  // OpenAI Configuration
  openai: {
    apiKey: process.env.REACT_APP_OPENAI_API_KEY || '',
    baseURL: 'https://api.openai.com/v1',
    model: 'gpt-4',
    temperature: 0.1,
    maxTokens: 2000
  },

  // Google Cloud Vision API Configuration
  googleVision: {
    apiKey: process.env.REACT_APP_GOOGLE_VISION_API_KEY || '',
    baseURL: 'https://vision.googleapis.com/v1/images:annotate'
  },

  // Processing Configuration
  processing: {
    enableAI: true,
    enableTemplates: true,
    enableFallback: true,
    confidenceThreshold: 60, // Minimum confidence score to accept AI results
    maxProcessingTime: 30000, // 30 seconds
    retryAttempts: 2
  },

  // Document Types
  documentTypes: {
    vessel: 'vessel',
    crew: 'crew',
    certificate: 'certificate',
    mixed: 'mixed',
    auto: 'auto'
  },

  // Field Mapping
  fieldMapping: {
    vessel: {
      'NAME OF VESSEL': 'vesselName',
      'VESSEL NAME': 'vesselName',
      'SHIP NAME': 'vesselName',
      'IMO NUMBER': 'imoNumber',
      'IMO': 'imoNumber',
      'CALL SIGN': 'callSign',
      'TYPE': 'vesselType',
      'VESSEL TYPE': 'vesselType',
      'FLAG STATE': 'flagState',
      'FLAG': 'flagState',
      'PORT OF REGISTRY': 'portOfRegistry',
      'HOMEPORT': 'homeport',
      'YEAR BUILT': 'yearBuilt',
      'PLACE BUILT': 'placeBuilt',
      'BUILDER': 'builder',
      'HULL MATERIAL': 'hullMaterial',
      'LENGTH': 'length',
      'BREADTH': 'breadth',
      'DEPTH': 'depth',
      'GROSS TONNAGE': 'grossTonnage',
      'NET TONNAGE': 'netTonnage',
      'DEADWEIGHT': 'deadweight',
      'NUMBER OF ENGINE': 'numberOfEngine',
      'KILOWATT': 'kilowatt',
      'AUTHORIZED CREW': 'authorizedCrew',
      'PASSENGER ACCOMMODATION': 'passengerAccommodation'
    },
    crew: {
      'NAME': 'name',
      'FULL NAME': 'name',
      'POSITION': 'position',
      'RANK': 'position',
      'NATIONALITY': 'nationality',
      'LICENSE NUMBER': 'licenseNumber',
      'EXPIRY DATE': 'expiryDate'
    },
    master: {
      'MASTER': 'name',
      'CAPTAIN': 'name',
      'NAME OF MASTER': 'name',
      'CONTACT': 'contactNumber',
      'PHONE': 'contactNumber'
    }
  },

  // Vessel Type Mapping
  vesselTypeMapping: {
    'LCT': 'Landing Craft Transport',
    'MV': 'Motor Vessel',
    'MTUG': 'Motor Tug',
    'BARGE': 'Barge',
    'MTKR': 'Motor Tanker',
    'TUG': 'Tug',
    'FERRY': 'Ferry',
    'CARGO': 'Cargo Ship',
    'TANKER': 'Tanker',
    'CONTAINER': 'Container Ship',
    'BULK': 'Bulk Carrier'
  },

  // Certificate Types
  certificateTypes: [
    'Safety Management Certificate',
    'International Load Line Certificate',
    'Cargo Ship Safety Construction Certificate',
    'Cargo Ship Safety Equipment Certificate',
    'Cargo Ship Safety Radio Certificate',
    'Cargo Ship Safety Certificate',
    'International Oil Pollution Prevention Certificate',
    'International Sewage Pollution Prevention Certificate',
    'Air Pollution Prevention Certificate'
  ]
};

export default aiConfig;
