/**
 * Data Normalization Service
 * Cleans and normalizes data from Excel parsing for form integration
 */
import { SHIPPING_COMPANIES } from '../models/ShippingCompanies';
class DataNormalizationService {
  constructor() {
    this.vesselTypes = [
      'CARGO VESSEL',
      'PASSENGER VESSEL',
      'TANKER',
      'CONTAINER VESSEL',
      'BULK CARRIER',
      'FISHING VESSEL',
      'TUG BOAT',
      'BARGE',
      'YACHT',
      'CRUISE SHIP',
      'FERRY',
      'OFFSHORE VESSEL'
    ];

    this.licenseTypes = [
      '3rd Mate',
      '2nd Mate',
      '1st Mate',
      'Master',
      'Marine Diesel Mechanic 1',
      'Marine Diesel Mechanic 2',
      'Chief Engineer',
      '2nd Engineer',
      '3rd Engineer',
      'Electrician',
      'Cook',
      'Steward',
      'Able Seaman',
      'Ordinary Seaman',
      'Bosun',
      'Carpenter'
    ];

    this.certificateTypes = [
      'BAY AND RIVER LICENSE',
      'CARGO SECURING MANUAL COMPLIANCE CERTIFICATE',
      'CARGO SHIP SAFETY CERTIFICATE',
      'CARGO SHIP SAFETY CONSTRUCTION CERTIFICATE',
      'CARGO SHIP SAFETY EQUIPMENT CERTIFICATE',
      'CERTIFICATE OF ACCREDITATION',
      'CERTIFICATE OF PUBLIC CONVENIENCE',
      'CERTIFICATE OF COMPLIANCE',
      'CIVIL LIABILITY FOR OIL POLLUTION CERTIFICATE',
      'CLASSIFICATION CERTIFICATE',
      'COASTWISE LICENSE',
      'DOCUMENT OF COMPLIANCE',
      'EXEMPTION CERTIFICATE',
      'FISHING VESSEL SAFETY CERTIFICATE',
      'INTERIM SAFETY MANAGEMENT CERTIFICATE',
      'LOADLINE CERTIFICATE',
      'MINIMUM SAFE MANNING CERTIFICATE',
      'NATIONAL SHIP SECURITY CERTIFICATE',
      'OIL POLLUTION PREVENTION CERTIFICATE OF COMPLIANCE',
      'PASSENGER SHIP SAFETY CERTIFICATE',
      'PASSENGER INSURANCE COVER',
      'PLEASURE YACHT LICENSE',
      'PROVISIONAL AUTHORITY',
      'RIDER',
      'SAFETY MANAGEMENT CERTIFICATE',
      'SEAWAGE POLLUTION PREVENTION CERTIFICATE',
      'SHIP STATION LICENSE',
      'SPECIAL PERMIT',
      'TOURISM ACCREDITATION CERTIFICATE',
      'CERTIFICATE OF PHILIPPINE REGISTRY',
      'International Load Line Certificate',
      'International Tonnage Certificate',
      'Radio Safety Certificate',
      'Crew List',
      'Maritime Labour Certificate',
      'International Oil Pollution Prevention Certificate',
      'International Sewage Pollution Prevention Certificate',
      'International Air Pollution Prevention Certificate'
    ];
  }

  /**
   * Normalize all parsed data for form integration
   * @param {Object} mappedData - Mapped data from header mapping service
   * @returns {Object} Normalized data ready for form
   */
  normalizeAllData(mappedData) {
    const normalizedData = {
      vesselInformation: this.normalizeVesselInformation(mappedData.vesselInformation || {}),
      generalParticulars: this.normalizeGeneralParticulars(mappedData.generalParticulars || {}),
      manningRequirements: this.normalizeManningRequirements(mappedData.manningRequirements || {}),
      certificates: this.normalizeCertificates(mappedData.certificates || []),
      officersCrew: this.normalizeOfficersCrew(mappedData.officersCrew || []),
      competencyCertificates: this.normalizeCompetencyCertificates(mappedData.competencyCertificates || [])
    };

    // Map certificates to specific form fields for NO EXPIRY certificates
    const noExpiryMapping = this.mapNoExpiryCertificates(normalizedData.certificates);
    normalizedData.noExpiryCertificates = noExpiryMapping;

    return normalizedData;
  }

