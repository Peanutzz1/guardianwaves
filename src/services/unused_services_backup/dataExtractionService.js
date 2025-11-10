// Maritime Document Data Extraction Service
// Parses OCR text to extract vessel, certificate, and crew information

class DataExtractionService {
  constructor() {
    this.vesselPatterns = {
      // Vessel identification
      vesselName: [
        /(?:vessel\s+name|name\s+of\s+vessel|ship\s+name|vessel|ship)[\s:]*([^\n\r]+)/i,
        /(?:vessel\s+name|name\s+of\s+vessel|ship\s+name)[\s:]*([^\n\r]+)/i
      ],
      imoNumber: [
        /(?:imo\s+number|imo\s+no\.?|imo)[\s:]*(\d{7})/i,
        /(\d{7})/ // 7-digit IMO number pattern
      ],
      callSign: [
        /(?:call\s+sign|call\s+signal)[\s:]*([A-Z0-9]+)/i
      ],

      // Vessel particulars
      vesselType: [
        /(?:type\s+of\s+vessel|vessel\s+type|type)[\s:]*([^\n\r]+)/i,
        /(?:motor\s+vessel|mv|landing\s+craft|tug|barge|tanker|passenger|cargo)/i
      ],
      grossTonnage: [
        /(?:gross\s+tonnage|gt)[\s:]*(\d+(?:\.\d+)?)/i,
        /(?:tonnage)[\s:]*(\d+(?:\.\d+)?)/i
      ],
      netTonnage: [
        /(?:net\s+tonnage|nt)[\s:]*(\d+(?:\.\d+)?)/i
      ],
      length: [
        /(?:length|loa|length\s+overall)[\s:]*(\d+(?:\.\d+)?)\s*(?:m|meters?|ft|feet)/i
      ],
      breadth: [
        /(?:breadth|beam)[\s:]*(\d+(?:\.\d+)?)\s*(?:m|meters?|ft|feet)/i
      ],
      depth: [
        /(?:depth|moulded\s+depth)[\s:]*(\d+(?:\.\d+)?)\s*(?:m|meters?|ft|feet)/i
      ],

      // Construction details
      yearBuilt: [
        /(?:year\s+built|built|construction\s+year)[\s:]*(\d{4})/i,
        /(?:built\s+in)[\s:]*(\d{4})/i
      ],
      placeBuilt: [
        /(?:place\s+of\s+construction|place\s+built|built\s+at|constructed\s+at)[\s:]*([^\n\r]+)/i
      ],
      builder: [
        /(?:builder|shipyard|constructed\s+by)[\s:]*([^\n\r]+)/i
      ],

      // Registration details
      homeport: [
        /(?:home\s+port|port\s+of\s+registry|registry\s+port)[\s:]*([^\n\r]+)/i
      ],
      flagState: [
        /(?:flag\s+state|flag|nationality)[\s:]*([^\n\r]+)/i
      ],
      hullMaterial: [
        /(?:hull\s+material|material)[\s:]*([^\n\r]+)/i
      ],

      // Engine details
      numberOfEngines: [
        /(?:number\s+of\s+engines?|engines?)[\s:]*(\d+)/i
      ],
      enginePower: [
        /(?:engine\s+power|power|kilowatt|kw)[\s:]*(\d+(?:\.\d+)?)\s*(?:kw|kilowatt|hp|horsepower)/i
      ],

      // Crew details
      authorizedCrew: [
        /(?:authorized\s+crew|crew\s+size|crew)[\s:]*(\d+)/i
      ],
      passengerCapacity: [
        /(?:passenger\s+accommodation|passengers?)[\s:]*(\d+)/i
      ],

      // Personnel
      master: [
        /(?:master|captain|name\s+of\s+master)[\s:]*([^\n\r]+)/i
      ],
      chiefEngineer: [
        /(?:chief\s+engineer|chief\s+eng)[\s:]*([^\n\r]+)/i
      ],

      // Contact information
      contactNumber: [
        /(?:contact\s+number|phone|telephone|mobile)[\s:]*([^\n\r]+)/i
      ],
      companyOwner: [
        /(?:company|owner|shipping\s+company)[\s:]*([^\n\r]+)/i
      ]
    };

    this.certificatePatterns = {
      certificateType: [
        /(?:certificate\s+type|type\s+of\s+certificate)[\s:]*([^\n\r]+)/i,
        /(?:safety\s+management\s+certificate|smc|international\s+ship\s+security|certificate\s+of\s+compliance)/i
      ],
      certificateNumber: [
        /(?:certificate\s+number|cert\s+no|certificate\s+no)[\s:]*([A-Z0-9\-]+)/i,
        /(?:no\.?)[\s:]*([A-Z0-9\-]+)/i
      ],
      dateIssued: [
        /(?:date\s+issued|issued\s+on|issued\s+date)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
        /(?:issued)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
      ],
      expiryDate: [
        /(?:expiry\s+date|expires\s+on|valid\s+until|expiry)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i,
        /(?:valid\s+until)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
      ],
      issuingAuthority: [
        /(?:issuing\s+authority|issued\s+by|authority)[\s:]*([^\n\r]+)/i,
        /(?:marina|coast\s+guard|imo|classification\s+society)/i
      ]
    };

    this.crewPatterns = {
      name: [
        /(?:name|full\s+name|officer\s+name)[\s:]*([^\n\r]+)/i
      ],
      position: [
        /(?:position|rank|designation)[\s:]*([^\n\r]+)/i
      ],
      certificateNumber: [
        /(?:certificate\s+number|cert\s+no)[\s:]*([A-Z0-9\-]+)/i
      ],
      expiryDate: [
        /(?:expiry\s+date|expires|valid\s+until)[\s:]*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i
      ],
      nationality: [
        /(?:nationality|country)[\s:]*([^\n\r]+)/i
      ]
    };
  }

