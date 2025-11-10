import excelParserService from './excelParserService';
import headerMappingService from './headerMappingService';
import dataNormalizationService from './dataNormalizationService';

/**
 * Unified Excel Processing Service
 * Combines parsing, mapping, and normalization for complete Excel processing
 */
class ExcelProcessingService {
  constructor() {
    this.parser = excelParserService;
    this.mapper = headerMappingService;
    this.normalizer = dataNormalizationService;
  }

  /**
   * Process Excel file completely - parse, map, and normalize
   * @param {File} file - Excel file to process
   * @returns {Promise<Object>} Complete processing result
   */
  async processExcelFile(file) {
    try {
      console.log('🚀 Starting complete Excel processing for:', file.name);

      // Step 1: Validate file
      const validation = this.parser.getFileValidationInfo(file);
      if (!validation.isValid) {
        throw new Error(validation.message);
      }

      // Step 2: Parse Excel file
      console.log('📊 Step 1: Parsing Excel file...');
      const parsedData = await this.parser.parseExcelFile(file);
      
      // Step 3: Map headers to clean keys
      console.log('🗺️ Step 2: Mapping headers to clean keys...');
      const mappedData = this.mapper.mapAllData(parsedData);
      
      // Step 4: Normalize data for form integration
      console.log('✨ Step 3: Normalizing data...');
      const normalizedData = this.normalizer.normalizeAllData(mappedData);

      // Step 5: Generate processing statistics
      const mappingStats = this.mapper.getMappingStats(mappedData);
      const normalizationStats = this.normalizer.getNormalizationStats(normalizedData);

      const result = {
        success: true,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        processedAt: new Date().toISOString(),
        
        // Original parsed data
        parsedData: parsedData,
        
        // Mapped data
        mappedData: mappedData,
        
        // Final normalized data ready for form
        normalizedData: normalizedData,
        
        // Statistics
        statistics: {
          mapping: mappingStats,
          normalization: normalizationStats,
          sheetsProcessed: Object.keys(parsedData.sheets || {}).length,
          totalDataPoints: mappingStats.totalMappedFields
        },
        
        // Processing metadata
        processing: {
          steps: [
            { step: 1, name: 'File Validation', status: 'completed' },
            { step: 2, name: 'Excel Parsing', status: 'completed' },
            { step: 3, name: 'Header Mapping', status: 'completed' },
            { step: 4, name: 'Data Normalization', status: 'completed' }
          ],
          duration: Date.now() - Date.now(), // Will be calculated properly
          errors: []
        }
      };

      console.log('✅ Excel processing completed successfully');
      console.log('📈 Processing statistics:', result.statistics);
      
      return result;

    } catch (error) {
      console.error('❌ Excel processing failed:', error);
      
      return {
        success: false,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        processedAt: new Date().toISOString(),
        error: error.message,
        normalizedData: null,
        statistics: null
      };
    }
  }

  /**
   * Process Excel file and return data ready for VesselForm
   * @param {File} file - Excel file to process
   * @returns {Promise<Object>} Form-ready data
   */
  async processForVesselForm(file) {
    try {
      const result = await this.processExcelFile(file);
      
      if (!result.success) {
        throw new Error(result.error);
      }

      // Convert normalized data to VesselForm format
      const formData = this.convertToVesselFormFormat(result.normalizedData);
      
      return {
        success: true,
        formData: formData,
        originalData: result.normalizedData,
        statistics: result.statistics,
        fileName: result.fileName,
        processedAt: result.processedAt
      };

    } catch (error) {
      console.error('❌ Failed to process for VesselForm:', error);
      return {
        success: false,
        error: error.message,
        formData: null
      };
    }
  }