  /**
   * Normalize vessel information data
   * @param {Object} vesselInfo - Vessel information data
   * @returns {Object} Normalized vessel information
   */
  normalizeVesselInformation(vesselInfo) {
    const normalized = {};

    // Vessel Name
    if (vesselInfo.vesselName) {
      normalized.vesselName = this.normalizeVesselName(vesselInfo.vesselName);
    }

    // IMO Number
    if (vesselInfo.imoNumber) {
      normalized.imoNumber = this.normalizeIMONumber(vesselInfo.imoNumber);
    }

    // Company Owner
    if (vesselInfo.companyOwner) {
      console.log(`🔍 Normalizing company owner: "${vesselInfo.companyOwner}"`);
      normalized.companyOwner = this.normalizeCompanyName(vesselInfo.companyOwner);
      console.log(`✅ Normalized company owner: "${normalized.companyOwner}"`);
    }

    // Contact Number
    if (vesselInfo.contactNumber) {
      normalized.contactNumber = this.normalizePhoneNumber(vesselInfo.contactNumber);
    }

    // Vessel Type
    if (vesselInfo.vesselType) {
      normalized.vesselType = this.normalizeVesselType(vesselInfo.vesselType);
    }

    // Master
    if (vesselInfo.master) {
      normalized.master = this.normalizePersonName(vesselInfo.master);
    }

    // Chief Engineer
    if (vesselInfo.chiefEngineer) {
      normalized.chiefEngineer = this.normalizePersonName(vesselInfo.chiefEngineer);
    }

    return normalized;
  }

  /**
   * Normalize general particulars data
   * @param {Object} particulars - General particulars data
   * @returns {Object} Normalized general particulars
   */
  normalizeGeneralParticulars(particulars) {
    const normalized = {};

    // Type of Ship
    if (particulars.typeOfShip) {
      normalized.typeOfShip = this.normalizeVesselType(particulars.typeOfShip);
    }

    // Gross Tonnage
    if (particulars.grossTonnage) {
      normalized.grossTonnage = this.normalizeTonnage(particulars.grossTonnage);
    }

    // Net Tonnage
    if (particulars.netTonnage) {
      normalized.netTonnage = this.normalizeTonnage(particulars.netTonnage);
    }

    // Place Built
    if (particulars.placeBuilt) {
      normalized.placeBuilt = this.normalizePlaceName(particulars.placeBuilt);
    }

    // Year Built
    if (particulars.yearBuilt) {
      normalized.yearBuilt = this.normalizeYear(particulars.yearBuilt);
    }

    // Builder
    if (particulars.builder) {
      normalized.builder = this.normalizeCompanyName(particulars.builder);
    }

    // Length
    if (particulars.length) {
      normalized.length = this.normalizeLength(particulars.length);
    }

    // Homeport
    if (particulars.homeport) {
      normalized.homeport = this.normalizePlaceName(particulars.homeport);
    }

    // Hull Material
    if (particulars.hullMaterial) {
      normalized.hullMaterial = this.normalizeHullMaterial(particulars.hullMaterial);
    }

    // Number of Engine
    if (particulars.numberOfEngine) {
      normalized.numberOfEngine = this.normalizeEngineCount(particulars.numberOfEngine);
    }

    // Kilowatt
    if (particulars.kilowatt) {
      normalized.kilowatt = this.normalizeKilowatt(particulars.kilowatt);
    }

    return normalized;
  }