  // Extract vessel information from OCR text
  extractVesselData(text) {
    console.log('Extracting vessel data from text...');
    const vesselData = {};

    Object.keys(this.vesselPatterns).forEach(field => {
      const patterns = this.vesselPatterns[field];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          vesselData[field] = match[1] ? match[1].trim() : match[0].trim();
          console.log(`Found ${field}:`, vesselData[field]);
          break;
        }
      }
    });

    return vesselData;
  }

  // Extract certificate information from OCR text
  extractCertificateData(text) {
    console.log('Extracting certificate data from text...');
    const certificateData = {};

    Object.keys(this.certificatePatterns).forEach(field => {
      const patterns = this.certificatePatterns[field];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          certificateData[field] = match[1] ? match[1].trim() : match[0].trim();
          console.log(`Found ${field}:`, certificateData[field]);
          break;
        }
      }
    });

    // Normalize dates
    if (certificateData.dateIssued) {
      certificateData.dateIssued = this.normalizeDate(certificateData.dateIssued);
    }
    if (certificateData.expiryDate) {
      certificateData.expiryDate = this.normalizeDate(certificateData.expiryDate);
    }

    return certificateData;
  }

  // Extract crew information from OCR text
  extractCrewData(text) {
    console.log('Extracting crew data from text...');
    
    // Split text into potential crew member sections
    const crewSections = this.splitIntoCrewSections(text);
    const crewMembers = [];

    crewSections.forEach((section, index) => {
      const member = { id: `crew_${index + 1}` };
      
      Object.keys(this.crewPatterns).forEach(field => {
        const patterns = this.crewPatterns[field];
        for (const pattern of patterns) {
          const match = section.match(pattern);
          if (match) {
            member[field] = match[1] ? match[1].trim() : match[0].trim();
            break;
          }
        }
      });

      // Only include if we found at least a name
      if (member.name) {
        if (member.expiryDate) {
          member.expiryDate = this.normalizeDate(member.expiryDate);
        }
        crewMembers.push(member);
      }
    });

    return crewMembers;
  }

  // Split text into potential crew member sections
  splitIntoCrewSections(text) {
    // Look for common crew section delimiters
    const delimiters = [
      /(?:crew\s+member|officer|personnel)/i,
      /(?:name\s*:)/i,
      /(?:position\s*:)/i
    ];

    let sections = [text];
    
    delimiters.forEach(delimiter => {
      const newSections = [];
      sections.forEach(section => {
        const parts = section.split(delimiter);
        newSections.push(...parts.filter(part => part.trim().length > 10));
      });
      sections = newSections;
    });

    return sections.slice(0, 20); // Limit to 20 potential crew members
  }

  // Normalize date format to YYYY-MM-DD
  normalizeDate(dateString) {
    if (!dateString) return null;
    
    // Handle different date formats
    const formats = [
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/, // MM/DD/YYYY or DD/MM/YYYY
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})/, // MM/DD/YY or DD/MM/YY
    ];

    for (const format of formats) {
      const match = dateString.match(format);
      if (match) {
        let [, part1, part2, year] = match;
        
        // Convert 2-digit year to 4-digit
        if (year.length === 2) {
          year = parseInt(year) > 50 ? `19${year}` : `20${year}`;
        }

        // Assume MM/DD/YYYY format for now (can be improved with more context)
        const month = part1.padStart(2, '0');
        const day = part2.padStart(2, '0');
        
        return `${year}-${month}-${day}`;
      }
    }

    return dateString; // Return original if no format matched
  }

  // Main extraction method that determines document type and extracts accordingly
  async extractDocumentData(text, documentType = 'auto') {
    console.log('Starting document data extraction...');
    console.log('Document type:', documentType);
    console.log('Text length:', text.length);

    const result = {
      success: true,
      documentType: documentType,
      vesselData: {},
      certificateData: {},
      crewData: [],
      rawText: text
    };

    try {
      // Auto-detect document type if not specified
      if (documentType === 'auto') {
        documentType = this.detectDocumentType(text);
        result.documentType = documentType;
      }

      // Extract data based on document type
      switch (documentType) {
        case 'vessel':
          result.vesselData = this.extractVesselData(text);
          break;
        case 'certificate':
          result.certificateData = this.extractCertificateData(text);
          break;
        case 'crew':
          result.crewData = this.extractCrewData(text);
          break;
        case 'mixed':
        default:
          result.vesselData = this.extractVesselData(text);
          result.certificateData = this.extractCertificateData(text);
          result.crewData = this.extractCrewData(text);
          break;
      }

      console.log('Extraction completed:', result);
      return result;

    } catch (error) {
      console.error('Data extraction error:', error);
      return {
        success: false,
        error: error.message,
        documentType: documentType,
        vesselData: {},
        certificateData: {},
        crewData: [],
        rawText: text
      };
    }
  }

  // Detect document type based on content
  detectDocumentType(text) {
    const lowerText = text.toLowerCase();
    
    if (lowerText.includes('certificate') || lowerText.includes('safety management')) {
      return 'certificate';
    }
    
    if (lowerText.includes('crew') || lowerText.includes('officer') || lowerText.includes('personnel')) {
      return 'crew';
    }
    
    if (lowerText.includes('vessel') || lowerText.includes('ship') || lowerText.includes('imo')) {
      return 'vessel';
    }
    
    return 'mixed'; // Default to mixed extraction
  }
}

export default new DataExtractionService();