  /**
   * Convert normalized data to VesselForm format
   * @param {Object} normalizedData - Normalized data
   * @returns {Object} VesselForm compatible data
   */
  convertToVesselFormFormat(normalizedData) {
    console.log('🔄 Converting normalized data to form format...');
    console.log('📊 Normalized data:', normalizedData);
    console.log('🔍 Manning requirements in normalized data:', normalizedData.manningRequirements);
    
    const formData = {};

            // Vessel Information - map to exact form field names
            if (normalizedData.vesselInformation) {
              const vesselInfo = normalizedData.vesselInformation;
              console.log('🚢 Vessel information:', vesselInfo);
              
              if (vesselInfo.vesselName) formData.vesselName = vesselInfo.vesselName;
              if (vesselInfo.imoNumber) formData.imoNumber = vesselInfo.imoNumber;
              if (vesselInfo.companyOwner) formData.companyOwner = vesselInfo.companyOwner;
              if (vesselInfo.contactNumber) formData.contactNumber = vesselInfo.contactNumber;
              if (vesselInfo.vesselType) formData.vesselType = vesselInfo.vesselType; // This will be "CARGO VESSEL"
              if (vesselInfo.master) formData.master = vesselInfo.master;
              if (vesselInfo.chiefEngineer) formData.chiefEngineer = vesselInfo.chiefEngineer;
            }

    // General Particulars - map to exact form field names
    if (normalizedData.generalParticulars) {
      const particulars = normalizedData.generalParticulars;
      console.log('🔍 General particulars before mapping:', particulars);
      console.log('🔍 Kilowatt in particulars:', particulars.kilowatt);
      
      // Map typeOfShip from general particulars to the form's typeOfShip field
      if (particulars.typeOfShip) {
        formData.typeOfShip = particulars.typeOfShip;
      }
      if (particulars.grossTonnage) formData.grossTonnage = particulars.grossTonnage;
      if (particulars.netTonnage) formData.netTonnage = particulars.netTonnage;
      if (particulars.placeBuilt) formData.placeBuilt = particulars.placeBuilt;
      if (particulars.yearBuilt) formData.yearBuilt = particulars.yearBuilt;
      if (particulars.builder) formData.builder = particulars.builder;
      if (particulars.length) formData.length = particulars.length;
      if (particulars.homeport) formData.homeport = particulars.homeport;
      if (particulars.hullMaterial) formData.hullMaterial = particulars.hullMaterial;
      if (particulars.numberOfEngine) formData.numberOfEngine = particulars.numberOfEngine;
      if (particulars.kilowatt) {
        formData.kilowatt = particulars.kilowatt;
        console.log('🔍 Set kilowatt in formData:', formData.kilowatt);
      } else {
        console.log('🔍 No kilowatt in particulars');
      }
    }

    // Manning Requirements - convert to form format
    if (normalizedData.manningRequirements) {
      const manning = normalizedData.manningRequirements;
      console.log('👥 Processing manning requirements:', manning);
      
      // Initialize dynamic arrays
      formData.deckDepartment = [];
      formData.engineDepartment = [];
      
      // Deck Department - process all entries including dynamic ones
      if (manning.deck && manning.deck.length > 0) {
        console.log('🚢 Processing deck department entries:', manning.deck);
        
        // Handle static entries first
        const masterReq = manning.deck.find(req => 
          req.position && req.position.toLowerCase().includes('master')
        );
        if (masterReq) {
          formData.masterLicense = (masterReq.license || '').toUpperCase();
          formData.masterNumber = masterReq.number || 1;
          console.log(`✅ Mapped MASTER: ${masterReq.license} - ${masterReq.number}`);
        }

        const chiefOfficerReq = manning.deck.find(req => 
          req.position && req.position.toLowerCase().includes('chief officer')
        );
        if (chiefOfficerReq) {
          formData.chiefOfficerLicense = (chiefOfficerReq.license || '').toUpperCase();
          formData.chiefOfficerNumber = chiefOfficerReq.number || 1;
          console.log(`✅ Mapped CHIEF OFFICER: ${chiefOfficerReq.license} - ${chiefOfficerReq.number}`);
        }

        const deckRatingsReq = manning.deck.find(req => 
          req.position && req.position.toLowerCase().includes('rating')
        );
        if (deckRatingsReq) {
          formData.deckRatingsNumber = deckRatingsReq.number || 3;
          console.log(`✅ Mapped DECK RATINGS: ${deckRatingsReq.number}`);
        }

        // Add dynamic deck entries (like DECK OFFICER) - only non-static positions
        manning.deck.forEach((req, index) => {
          if (req.position && 
              !req.position.toLowerCase().includes('master') && 
              !req.position.toLowerCase().includes('chief officer') && 
              !req.position.toLowerCase().includes('rating') &&
              !req.position.toLowerCase().includes('total')) {
            formData.deckDepartment.push({
              id: `deck-${Date.now()}-${index}`,
              position: req.position,
              license: req.license || '',
              number: req.number || 1
            });
            console.log(`✅ Added dynamic deck entry: ${req.position} - ${req.license} - ${req.number}`);
          } else {
            console.log(`❌ Skipped deck entry: ${req.position} (filtered out)`);
          }
        });
      }

      // Engine Department - process all entries including dynamic ones
      if (manning.engine && manning.engine.length > 0) {
        console.log('⚙️ Processing engine department entries:', manning.engine);
        
        // Handle static entries first
        const chiefEngineerReq = manning.engine.find(req => 
          req.position && req.position.toLowerCase().includes('chief engine')
        );
        if (chiefEngineerReq) {
          formData.chiefEngineOfficerLicense = (chiefEngineerReq.license || '').toUpperCase();
          formData.chiefEngineOfficerNumber = chiefEngineerReq.number || 1;
          console.log(`✅ Mapped CHIEF ENGINE OFFICER: ${chiefEngineerReq.license} - ${chiefEngineerReq.number}`);
          console.log(`🔍 Set formData.chiefEngineOfficerLicense = "${formData.chiefEngineOfficerLicense}"`);
        } else {
          console.log(`❌ CHIEF ENGINE OFFICER not found in engine requirements`);
        }

        const engineOfficerReq = manning.engine.find(req => 
          req.position && req.position.toLowerCase() === 'engine officer'
        );
        if (engineOfficerReq) {
          formData.engineOfficerLicense = (engineOfficerReq.license || '').toUpperCase();
          formData.engineOfficerNumber = engineOfficerReq.number || 1;
          console.log(`✅ Mapped ENGINE OFFICER: ${engineOfficerReq.license} - ${engineOfficerReq.number}`);
          console.log(`🔍 Set formData.engineOfficerLicense = "${formData.engineOfficerLicense}"`);
        } else {
          console.log(`❌ ENGINE OFFICER not found in engine requirements`);
        }

        const engineRatingsReq = manning.engine.find(req => 
          req.position && req.position.toLowerCase().includes('rating')
        );
        if (engineRatingsReq) {
          formData.engineRatingsNumber = engineRatingsReq.number || 3;
          console.log(`✅ Mapped ENGINE RATINGS: ${engineRatingsReq.number}`);
        }

        // Add dynamic engine entries (exclude static ones)
        manning.engine.forEach((req, index) => {
          if (req.position && 
              !req.position.toLowerCase().includes('chief engine') && 
              req.position.toLowerCase() !== 'engine officer' && 
              !req.position.toLowerCase().includes('rating') &&
              !req.position.toLowerCase().includes('total')) {
            formData.engineDepartment.push({
              id: `engine-${Date.now()}-${index}`,
              position: req.position,
              license: req.license || '',
              number: req.number || 1
            });
            console.log(`✅ Added dynamic engine entry: ${req.position} - ${req.license} - ${req.number}`);
          } else {
            console.log(`❌ Skipped engine entry: ${req.position} (filtered out)`);
          }
        });
      }

      // PSSC Data
      console.log('🔍 Checking PSSC data in manning:', manning.pssc);
      console.log('🔍 PSSC data type:', typeof manning.pssc);
      console.log('🔍 PSSC data keys:', manning.pssc ? Object.keys(manning.pssc) : 'N/A');
      if (manning.pssc) {
        console.log('👥 Processing PSSC data:', manning.pssc);
        if (manning.pssc.passengerAccommodation) {
          formData.passengerAccommodation = manning.pssc.passengerAccommodation;
          console.log(`✅ Mapped PSSC Passenger: ${manning.pssc.passengerAccommodation}`);
        }
        if (manning.pssc.authorizedCrew) {
          formData.authorizedCrew = manning.pssc.authorizedCrew;
          console.log(`✅ Mapped PSSC Authorized Crew: ${manning.pssc.authorizedCrew}`);
        }
        if (manning.pssc.others) {
          formData.othersNumber = manning.pssc.others;
          console.log(`✅ Mapped PSSC Others: ${manning.pssc.others}`);
        }
        if (manning.pssc.total) {
          formData.totalPersonsOnboard = manning.pssc.total;
          console.log(`✅ Mapped PSSC Total: ${manning.pssc.total}`);
        }
      } else {
        console.log('❌ No PSSC data found in manning requirements');
      }
    }

    // NO EXPIRY Certificates - map to specific form fields
    if (normalizedData.noExpiryCertificates) {
      console.log('🔍 Applying NO EXPIRY certificate mapping:', normalizedData.noExpiryCertificates);
      const noExpiryCerts = normalizedData.noExpiryCertificates;
      
      if (noExpiryCerts.philippineRegistryDate) {
        formData.philippineRegistryDate = noExpiryCerts.philippineRegistryDate;
        console.log(`✅ Mapped Philippine Registry Date: ${noExpiryCerts.philippineRegistryDate}`);
      }
      if (noExpiryCerts.ownershipDate) {
        formData.ownershipDate = noExpiryCerts.ownershipDate;
        console.log(`✅ Mapped Ownership Date: ${noExpiryCerts.ownershipDate}`);
      }
      if (noExpiryCerts.tonnageDate) {
        formData.tonnageDate = noExpiryCerts.tonnageDate;
        console.log(`✅ Mapped Tonnage Date: ${noExpiryCerts.tonnageDate}`);
      }
    }

    // WITH EXPIRY Certificates - create dynamic certificate cards
    if (normalizedData.certificates && normalizedData.certificates.length > 0) {
      console.log('🔍 Processing WITH EXPIRY certificates for dynamic cards...');
      const withExpiryCerts = normalizedData.certificates.filter(cert => {
        // Only process certificates that have expiration dates
        if (!cert.dateExpiration || cert.dateExpiration.trim() === '') {
          return false;
        }
        
        // Filter out NO EXPIRY certificates
        if (cert.category === 'NO_EXPIRY') {
          return false;
        }
        
        // Filter out certificates that are clearly NO EXPIRY types
        if (cert.certificateType && (
          cert.certificateType.toUpperCase().includes('PHILIPPINE REGISTRY') || 
          cert.certificateType.toUpperCase().includes('OWNERSHIP') || 
          cert.certificateType.toUpperCase().includes('TONNAGE MEASUREMENT')
        )) {
          return false;
        }
        
        return true;
      });
      
      console.log(`🔍 Found ${withExpiryCerts.length} WITH EXPIRY certificates:`, withExpiryCerts);
      
      if (withExpiryCerts.length > 0) {
        formData.expiryCertificates = withExpiryCerts.map((cert, index) => {
          const certificate = {
            id: index + 1,
            certificateType: cert.certificateType || '',
            dateIssued: cert.dateIssued || '',
            dateExpiry: cert.dateExpiration || '',
            days: 0,
            months: 0,
            years: 0,
            daysClass: 'zero',
            monthsClass: 'zero',
            yearsClass: 'zero',
            status: 'NOT SET'
          };
          
          // Calculate expiry status if we have expiration date
          if (cert.dateExpiration) {
            const expiryDate = new Date(cert.dateExpiration);
            const today = new Date();
            
            // Reset time to start of day for accurate calculation (like Excel)
            today.setHours(0, 0, 0, 0);
            expiryDate.setHours(0, 0, 0, 0);
            
            const timeDiff = expiryDate.getTime() - today.getTime();
            const daysDiff = Math.round(timeDiff / (1000 * 3600 * 24)); // Use Math.round instead of Math.ceil
            const monthsDiff = Math.floor(daysDiff / 30);
            const yearsDiff = Math.floor(daysDiff / 365);
            
            certificate.days = daysDiff;
            certificate.months = monthsDiff;
            certificate.years = yearsDiff;
            
            // Set status based on expiry
            if (daysDiff > 0) {
              certificate.status = 'VALID';
              certificate.daysClass = daysDiff > 30 ? 'positive' : 'warning';
              certificate.monthsClass = monthsDiff > 0 ? 'positive' : 'warning';
              certificate.yearsClass = yearsDiff > 0 ? 'positive' : 'warning';
            } else {
              certificate.status = 'EXPIRED';
              certificate.daysClass = 'negative';
              certificate.monthsClass = 'negative';
              certificate.yearsClass = 'negative';
            }
            
            console.log(`✅ Calculated expiry for ${cert.certificateType}: ${daysDiff} days, ${monthsDiff} months, ${yearsDiff} years (${certificate.status})`);
          }
          
          console.log(`✅ Created certificate card ${index + 1}: ${cert.certificateType}`);
          return certificate;
        });
        
        console.log(`✅ Created ${formData.expiryCertificates.length} WITH EXPIRY certificate cards`);
      }
    }

    // Certificates - convert to form format
    if (normalizedData.certificates && normalizedData.certificates.length > 0) {
      const certs = normalizedData.certificates;
      
      // Map specific certificates to form fields
      const smcCert = certs.find(cert => 
        cert.certificateType && cert.certificateType.toLowerCase().includes('safety management')
      );
      if (smcCert) {
        formData.smcNumber = smcCert.certificateType || '';
        formData.smcIssueDate = smcCert.dateIssued || '';
        formData.smcExpiryDate = smcCert.dateExpiration || '';
        formData.smcIssuingAuthority = smcCert.remarks || '';
      }

      const docCert = certs.find(cert => 
        cert.certificateType && cert.certificateType.toLowerCase().includes('document of compliance')
      );
      if (docCert) {
        formData.docNumber = docCert.certificateType || '';
        formData.docIssueDate = docCert.dateIssued || '';
        formData.docExpiryDate = docCert.dateExpiration || '';
        formData.docIssuingAuthority = docCert.remarks || '';
      }

      // Add more certificate mappings as needed
    }

    // Officers & Crew - create dynamic officer cards
    if (normalizedData.officersCrew && normalizedData.officersCrew.length > 0) {
      console.log('👨‍✈️ Processing officers & crew for dynamic cards...');
      console.log(`🔍 Found ${normalizedData.officersCrew.length} officers/crew members:`, normalizedData.officersCrew);
      
      // Deduplicate officers by name and position to avoid duplicates
      const uniqueOfficers = [];
      const seenOfficers = new Set();
      
      normalizedData.officersCrew.forEach(member => {
        const key = `${member.name}_${member.position}`.toLowerCase();
        if (!seenOfficers.has(key)) {
          seenOfficers.add(key);
          uniqueOfficers.push(member);
        } else {
          console.log(`⚠️ Skipping duplicate officer: ${member.name} (${member.position})`);
        }
      });
      
      console.log(`🔍 After deduplication: ${uniqueOfficers.length} unique officers/crew members`);
      
      formData.officersCrew = uniqueOfficers.map((member, index) => {
        // Map Excel position abbreviations to form dropdown values
        const positionMapping = {
          'CAPTAIN': 'MASTER',
          'C/M': 'CHIEF OFFICER',
          '2/M': '2ND OFFICER',
          '3/M': '3RD OFFICER',
          'C/E': 'CHIEF ENGINEER',
          '2/E': '2ND MARINE ENGINEER',
          '3/E': '3RD MARINE ENGINEER',
          '4/E': '4TH MARINE ENGINEER',
          'AB': 'ABLE SEAMAN',
          'OILER': 'OILER',
          'EC': 'ENGINE CADET',
          'CRANE OPTR': 'CRANE OPERATOR',
          'BOSUN': 'BOSUN',
          'OS': 'ORDINARY SEAMAN',
          'RADIO': 'RADIO OPERATOR',
          'COOK': 'CHIEF COOK'
        };
        
        const mappedPosition = positionMapping[member.position?.toUpperCase()] || member.position || '';
        
        // Debug the member data
        console.log(`🔍 Processing officer ${index + 1}: ${member.name}`, {
          name: member.name,
          position: member.position,
          seafarerIdExpiry: member.seafarerIdExpiry,
          licenseType: member.licenseType,
          licenseExpiry: member.licenseExpiry,
          competencyCertificates: member.competencyCertificates
        });
        
        const officer = {
          id: index + 1,
          name: member.name || '',
          position: mappedPosition,
          seafarerIdExpiry: member.seafarerIdExpiry || member.licenseExpiry || '',
          competencyCertificates: member.competencyCertificates || '',
          licenseType: member.licenseType || '',
          licenseExpiry: member.licenseExpiry || member.seafarerIdExpiry || '',
          dateExpiry: member.licenseExpiry || member.seafarerIdExpiry || '', // For the new format
          days: 0,
          months: 0,
          years: 0,
          daysClass: 'zero',
          monthsClass: 'zero',
          yearsClass: 'zero',
          status: 'NOT SET'
        };
        
        console.log(`✅ Created officer with license data:`, {
          name: officer.name,
          licenseType: officer.licenseType,
          licenseExpiry: officer.licenseExpiry
        });
        
        // Additional debugging for license data
        if (officer.licenseType) {
          console.log(`🎯 LICENSE FOUND for ${officer.name}: ${officer.licenseType} (${officer.licenseExpiry})`);
        } else {
          console.log(`⚠️ NO LICENSE for ${officer.name}`);
        }
        
        // Calculate expiry status if we have expiration date
        if (officer.dateExpiry) {
          const expiryDate = new Date(officer.dateExpiry);
          const today = new Date();
          
          // Reset time to start of day for accurate calculation (like Excel)
          today.setHours(0, 0, 0, 0);
          expiryDate.setHours(0, 0, 0, 0);
          
          const timeDiff = expiryDate.getTime() - today.getTime();
          const daysDiff = Math.round(timeDiff / (1000 * 3600 * 24));
          const monthsDiff = Math.floor(daysDiff / 30);
          const yearsDiff = Math.floor(daysDiff / 365);
          
          officer.days = daysDiff;
          officer.months = monthsDiff;
          officer.years = yearsDiff;
          
          // Set status based on expiry
          if (daysDiff > 0) {
            officer.status = 'VALID';
            officer.daysClass = daysDiff > 30 ? 'positive' : 'warning';
            officer.monthsClass = monthsDiff > 0 ? 'positive' : 'warning';
            officer.yearsClass = yearsDiff > 0 ? 'positive' : 'warning';
          } else {
            officer.status = 'EXPIRED';
            officer.daysClass = 'negative';
            officer.monthsClass = 'negative';
            officer.yearsClass = 'negative';
          }
          
          console.log(`✅ Calculated expiry for ${member.name}: ${daysDiff} days, ${monthsDiff} months, ${yearsDiff} years (${officer.status})`);
        }
        
        console.log(`✅ Created officer card ${index + 1}: ${member.name} (${member.position})`);
        return officer;
      });
      
      console.log(`✅ Created ${formData.officersCrew.length} officer/crew cards`);
    }

    // Process competency certificates
    if (normalizedData.competencyCertificates && normalizedData.competencyCertificates.length > 0) {
      console.log(`🔍 Processing ${normalizedData.competencyCertificates.length} competency certificates...`);
      
      formData.competencyCertificates = normalizedData.competencyCertificates.map((cert, index) => {
        // Map Excel position abbreviations to form dropdown values
        const positionMapping = {
          'CAPTAIN': 'MASTER',
          'C/M': 'CHIEF OFFICER',
          '2/M': '2ND OFFICER',
          '3/M': '3RD OFFICER',
          'C/E': 'CHIEF ENGINEER',
          '2/E': '2ND MARINE ENGINEER',
          '3/E': '3RD MARINE ENGINEER',
          '4/E': '4TH MARINE ENGINEER',
          'AB': 'ABLE SEAMAN',
          'OILER': 'OILER',
          'BOSUN': 'BOSUN',
          'OS': 'ORDINARY SEAMAN',
          'EC': 'RADIO OPERATOR',
          'CRANE OPTR': 'CRANE OPERATOR',
          'CRANE OPERATOR': 'CRANE OPERATOR',
          'DECK CADET': 'DECK CADET',
          'ENGINE CADET': 'ENGINE CADET'
        };
        
        const mappedPosition = positionMapping[cert.position] || cert.position || '';
        
        const competencyCert = {
          id: cert.id || index + 1,
          name: cert.name || '',
          position: mappedPosition,
          dateExpiry: cert.dateExpiry || '',
          days: cert.days || 0,
          months: cert.months || 0,
          years: cert.years || 0,
          daysClass: cert.daysClass || 'zero',
          monthsClass: cert.monthsClass || 'zero',
          yearsClass: cert.yearsClass || 'zero',
          status: cert.status || 'NOT SET'
        };
        
        // Calculate expiry status if we have expiration date
        if (competencyCert.dateExpiry) {
          const expiryDate = new Date(competencyCert.dateExpiry);
          const today = new Date();
          
          // Reset time to start of day for accurate calculation
          today.setHours(0, 0, 0, 0);
          expiryDate.setHours(0, 0, 0, 0);
          
          const timeDiff = expiryDate.getTime() - today.getTime();
          const daysDiff = Math.round(timeDiff / (1000 * 3600 * 24));
          const monthsDiff = Math.floor(daysDiff / 30);
          const yearsDiff = Math.floor(daysDiff / 365);
          
          competencyCert.days = daysDiff;
          competencyCert.months = monthsDiff;
          competencyCert.years = yearsDiff;
          
          // Set status based on expiry
          if (daysDiff > 0) {
            competencyCert.status = 'VALID';
            competencyCert.daysClass = daysDiff > 30 ? 'positive' : 'warning';
            competencyCert.monthsClass = monthsDiff > 0 ? 'positive' : 'warning';
            competencyCert.yearsClass = yearsDiff > 0 ? 'positive' : 'warning';
          } else {
            competencyCert.status = 'EXPIRED';
            competencyCert.daysClass = 'negative';
            competencyCert.monthsClass = 'negative';
            competencyCert.yearsClass = 'negative';
          }
          
          console.log(`✅ Calculated expiry for competency cert ${competencyCert.name}: ${daysDiff} days, ${monthsDiff} months, ${yearsDiff} years (${competencyCert.status})`);
        }
        
        console.log(`✅ Created competency certificate ${index + 1}: ${competencyCert.name} (${competencyCert.position})`);
        return competencyCert;
      });
      
      console.log(`✅ Created ${formData.competencyCertificates.length} competency certificate cards`);
    }

    // Process licenses from officersCrew data
    if (formData.officersCrew && formData.officersCrew.length > 0) {
      console.log(`🔍 Processing licenses from officers/crew data...`);
      
      // Filter officers who have license data
      const officersWithLicenses = formData.officersCrew.filter(officer => 
        officer.licenseType && officer.licenseType.trim() !== ''
      );
      
      console.log(`🔍 Found ${officersWithLicenses.length} officers with licenses:`, officersWithLicenses.map(o => `${o.name}: ${o.licenseType}`));
      
      if (officersWithLicenses.length > 0) {
        // Create competencyLicenses array from officers with licenses
        formData.competencyLicenses = officersWithLicenses.map((officer, index) => {
          const license = {
            id: index + 1,
            licenseType: (officer.licenseType || '').toUpperCase(), // Ensure consistent case
            name: officer.name || '',
            dateExpiry: officer.licenseExpiry || '',
            days: 0,
            months: 0,
            years: 0,
            daysClass: 'zero',
            monthsClass: 'zero',
            yearsClass: 'zero',
            status: 'NOT SET',
            file: null
          };
          
          // Calculate expiry status if we have expiration date
          if (license.dateExpiry) {
            const expiryDate = new Date(license.dateExpiry);
            const today = new Date();
            
            // Reset time to start of day for accurate calculation
            today.setHours(0, 0, 0, 0);
            expiryDate.setHours(0, 0, 0, 0);
            
            const timeDiff = expiryDate.getTime() - today.getTime();
            const daysDiff = Math.round(timeDiff / (1000 * 3600 * 24));
            const monthsDiff = Math.floor(daysDiff / 30);
            const yearsDiff = Math.floor(daysDiff / 365);
            
            license.days = daysDiff;
            license.months = monthsDiff;
            license.years = yearsDiff;
            
            // Set status based on expiry
            if (daysDiff > 0) {
              license.status = 'VALID';
              license.daysClass = daysDiff > 30 ? 'positive' : 'warning';
              license.monthsClass = monthsDiff > 0 ? 'positive' : 'warning';
              license.yearsClass = yearsDiff > 0 ? 'positive' : 'warning';
            } else {
              license.status = 'EXPIRED';
              license.daysClass = 'negative';
              license.monthsClass = 'negative';
              license.yearsClass = 'negative';
            }
            
            console.log(`✅ Calculated expiry for license ${license.name}: ${daysDiff} days, ${monthsDiff} months, ${yearsDiff} years (${license.status})`);
          }
          
          console.log(`✅ Created license card ${index + 1}: ${license.name} (${license.licenseType})`);
          return license;
        });
        
        console.log(`✅ Created ${formData.competencyLicenses.length} license cards from officers/crew data`);
      }
    }

            console.log('✅ Final form data:', formData);
            console.log('✅ Form data keys:', Object.keys(formData));
            console.log('🔍 ENGINE LICENSES DEBUG:');
            console.log('🔍 chiefEngineOfficerLicense:', formData.chiefEngineOfficerLicense);
            console.log('🔍 engineOfficerLicense:', formData.engineOfficerLicense);
            console.log('🔍 chiefEngineOfficerNumber:', formData.chiefEngineOfficerNumber);
            console.log('🔍 engineOfficerNumber:', formData.engineOfficerNumber);
            console.log('🔍 Sample form data values:', {
              vesselName: formData.vesselName,
              imoNumber: formData.imoNumber,
              companyOwner: formData.companyOwner,
              master: formData.master,
              chiefEngineer: formData.chiefEngineer,
              vesselType: formData.vesselType,
              typeOfShip: formData.typeOfShip,
              kilowatt: formData.kilowatt,
              grossTonnage: formData.grossTonnage,
              netTonnage: formData.netTonnage,
              placeBuilt: formData.placeBuilt,
              yearBuilt: formData.yearBuilt,
              builder: formData.builder,
              length: formData.length,
              homeport: formData.homeport,
              chiefEngineOfficerLicense: formData.chiefEngineOfficerLicense,
              engineOfficerLicense: formData.engineOfficerLicense,
              authorizedCrew: formData.authorizedCrew,
              othersNumber: formData.othersNumber,
              totalPersonsOnboard: formData.totalPersonsOnboard,
              hullMaterial: formData.hullMaterial,
              numberOfEngine: formData.numberOfEngine
            });
            console.log('🔍 Full form data object:', formData);
            console.log('🔍 Kilowatt specifically:', formData.kilowatt);
            console.log('🔍 Kilowatt type:', typeof formData.kilowatt);
            return formData;
  }