  /**
   * Normalize manning requirements data
   * @param {Object} manning - Manning requirements data
   * @returns {Object} Normalized manning requirements
   */
  normalizeManningRequirements(manning) {
    const normalized = {
      deck: [],
      engine: [],
      pssc: {}
    };

    // Normalize deck requirements
    if (manning.deck && Array.isArray(manning.deck)) {
      normalized.deck = manning.deck.map(req => this.normalizeManningRequirement(req));
    }

    // Normalize engine requirements
    if (manning.engine && Array.isArray(manning.engine)) {
      normalized.engine = manning.engine.map(req => this.normalizeManningRequirement(req));
    }

    // Normalize PSSC data
    if (manning.pssc && typeof manning.pssc === 'object') {
      normalized.pssc = {
        passengerAccommodation: manning.pssc.passengerAccommodation || '',
        authorizedCrew: parseInt(manning.pssc.authorizedCrew) || 0,
        others: parseInt(manning.pssc.others) || 0,
        total: parseInt(manning.pssc.total) || 0
      };
      console.log('🔍 Normalized PSSC data:', normalized.pssc);
    }

    return normalized;
  }

  /**
   * Normalize individual manning requirement
   * @param {Object} requirement - Manning requirement object
   * @returns {Object} Normalized manning requirement
   */
  normalizeManningRequirement(requirement) {
    const normalized = {};

    if (requirement.position) {
      normalized.position = this.normalizePosition(requirement.position);
    }

    if (requirement.license) {
      normalized.license = this.normalizeLicense(requirement.license);
    }

    if (requirement.number) {
      normalized.number = this.normalizeNumber(requirement.number);
    }

    return normalized;
  }

  /**
   * Normalize certificates data
   * @param {Array} certificates - Certificates array
   * @returns {Array} Normalized certificates array
   */
  normalizeCertificates(certificates) {
    if (!Array.isArray(certificates)) return [];

    return certificates.map(cert => this.normalizeCertificate(cert));
  }

  /**
   * Normalize individual certificate
   * @param {Object} certificate - Certificate object
   * @returns {Object} Normalized certificate
   */
  normalizeCertificate(certificate) {
    const normalized = {};

    if (certificate.certificateType) {
      normalized.certificateType = this.normalizeCertificateType(certificate.certificateType);
    }

    if (certificate.dateIssued) {
      normalized.dateIssued = this.normalizeDate(certificate.dateIssued);
    }

    if (certificate.dateExpiration) {
      normalized.dateExpiration = this.normalizeDate(certificate.dateExpiration);
    }

    if (certificate.remarks) {
      normalized.remarks = this.normalizeText(certificate.remarks);
    }

    if (certificate.status) {
      normalized.status = this.normalizeStatus(certificate.status);
    }

    return normalized;
  }

  /**
   * Normalize officers & crew data
   * @param {Array} officersCrew - Officers & crew array
   * @returns {Array} Normalized officers & crew array
   */
  normalizeOfficersCrew(officersCrew) {
    if (!Array.isArray(officersCrew)) return [];

    return officersCrew.map(member => this.normalizeOfficerCrew(member));
  }

  /**
   * Normalize individual officer/crew member
   * @param {Object} member - Officer/crew member object
   * @returns {Object} Normalized officer/crew member
   */
  normalizeOfficerCrew(member) {
    const normalized = {};

    if (member.name) {
      normalized.name = this.normalizePersonName(member.name);
    }

    if (member.position) {
      normalized.position = this.normalizePosition(member.position);
    }

    // Map the expiration date field from Excel extraction
    if (member.seafarerID_expiration) {
      normalized.seafarerIdExpiry = this.normalizeDate(member.seafarerID_expiration);
      normalized.licenseExpiry = this.normalizeDate(member.seafarerID_expiration); // Also map to licenseExpiry for compatibility
    }

    if (member.competencyCertificates) {
      normalized.competencyCertificates = this.normalizeText(member.competencyCertificates);
    }

    if (member.licenseType) {
      normalized.licenseType = this.normalizeLicense(member.licenseType);
    }

    if (member.licenseExpiration) {
      normalized.licenseExpiration = this.normalizeDate(member.licenseExpiration);
    }

    return normalized;
  }

  // Individual normalization methods

  normalizeVesselName(name) {
    if (!name) return '';
    return name.toString().trim().toUpperCase();
  }

  normalizeIMONumber(imo) {
    if (!imo) return '';
    const cleaned = imo.toString().replace(/\D/g, ''); // Remove non-digits
    return cleaned.length === 7 ? cleaned : imo.toString().trim();
  }

