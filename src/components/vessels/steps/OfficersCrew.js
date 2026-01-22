import React, { useState, useRef } from 'react';
import ocrService from '../../../services/ocrService';
import dataExtractionService from '../../../services/dataExtractionService';
import imageValidationService from '../../../services/imageValidationService';
import { toast } from 'react-toastify';
import './CertificateScanner.css';

const OfficersCrew = ({ form, setForm, validation, loading }) => {
  const [newMember, setNewMember] = useState({
    name: '',
    position: '',
    seafarerIdExpiry: '',
    competencyCertificates: '',
    licenseType: '',
    licenseExpiry: ''
  });
  const [scanning, setScanning] = useState(false);
  const [scanningMemberId, setScanningMemberId] = useState(null);
  const [lastScanTime, setLastScanTime] = useState(0);
  const fileInputRef = useRef();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  // Truncate long file names for display
  const truncateFileName = (fileName, maxLength = 30) => {
    if (!fileName) return '';
    if (fileName.length <= maxLength) return fileName;
    const extension = fileName.substring(fileName.lastIndexOf('.'));
    const nameWithoutExt = fileName.substring(0, fileName.lastIndexOf('.'));
    const truncatedName = nameWithoutExt.substring(0, maxLength - extension.length - 3) + '...';
    return truncatedName + extension;
  };
  
  // Certificate Scanner Modal States
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showExtractedDataModal, setShowExtractedDataModal] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [editableExtractedData, setEditableExtractedData] = useState(null);
  const [ocrText, setOcrText] = useState('');
  
  // Error popup states
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorAnimation, setErrorAnimation] = useState('');
  const errorRef = useRef();

  // Error handling functions
  const showAnimatedError = (errorMessage) => {
    setErrorMessage(errorMessage);
    setShowErrorPopup(true);
    setErrorAnimation('error-shake');
    
    // Scroll to error after animation starts
    setTimeout(() => {
      if (errorRef.current) {
        errorRef.current.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center' 
        });
      }
    }, 300);
    
    // Remove animation after 1 second
    setTimeout(() => {
      setErrorAnimation('');
    }, 1000);
    
    // Auto-hide popup after 5 seconds
    setTimeout(() => {
      setShowErrorPopup(false);
    }, 5000);
  };

  const handleErrorPopupClose = () => {
    setShowErrorPopup(false);
    setErrorMessage('');
    setErrorAnimation('');
  };

  const handleAdd = () => {
    if (!newMember.name || !newMember.position) return;

    setForm(prev => ({
      ...prev,
      officersCrew: [...prev.officersCrew, { ...newMember, id: Date.now() }]
    }));
    setNewMember({
      name: '',
      position: '',
      seafarerIdExpiry: '',
      competencyCertificates: '',
      licenseType: '',
      licenseExpiry: ''
    });
  };

  const handleDelete = (id) => {
    setForm(prev => ({
      ...prev,
      officersCrew: prev.officersCrew.filter(member => member.id !== id)
    }));
  };

  const handleEdit = (id, field, value) => {
    setForm(prev => ({
      ...prev,
      officersCrew: prev.officersCrew.map(member =>
        member.id === id ? { ...member, [field]: value } : member
      )
    }));
  };

  // Handle certificate file selection for scanning
  const handleCertificateScan = async (event) => {
    const file = event.target.files[0];
    if (file) {
      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        showAnimatedError('Please select a valid file type: PDF, JPG, or PNG');
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        showAnimatedError('File size must be less than 10MB');
        return;
      }

      setSelectedFile(file);
      
      // Create preview URL for images
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        // For PDFs, show a placeholder
        setPreviewUrl('/pdf-placeholder.png');
      }

      // Perform validation to warn user if image doesn't appear to be a seafarer document
      console.log('🔍 Performing seafarer document validation on selected file...');
      console.log('📁 File details:', {
        name: file.name,
        type: file.type,
        size: file.size
      });
      
      try {
        const validationResult = await imageValidationService.validateImageContent(file, null, 'seafarer');
        console.log('📋 Seafarer validation result:', validationResult);
        
        if (!validationResult.valid) {
          const warningMessage = `❌ Not a MARINA Seafarer Certificate\n\n` +
            `The uploaded document does not appear to be a valid MARINA Seafarer's Identification and Record Book (SIRB).\n\n` +
            `Required document must contain:\n` +
            `✓ "REPUBLIC OF THE PHILIPPINES"\n` +
            `✓ "MARITIME INDUSTRY AUTHORITY" or "MARINA"\n` +
            `✓ "Seafarer's Identification and Record Book"\n\n` +
            `Reason: ${validationResult.reason}`;
          
          console.warn(warningMessage);
          showAnimatedError(warningMessage);
          setErrorMessage(warningMessage);
        } else {
          console.log('✅ Seafarer document validation passed');
          // Clear any previous errors
          setErrorMessage('');
        }
      } catch (validationError) {
        console.error('❌ Validation error:', validationError);
        showAnimatedError(`Validation failed: ${validationError.message}`);
      }
    }
  };

  // Open certificate scanner modal
  const openCertificateScanner = () => {
    setShowScannerModal(true);
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
  };

  // Close certificate scanner modal
  const closeCertificateScanner = () => {
    setShowScannerModal(false);
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Process certificate scanning with debounce protection
  const processCertificateScan = async () => {
    if (!selectedFile) {
      toast.error('Please select a certificate file first');
      return;
    }

    // Prevent rapid clicking (debounce protection)
    const currentTime = Date.now();
    const timeSinceLastScan = currentTime - lastScanTime;
    
    if (timeSinceLastScan < 2000) { // 2 second cooldown
      toast.warning('Please wait a moment before scanning again');
      return;
    }

    console.log('🔍 Starting certificate scan process...');
    setLastScanTime(currentTime);
    await processCrewCertificateOCR(selectedFile);
  };

  // Reset certificate scanner
  const resetCertificateScanner = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Process OCR for crew certificate
  const processCrewCertificateOCR = async (file) => {
    console.log('🔄 Setting scanning state to true...');
    setScanning(true);
    
    // Small delay to ensure UI updates before validation
    await new Promise(resolve => setTimeout(resolve, 100));
    
    try {
      console.log('Starting OCR processing for crew certificate:', file.name);
      
      // First validate the image content before OCR
      console.log('🔍 Validating seafarer document content...');
      const validationResult = await imageValidationService.validateImageContent(file, null, 'seafarer');
      console.log('📋 Seafarer validation result:', validationResult);
      
      if (!validationResult.valid) {
        const errorMessage = `Seafarer document validation failed: ${validationResult.reason}. Please upload a valid seafarer identification document.`;
        console.error('❌', errorMessage);
        showAnimatedError(errorMessage);
        throw new Error(errorMessage);
      }
      
      console.log('✅ Seafarer document validation passed, proceeding with OCR...');
      
      // Process document with OCR service
      const ocrResult = await ocrService.processDocument(file);
      console.log('OCR Result:', ocrResult);
      
      if (!ocrResult.success) {
        throw new Error(ocrResult.error || 'OCR processing failed');
      }
      
      // Store OCR text for raw view
      setOcrText(ocrResult.text || '');
      
      // Validate OCR text content
      if (ocrResult.text) {
        const textValidationResult = await imageValidationService.validateImageContent(file, ocrResult.text, 'seafarer');
        console.log('📋 OCR text validation result:', textValidationResult);
        
        if (!textValidationResult.valid) {
          const errorMessage = `OCR text validation failed: ${textValidationResult.reason}. The extracted text does not appear to be from a seafarer identification document.`;
          console.error('❌', errorMessage);
          showAnimatedError(errorMessage);
          throw new Error(errorMessage);
        }
      }
      
      // Extract crew certificate data using the enhanced data extraction service
      let extractedData = null;
      if (ocrResult.text) {
        console.log('🔍 Extracting crew data using enhanced validation...');
        const extractionResult = await dataExtractionService.extractDocumentData(ocrResult.text, 'crew');
        console.log('📋 Extraction result:', extractionResult);
        
        if (extractionResult.crewData && extractionResult.crewData.length > 0) {
          // Convert the first crew member data to the expected format
          const crewMember = extractionResult.crewData[0];
          extractedData = {
            name: crewMember.name || 'Not Found',
            position: crewMember.position || 'Not Found',
            seafarerIdExpiry: crewMember.seafarerIdExpiry || 'Not Found',
            competencyCertificates: crewMember.competencyCertificates || 'Not Found',
            licenseType: crewMember.licenseType || 'Not Found',
            licenseExpiry: crewMember.licenseExpiry || 'Not Found'
          };
          console.log('✅ Successfully extracted crew data:', extractedData);
        } else {
          console.log('❌ No crew data extracted - validation likely rejected the document');
          throw new Error('No valid crew data could be extracted from this document');
        }
      }
      
      if (extractedData) {
        setExtractedData(extractedData);
        setEditableExtractedData({ ...extractedData }); // Initialize editable data
        // Close scanner modal and show success modal
        setShowScannerModal(false);
        setShowSuccessModal(true);
      } else {
        showAnimatedError('⚠️ Could not extract certificate data. Please fill manually.');
      }
      
    } catch (error) {
      console.error('OCR processing error:', error);
      showAnimatedError(`Failed to scan certificate: ${error.message}`);
    } finally {
      console.log('🔄 Setting scanning state to false...');
      setScanning(false);
    }
  };

  // Use extracted data
  const useExtractedData = () => {
    const dataToUse = editableExtractedData || extractedData;
    if (dataToUse) {
      // Auto-fill the new member form with extracted data
      setNewMember(prev => ({
        ...prev,
        name: dataToUse.name || prev.name,
        position: dataToUse.position || prev.position,
        seafarerIdExpiry: dataToUse.seafarerIdExpiry || prev.seafarerIdExpiry,
        competencyCertificates: dataToUse.competencyCertificates || prev.competencyCertificates,
        licenseType: dataToUse.licenseType || prev.licenseType,
        licenseExpiry: dataToUse.licenseExpiry || prev.licenseExpiry
      }));
      
      // Close all modals
      setShowSuccessModal(false);
      setShowExtractedDataModal(false);
      setExtractedData(null);
      setEditableExtractedData(null);
      setOcrText('');
      
      toast.success('✅ Certificate data applied successfully!');
    }
  };

  // Show extracted data modal
  const showExtractedData = () => {
    setShowSuccessModal(false);
    setShowExtractedDataModal(true);
  };

  // Close extracted data modal
  const closeExtractedData = () => {
    setShowExtractedDataModal(false);
    setExtractedData(null);
    setEditableExtractedData(null);
    setOcrText('');
  };

  // Extract crew certificate data from OCR text
  const extractCrewCertificateData = async (text) => {
    console.log('Extracting crew certificate data from OCR text...');
    
    const extracted = {
      name: '',
      position: '',
      seafarerIdExpiry: '',
      competencyCertificates: '',
      licenseType: '',
      licenseExpiry: ''
    };

    // Enhanced patterns for crew certificates
    const patterns = {
      // Name patterns - look for "Name:" or similar
      name: [
        /(?:name|full\s+name|officer\s+name|surname|given\s+name)[\s:]+([A-Z][A-Za-z\s,\.]+?)(?:\n|certificate|date|position|rank)/i,
        /(?:name)[\s:]+([A-Z][A-Za-z\s,\.]+)/i,
        /([A-Z][A-Z\s]+,\s*[A-Z][A-Za-z\s]+)/  // Pattern for "LASTNAME, Firstname"
      ],
      
      // Position/Rank patterns
      position: [
        /(?:position|rank|capacity|designation)[\s:]+([A-Z][A-Za-z\s&\-]+?)(?:\n|certificate|date|license)/i,
        /(?:MASTER|CHIEF\s+OFFICER|2ND\s+OFFICER|3RD\s+OFFICER|CHIEF\s+ENGINEER|2ND\s+MARINE\s+ENGINEER|3RD\s+MARINE\s+ENGINEER|4TH\s+MARINE\s+ENGINEER|ABLE\s+SEAMAN|OILER|BOSUN|ORDINARY\s+SEAMAN|RADIO\s+OPERATOR|CRANE\s+OPERATOR|DECK\s+CADET|ENGINE\s+CADET|APPRENTICE\s+MATE|CHIEF\s+COOK)/i
      ],
      
      // Certificate/License Type patterns
      licenseType: [
        /(?:certificate|license|credential)[\s:]+([A-Z][A-Za-z\s\-&]+?)(?:\n|number|expiry|valid|issued)/i,
        /(?:STCW|COC|COP|COE|CERTIFICATE\s+OF\s+COMPETENCY|CERTIFICATE\s+OF\s+PROFICIENCY)/i
      ],
      
      // Competency Certificates patterns
      competencyCertificates: [
        /(?:competency|proficiency|training|qualification|certificates?)[\s:]+([A-Za-z0-9\s,\-&\/]+?)(?:\n|expiry|valid|issued|date)/i
      ],
      
      // Expiry date patterns
      expiryDate: [
        /(?:expiry|expires|valid\s+until|validity)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i,
        /(?:valid\s+until)[\s:]*(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i,
        /(?:expiry\s+date|date\s+of\s+expiry)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i
      ],
      
      // Seafarer ID expiry patterns
      seafarerIdExpiry: [
        /(?:seafarer|seamans?|seaman\'s|srb|record\s+book)[\s\w]*(?:expiry|valid|expires)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i,
        /(?:seafarer|seaman)[\s\w]*(?:id|book)[\s\w]*(?:expiry|expires|valid\s+until)[\s:]*(\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4})/i
      ]
    };

    // Extract name
    for (const pattern of patterns.name) {
      const match = text.match(pattern);
      if (match) {
        extracted.name = match[1].trim().replace(/\s+/g, ' ');
        console.log('Found name:', extracted.name);
        break;
      }
    }

    // Extract position
    for (const pattern of patterns.position) {
      const match = text.match(pattern);
      if (match) {
        extracted.position = match[1] ? match[1].trim().toUpperCase() : match[0].trim().toUpperCase();
        console.log('Found position:', extracted.position);
        break;
      }
    }

    // Extract license type
    for (const pattern of patterns.licenseType) {
      const match = text.match(pattern);
      if (match) {
        extracted.licenseType = match[1] ? match[1].trim() : match[0].trim();
        console.log('Found license type:', extracted.licenseType);
        break;
      }
    }

    // Extract competency certificates
    for (const pattern of patterns.competencyCertificates) {
      const match = text.match(pattern);
      if (match) {
        extracted.competencyCertificates = match[1].trim();
        console.log('Found competency certificates:', extracted.competencyCertificates);
        break;
      }
    }

    // Extract seafarer ID expiry
    for (const pattern of patterns.seafarerIdExpiry) {
      const match = text.match(pattern);
      if (match) {
        extracted.seafarerIdExpiry = normalizeDate(match[1].trim());
        console.log('Found seafarer ID expiry:', extracted.seafarerIdExpiry);
        break;
      }
    }

    // Extract license expiry (use general expiry if seafarer ID not found)
    for (const pattern of patterns.expiryDate) {
      const match = text.match(pattern);
      if (match) {
        const expiryDate = normalizeDate(match[1].trim());
        // If we don't have seafarer ID expiry yet, use this as license expiry
        if (!extracted.licenseExpiry) {
          extracted.licenseExpiry = expiryDate;
          console.log('Found license expiry:', extracted.licenseExpiry);
        }
        if (!extracted.seafarerIdExpiry) {
          extracted.seafarerIdExpiry = expiryDate;
        }
        break;
      }
    }

    return extracted;
  };

  // Normalize date format to YYYY-MM-DD
  const normalizeDate = (dateString) => {
    if (!dateString) return '';
    
    console.log('Normalizing date:', dateString);
    
    // Handle month name format: "07 September 2017"
    const monthNames = {
      'january': '01', 'february': '02', 'march': '03', 'april': '04',
      'may': '05', 'june': '06', 'july': '07', 'august': '08',
      'september': '09', 'october': '10', 'november': '11', 'december': '12'
    };

    const monthNamePattern = /(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})/i;
    const monthNameMatch = dateString.match(monthNamePattern);
    
    if (monthNameMatch) {
      const [, day, monthName, year] = monthNameMatch;
      const month = monthNames[monthName.toLowerCase()];
      return `${year}-${month}-${day.padStart(2, '0')}`;
    }

    // Handle standard date formats: DD/MM/YYYY or MM/DD/YYYY
    const formats = [
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/, // DD/MM/YYYY or MM/DD/YYYY
      /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})/, // DD/MM/YY or MM/DD/YY
    ];

    for (const format of formats) {
      const match = dateString.match(format);
      if (match) {
        let [, part1, part2, year] = match;
        
        // Convert 2-digit year to 4-digit
        if (year.length === 2) {
          year = parseInt(year) > 50 ? `19${year}` : `20${year}`;
        }

        // Assume DD/MM/YYYY format for maritime certificates
        const day = part1.padStart(2, '0');
        const month = part2.padStart(2, '0');
        
        return `${year}-${month}-${day}`;
      }
    }

    return dateString; // Return original if no format matched
  };

  return (
    <div className="form-section">
      {/* Error Popup Notification */}
      {showErrorPopup && (
        <div className="error-popup-overlay">
          <div className="error-popup">
            <div className="error-popup-header">
              <div className="error-icon">
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <h4>Seafarer Document Validation Failed</h4>
              <button 
                className="error-popup-close"
                onClick={handleErrorPopupClose}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="error-popup-content">
              <p>{errorMessage}</p>
              <div className="error-popup-actions">
                <button 
                  className="btn-primary"
                  onClick={handleErrorPopupClose}
                >
                  <i className="fas fa-check"></i>
                  I Understand
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <h3 className="form-section-title">OFFICERS & CREW</h3>
      
      {/* Certificate Scanner Button */}
      <div className="certificate-scanner-section">
        <button 
          className="certificate-scanner-btn"
          onClick={openCertificateScanner}
          disabled={loading}
        >
          <i className="fas fa-camera"></i>
          Scan Seafarer Certificate
        </button>
        <p className="certificate-scanner-description">
          Upload a seafarer certificate to automatically extract information
        </p>
      </div>

      <div className="crew-table">
        <div className="crew-header">
          <div>Name</div>
          <div>Position</div>
          <div>Seafarer's ID Expiry</div>
          <div>Competency Certificates</div>
          <div>License Type</div>
          <div>License Expiration</div>
          <div>Actions</div>
        </div>

        {form.officersCrew.map(member => (
          <div key={member.id} className="crew-row">
            <input
              type="text"
              value={member.name}
              onChange={(e) => handleEdit(member.id, 'name', e.target.value)}
              disabled={loading}
            />
          <select
            value={member.position}
            onChange={(e) => handleEdit(member.id, 'position', e.target.value)}
            disabled={loading}
            className="position-select"
          >
            <option value="">Select Position</option>
            <option value="MASTER">MASTER</option>
            <option value="CHIEF OFFICER">CHIEF OFFICER</option>
            <option value="2ND OFFICER">2ND OFFICER</option>
            <option value="3RD OFFICER">3RD OFFICER</option>
            <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
            <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
            <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
            <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
            <option value="ABLE SEAMAN">ABLE SEAMAN</option>
            <option value="OILER">OILER</option>
            <option value="BOSUN">BOSUN</option>
            <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
            <option value="RADIO OPERATOR">RADIO OPERATOR</option>
            <option value="CRANE OPERATOR">CRANE OPERATOR</option>
            <option value="DECK CADET">DECK CADET</option>
            <option value="ENGINE CADET">ENGINE CADET</option>
            <option value="APPRENTICE MATE">APPRENTICE MATE</option>
            <option value="CHIEF COOK">CHIEF COOK</option>
          </select>
            <input
              type="date"
              value={member.seafarerIdExpiry}
              onChange={(e) => handleEdit(member.id, 'seafarerIdExpiry', e.target.value)}
              onClick={(e) => {
                e.preventDefault();
                e.target.focus();
                try {
                  e.target.showPicker && e.target.showPicker();
                } catch (error) {
                  e.target.focus();
                }
              }}
              disabled={loading}
            />
            <input
              type="text"
              value={member.competencyCertificates}
              onChange={(e) => handleEdit(member.id, 'competencyCertificates', e.target.value)}
              disabled={loading}
            />
            <input
              type="text"
              value={member.licenseType}
              onChange={(e) => handleEdit(member.id, 'licenseType', e.target.value)}
              disabled={loading}
            />
            <input
              type="date"
              value={member.licenseExpiry}
              onChange={(e) => handleEdit(member.id, 'licenseExpiry', e.target.value)}
              onClick={(e) => {
                e.preventDefault();
                e.target.focus();
                try {
                  e.target.showPicker && e.target.showPicker();
                } catch (error) {
                  e.target.focus();
                }
              }}
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => handleDelete(member.id)}
              className="delete-btn"
              disabled={loading}
            >
              Delete
            </button>
          </div>
        ))}

        <div className="crew-row new-member">
          <input
            type="text"
            value={newMember.name}
            onChange={(e) => setNewMember(prev => ({ ...prev, name: e.target.value }))}
            placeholder="Name"
            disabled={loading}
          />
          <select
            value={newMember.position}
            onChange={(e) => setNewMember(prev => ({ ...prev, position: e.target.value }))}
            disabled={loading}
            className="position-select"
          >
            <option value="">Select Position</option>
            <option value="MASTER">MASTER</option>
            <option value="CHIEF OFFICER">CHIEF OFFICER</option>
            <option value="2ND OFFICER">2ND OFFICER</option>
            <option value="3RD OFFICER">3RD OFFICER</option>
            <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
            <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
            <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
            <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
            <option value="ABLE SEAMAN">ABLE SEAMAN</option>
            <option value="OILER">OILER</option>
            <option value="BOSUN">BOSUN</option>
            <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
            <option value="RADIO OPERATOR">RADIO OPERATOR</option>
            <option value="CRANE OPERATOR">CRANE OPERATOR</option>
            <option value="DECK CADET">DECK CADET</option>
            <option value="ENGINE CADET">ENGINE CADET</option>
            <option value="APPRENTICE MATE">APPRENTICE MATE</option>
            <option value="CHIEF COOK">CHIEF COOK</option>
          </select>
          <input
            type="date"
            value={newMember.seafarerIdExpiry}
            onChange={(e) => setNewMember(prev => ({ ...prev, seafarerIdExpiry: e.target.value }))}
            onClick={(e) => {
              e.preventDefault();
              e.target.focus();
              try {
                e.target.showPicker && e.target.showPicker();
              } catch (error) {
                e.target.focus();
              }
            }}
            disabled={loading}
          />
          <input
            type="text"
            value={newMember.competencyCertificates}
            onChange={(e) => setNewMember(prev => ({ ...prev, competencyCertificates: e.target.value }))}
            placeholder="Certificates"
            disabled={loading}
          />
          <input
            type="text"
            value={newMember.licenseType}
            onChange={(e) => setNewMember(prev => ({ ...prev, licenseType: e.target.value }))}
            placeholder="License Type"
            disabled={loading}
          />
          <input
            type="date"
            value={newMember.licenseExpiry}
            onChange={(e) => setNewMember(prev => ({ ...prev, licenseExpiry: e.target.value }))}
            onClick={(e) => {
              e.preventDefault();
              e.target.focus();
              try {
                e.target.showPicker && e.target.showPicker();
              } catch (error) {
                e.target.focus();
              }
            }}
            disabled={loading}
          />
          <button
            type="button"
            onClick={handleAdd}
            className="add-btn"
            disabled={loading}
          >
            Add
          </button>
        </div>
      </div>

      {validation.officersCrew && (
        <span className="error-text">{validation.officersCrew}</span>
      )}

      {/* Certificate Scanner Modal */}
      {showScannerModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="certificate-scanner-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-file-alt"></i>
                Certificate Scanner
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeCertificateScanner}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="modal-content">
              <p className="modal-description">
                Upload a certificate image or PDF to automatically extract dates and information
              </p>
              
              <div className="upload-area">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleCertificateScan}
                  disabled={scanning}
                  id="certificate-upload"
                />
                <label htmlFor="certificate-upload" className="upload-label">
                  {previewUrl ? (
                    <div className="file-preview">
                      <img src={previewUrl} alt="Certificate preview" />
                      <div className="file-info">
                        <span className="file-name" title={selectedFile?.name}>{truncateFileName(selectedFile?.name)}</span>
                        <span className="file-size">{(selectedFile?.size / 1024 / 1024).toFixed(2)} MB</span>
                      </div>
                    </div>
                  ) : (
                    <div className="upload-placeholder">
                      <i className="fas fa-cloud-upload-alt"></i>
                      <span className="upload-text">Click to select certificate file</span>
                      <span className="upload-hint">Supports PDF, JPG, PNG (max 10MB)</span>
                    </div>
                  )}
                </label>
              </div>
              
              <div className="modal-actions">
                <button 
                  className={`scan-btn ${scanning ? 'scan-btn-loading' : ''}`}
                  onClick={() => {
                    console.log('🔍 Button clicked, scanning state:', scanning);
                    processCertificateScan();
                  }}
                  disabled={!selectedFile || scanning}
                  title={scanning ? "Please wait, analyzing document..." : "Click to scan certificate"}
                >
                  {scanning ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      Analyzing Document...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-search"></i>
                      Scan Certificate
                    </>
                  )}
                </button>
                {scanning && (
                  <div className="scanning-info">
                    <small>⏳ This may take 3-5 seconds. Please wait...</small>
                  </div>
                )}
                <button 
                  className="reset-btn"
                  onClick={resetCertificateScanner}
                  disabled={scanning}
                >
                  <i className="fas fa-redo"></i>
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scan Success Modal */}
      {showSuccessModal && (
        <div className="certificate-scanner-modal-overlay">
          <div className="scan-success-modal">
            <div className="success-icon">
              <i className="fas fa-check"></i>
            </div>
            <h3 className="success-title">Scan Successful!</h3>
            <p className="success-description">
              Certificate has been processed and information extracted.
            </p>
            <button 
              className="success-ok-btn"
              onClick={showExtractedData}
            >
              <i className="fas fa-check"></i>
              OK
            </button>
          </div>
        </div>
      )}

      {/* Extracted Data Modal */}
      {showExtractedDataModal && extractedData && (
        <div className="certificate-scanner-modal-overlay">
          <div className="extracted-data-modal">
            <div className="modal-header">
              <div className="modal-title">
                <i className="fas fa-list"></i>
                Extracted Information
              </div>
              <button 
                className="modal-close-btn"
                onClick={closeExtractedData}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="extracted-data-content">
              <div className="data-grid">
                <div className="data-row">
                  <span className="data-label">NAME:</span>
                  <span className="data-value">{extractedData.name || 'Not found'}</span>
                </div>
                <div className="data-row">
                  <span className="data-label">POSITION:</span>
                  <span className="data-value">{extractedData.position || 'Not found'}</span>
                </div>
                <div className="data-row">
                  <span className="data-label">SEAFARER ID EXPIRY:</span>
                  <div className="data-value-with-check">
                    <span className="data-value">{extractedData.seafarerIdExpiry || 'Not found'}</span>
                    {extractedData.seafarerIdExpiry && <i className="fas fa-check"></i>}
                  </div>
                </div>
                <div className="data-row">
                  <span className="data-label">COMPETENCY CERTIFICATES:</span>
                  <span className="data-value">{extractedData.competencyCertificates || 'Not found'}</span>
                </div>
                <div className="data-row">
                  <span className="data-label">LICENSE TYPE:</span>
                  <span className="data-value">{extractedData.licenseType || 'Not found'}</span>
                </div>
                <div className="data-row">
                  <span className="data-label">LICENSE EXPIRY:</span>
                  <div className="data-value-with-check">
                    <span className="data-value">{extractedData.licenseExpiry || 'Not found'}</span>
                    {extractedData.licenseExpiry && <i className="fas fa-check"></i>}
                  </div>
                </div>
              </div>
              
              <div className="ocr-info">
                <i className="fas fa-info-circle"></i>
                Extracted using OCR from {selectedFile?.name}
              </div>
              
              <div className="modal-actions">
                <button 
                  className="use-data-btn"
                  onClick={useExtractedData}
                >
                  <i className="fas fa-check"></i>
                  Use This Data
                </button>
                <button 
                  className="view-file-btn"
                  onClick={() => {
                    if (previewUrl) {
                      window.open(previewUrl, '_blank');
                    } else if (selectedFile) {
                      const url = URL.createObjectURL(selectedFile);
                      window.open(url, '_blank');
                    }
                  }}
                >
                  <i className="fas fa-file-image"></i>
                  View Scanned File
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OfficersCrew;