  /**
   * Get processing preview for UI
   * @param {Object} processingResult - Result from processExcelFile
   * @returns {Object} Preview data for UI
   */
  getProcessingPreview(processingResult) {
    console.log('🔍 Generating processing preview...');
    console.log('📊 Processing result:', processingResult);
    console.log('📊 Normalized data:', processingResult.normalizedData);
    
    if (!processingResult.success) {
      return {
        success: false,
        error: processingResult.error,
        preview: null
      };
    }

    // Debug the data structure
    const vesselInfo = processingResult.normalizedData.vesselInformation;
    const generalParticulars = processingResult.normalizedData.generalParticulars;
    console.log('🚢 Vessel info for preview:', vesselInfo);
    console.log('📋 General particulars for preview:', generalParticulars);
    console.log('🔍 Vessel info keys:', vesselInfo ? Object.keys(vesselInfo) : 'No vessel info');
    console.log('🔍 Vessel info values:', vesselInfo ? Object.values(vesselInfo) : 'No vessel info');

    const preview = {
      success: true,
      fileName: processingResult.fileName,
      fileSize: processingResult.fileSize,
      sheetsProcessed: processingResult.statistics.sheetsProcessed,
      totalDataPoints: processingResult.statistics.totalDataPoints,
      
      // Vessel Information Preview
      vesselInfo: {
        vesselName: vesselInfo?.vesselName || 'Not found',
        imoNumber: vesselInfo?.imoNumber || 'Not found',
        companyOwner: vesselInfo?.companyOwner || 'Not found',
        vesselType: vesselInfo?.vesselType || generalParticulars?.typeOfShip || 'Not found',
        master: vesselInfo?.master || 'Not found',
        chiefEngineer: vesselInfo?.chiefEngineer || 'Not found'
      },
      
      // General Particulars Preview
      generalParticulars: {
        grossTonnage: generalParticulars?.grossTonnage || 'Not found',
        netTonnage: generalParticulars?.netTonnage || 'Not found',
        yearBuilt: generalParticulars?.yearBuilt || 'Not found',
        placeBuilt: generalParticulars?.placeBuilt || 'Not found',
        homeport: generalParticulars?.homeport || 'Not found'
      },
      
      // Counts
      counts: {
        certificates: processingResult.statistics.normalization.certificatesCount,
        officersCrew: processingResult.statistics.normalization.officersCrewCount,
        manningRequirements: processingResult.statistics.normalization.manningRequirementsCount
      }
    };

    console.log('✅ Generated preview:', preview);
    return preview;
  }

  /**
   * Validate processing result
   * @param {Object} processingResult - Result from processExcelFile
   * @returns {Object} Validation result
   */
  validateProcessingResult(processingResult) {
    if (!processingResult.success) {
      return {
        isValid: false,
        errors: [processingResult.error],
        warnings: []
      };
    }

    const errors = [];
    const warnings = [];

    // Check for essential vessel information
    const vesselInfo = processingResult.normalizedData.vesselInformation;
    if (!vesselInfo.vesselName) {
      errors.push('Vessel name not found in Excel file');
    }
    if (!vesselInfo.imoNumber) {
      warnings.push('IMO number not found in Excel file');
    }

    // Check for general particulars
    const generalParticulars = processingResult.normalizedData.generalParticulars;
    if (!generalParticulars.grossTonnage) {
      warnings.push('Gross tonnage not found in Excel file');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }
}

// Export singleton instance
export default new ExcelProcessingService();