  normalizeCompanyName(company) {
    if (!company) return '';
    
    const cleanedCompany = company.toString().trim();
    const normalizedCompany = this.capitalizeWords(cleanedCompany);
    
    // Try to find a matching shipping company from our predefined list
    const matchedCompany = this.findMatchingShippingCompany(normalizedCompany);
    
    // Return the matched company name if found, otherwise return the normalized input
    return matchedCompany || normalizedCompany;
  }

  /**
   * Find matching shipping company using fuzzy matching
   * @param {string} inputCompany - The company name from the uploaded file
   * @returns {string|null} - The matching company name from SHIPPING_COMPANIES or null
   */
  findMatchingShippingCompany(inputCompany) {
    if (!inputCompany) return null;
    
    const input = inputCompany.toUpperCase().trim();
    
    // First, try exact match
    const exactMatch = SHIPPING_COMPANIES.find(company => 
      company.name.toUpperCase() === input
    );
    if (exactMatch) {
      console.log(`✅ Exact match found: ${input} -> ${exactMatch.name}`);
      return exactMatch.name;
    }
    
    // Try partial match (contains)
    const partialMatch = SHIPPING_COMPANIES.find(company => {
      const companyName = company.name.toUpperCase();
      return companyName.includes(input) || input.includes(companyName);
    });
    if (partialMatch) {
      console.log(`✅ Partial match found: ${input} -> ${partialMatch.name}`);
      return partialMatch.name;
    }
    
    // Try fuzzy matching for common variations
    const fuzzyMatch = SHIPPING_COMPANIES.find(company => {
      const companyName = company.name.toUpperCase();
      
      // Remove common suffixes/prefixes and compare
      const normalizedInput = input
        .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|LINES|SHIPPING|CO)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      
      const normalizedCompany = companyName
        .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|LINES|SHIPPING|CO)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      
      return normalizedInput === normalizedCompany;
    });
    
    if (fuzzyMatch) {
      console.log(`✅ Fuzzy match found: ${input} -> ${fuzzyMatch.name}`);
      return fuzzyMatch.name;
    }
    
    // Try word-based matching (at least 2 words match)
    const wordMatch = SHIPPING_COMPANIES.find(company => {
      const inputWords = input.split(/\s+/).filter(word => word.length > 2);
      const companyWords = company.name.toUpperCase().split(/\s+/).filter(word => word.length > 2);
      
      if (inputWords.length < 2 || companyWords.length < 2) return false;
      
      const matchingWords = inputWords.filter(word => 
        companyWords.some(companyWord => 
          companyWord.includes(word) || word.includes(companyWord)
        )
      );
      
      return matchingWords.length >= 2;
    });
    
    if (wordMatch) {
      console.log(`✅ Word match found: ${input} -> ${wordMatch.name}`);
      return wordMatch.name;
    }
    
    console.log(`❌ No match found for company: ${input}`);
    return null;
  }

  normalizePhoneNumber(phone) {
    if (!phone) return '';
    const cleaned = phone.toString().replace(/\D/g, ''); // Remove non-digits
    
    let formatted = '+63';
    if (cleaned.startsWith('63') && cleaned.length === 12) {
      // Already has 63 prefix (12 digits total: 63 + 10 digits)
      const numberPart = cleaned.slice(2);
      formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
    } else if (cleaned.startsWith('63') && cleaned.length === 13) {
      // Has 63 prefix but 13 digits total (63 + 11 digits) - invalid
      return phone.toString().trim();
    } else if (cleaned.length === 10 && cleaned.startsWith('9')) {
      // 10 digits starting with 9 (without +63 prefix)
      formatted += ` ${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6)}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
      // 11 digits starting with 0 (local format)
      const numberPart = cleaned.slice(1); // Remove leading 0
      formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
    } else {
      // Return original if can't format properly
      return phone.toString().trim();
    }
    
    return formatted;
  }

  normalizeVesselType(type) {
    if (!type) return '';
    const upperType = type.toString().trim().toUpperCase();
    return this.vesselTypes.find(t => t === upperType) || upperType;
  }

  normalizePersonName(name) {
    if (!name) return '';
    return this.capitalizeWords(name.toString().trim());
  }

  normalizeTonnage(tonnage) {
    if (!tonnage) return '';
    const num = parseFloat(tonnage.toString().replace(/[^\d.]/g, ''));
    return isNaN(num) ? tonnage.toString().trim() : num.toString();
  }

  normalizePlaceName(place) {
    if (!place) return '';
    return this.capitalizeWords(place.toString().trim());
  }

  normalizeYear(year) {
    if (!year) return '';
    const num = parseInt(year.toString().replace(/\D/g, ''));
    return isNaN(num) ? year.toString().trim() : num.toString();
  }

  normalizeLength(length) {
    if (!length) return '';
    const num = parseFloat(length.toString().replace(/[^\d.]/g, ''));
    return isNaN(num) ? length.toString().trim() : `${num} meters`;
  }

  normalizeHullMaterial(material) {
    if (!material) return '';
    const materials = ['STEEL', 'ALUMINUM', 'WOOD', 'FIBERGLASS', 'COMPOSITE'];
    const upperMaterial = material.toString().trim().toUpperCase();
    return materials.find(m => m === upperMaterial) || upperMaterial;
  }

  normalizeEngineCount(count) {
    if (!count) return '';
    const num = parseInt(count.toString().replace(/\D/g, ''));
    return isNaN(num) ? count.toString().trim() : num.toString();
  }

  normalizeKilowatt(kilowatt) {
    if (!kilowatt) return '';
    const num = parseFloat(kilowatt.toString().replace(/[^\d.]/g, ''));
    return isNaN(num) ? kilowatt.toString().trim() : num.toString();
  }

  normalizePosition(position) {
    if (!position) return '';
    return this.capitalizeWords(position.toString().trim());
  }

  normalizeLicense(license) {
    if (!license) return '';
    const upperLicense = license.toString().trim().toUpperCase();
    return this.licenseTypes.find(l => l.toUpperCase() === upperLicense) || upperLicense;
  }

  normalizeNumber(number) {
    if (!number) return '';
    const num = parseInt(number.toString().replace(/\D/g, ''));
    return isNaN(num) ? number.toString().trim() : num.toString();
  }

  normalizeCertificateType(type) {
    if (!type) return '';
    const upperType = type.toString().trim().toUpperCase();
    return this.certificateTypes.find(t => t.toUpperCase() === upperType) || upperType;
  }

  normalizeDate(date) {
    if (!date) return '';
    
    try {
      const dateObj = new Date(date.toString().trim());
      if (isNaN(dateObj.getTime())) return date.toString().trim();
      
      return dateObj.toISOString().split('T')[0]; // Return YYYY-MM-DD format
    } catch (error) {
      return date.toString().trim();
    }
  }

  normalizeText(text) {
    if (!text) return '';
    return text.toString().trim();
  }

  normalizeStatus(status) {
    if (!status) return '';
    const upperStatus = status.toString().trim().toUpperCase();
    const validStatuses = ['VALID', 'EXPIRED', 'PENDING', 'INVALID', 'NO EXPIRY', 'WITH EXPIRY'];
    return validStatuses.find(s => s === upperStatus) || upperStatus;
  }

  /**
   * Capitalize words in a string
   * @param {string} str - String to capitalize
   * @returns {string} Capitalized string
   */
  capitalizeWords(str) {
    return str.toString().trim()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  /**
   * Normalize competency certificates data
   * @param {Array} competencyCerts - Competency certificates data
   * @returns {Array} Normalized competency certificates
   */
  normalizeCompetencyCertificates(competencyCerts) {
    if (!Array.isArray(competencyCerts)) {
      return [];
    }

    return competencyCerts.map((cert, index) => {
      const normalized = {
        id: cert.id || index + 1,
        name: this.normalizeText(cert.name || ''),
        position: this.normalizeText(cert.position || ''),
        dateExpiry: this.normalizeDate(cert.dateExpiry || ''),
        days: cert.days || 0,
        months: cert.months || 0,
        years: cert.years || 0,
        daysClass: cert.daysClass || 'zero',
        monthsClass: cert.monthsClass || 'zero',
        yearsClass: cert.yearsClass || 'zero',
        status: cert.status || 'NOT SET'
      };

      return normalized;
    });
  }

  /**
   * Get normalization statistics
   * @param {Object} normalizedData - Normalized data
   * @returns {Object} Normalization statistics
   */
  getNormalizationStats(normalizedData) {
    const stats = {
      vesselInformationFields: Object.keys(normalizedData.vesselInformation || {}).length,
      generalParticularsFields: Object.keys(normalizedData.generalParticulars || {}).length,
      manningRequirementsCount: (normalizedData.manningRequirements?.deck?.length || 0) + (normalizedData.manningRequirements?.engine?.length || 0),
      certificatesCount: normalizedData.certificates?.length || 0,
      officersCrewCount: normalizedData.officersCrew?.length || 0,
      competencyCertificatesCount: normalizedData.competencyCertificates?.length || 0,
      totalFields: 0
    };

    stats.totalFields = stats.vesselInformationFields + stats.generalParticularsFields + 
                       stats.manningRequirementsCount + stats.certificatesCount + stats.officersCrewCount + stats.competencyCertificatesCount;

    return stats;
  }

  /**
   * Map NO EXPIRY certificates to specific form fields
   * @param {Array} certificates - Array of normalized certificates
   * @returns {Object} Mapped certificate data for form fields
   */
  mapNoExpiryCertificates(certificates) {
    console.log('🔍 Mapping NO EXPIRY certificates to form fields...');
    
    const mapping = {
      philippineRegistryDate: '',
      ownershipDate: '',
      tonnageDate: ''
    };

    if (!Array.isArray(certificates)) {
      console.log('⚠️ No certificates array found');
      return mapping;
    }

    // Filter only NO EXPIRY certificates
    const noExpiryCerts = certificates.filter(cert => {
      const isNoExpiryCategory = cert.category === 'NO_EXPIRY';
      const isNoExpiryType = cert.certificateType && (
        cert.certificateType.toUpperCase().includes('PHILIPPINE REGISTRY') ||
        cert.certificateType.toUpperCase().includes('OWNERSHIP') ||
        cert.certificateType.toUpperCase().includes('TONNAGE MEASUREMENT')
      );
      
      console.log(`🔍 Certificate ${cert.certificateType}: category=${cert.category}, isNoExpiryCategory=${isNoExpiryCategory}, isNoExpiryType=${isNoExpiryType}`);
      
      return isNoExpiryCategory || isNoExpiryType;
    });

    console.log(`🔍 Found ${noExpiryCerts.length} NO EXPIRY certificates:`, noExpiryCerts);

    noExpiryCerts.forEach(cert => {
      if (!cert.certificateType || !cert.dateIssued) return;

      const certType = cert.certificateType.toUpperCase();
      const dateIssued = this.normalizeDate(cert.dateIssued);

      console.log(`🔍 Processing NO EXPIRY certificate: ${certType} with date: ${dateIssued}`);

      if (certType.includes('PHILIPPINE REGISTRY')) {
        mapping.philippineRegistryDate = dateIssued;
        console.log(`✅ Mapped PHILIPPINE REGISTRY to philippineRegistryDate: ${dateIssued}`);
      } else if (certType.includes('OWNERSHIP')) {
        mapping.ownershipDate = dateIssued;
        console.log(`✅ Mapped OWNERSHIP to ownershipDate: ${dateIssued}`);
      } else if (certType.includes('TONNAGE MEASUREMENT')) {
        mapping.tonnageDate = dateIssued;
        console.log(`✅ Mapped TONNAGE MEASUREMENT to tonnageDate: ${dateIssued}`);
      }
    });

    console.log('✅ NO EXPIRY certificate mapping completed:', mapping);
    return mapping;
  }
}

// Export singleton instance
export default new DataNormalizationService();
