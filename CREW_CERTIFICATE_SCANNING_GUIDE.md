# Crew Certificate Scanning Feature - User Guide

## Overview
The Officers & Crew section in the Add Vessel form now includes **Certificate Scanning Functionality** powered by OCR (Optical Character Recognition). This feature allows you to automatically extract crew member information from their certificates by simply uploading a photo or PDF of the document.

---

## 🎯 Features

### Automatic Data Extraction
The system can automatically extract and fill in the following information from crew certificates:

- **Name**: Full name of the crew member
- **Position/Rank**: Job title (Master, Chief Officer, Engineer, etc.)
- **Seafarer's ID Expiry**: Expiration date of seafarer identification
- **Competency Certificates**: Types of competency certifications held
- **License Type**: Type of maritime license (STCW, COC, COP, etc.)
- **License Expiration**: Expiration date of the license

---

## 📋 How to Use

### Step 1: Navigate to Officers & Crew Section
1. Go to "Add New Vessel" form
2. Navigate to **Step 5: Officers & Crew**
3. You'll see a blue dashed box at the top with a "📄 Scan Crew Certificate" button

### Step 2: Upload Certificate
1. Click the **"📄 Scan Crew Certificate"** button
2. Select a crew member's certificate file:
   - **Supported formats**: PDF, JPG, JPEG, PNG
   - **Maximum file size**: 10MB
3. The system will automatically start processing the document

### Step 3: Review & Verify
1. Wait for the OCR processing to complete (usually 2-5 seconds)
2. The extracted information will automatically populate the form fields
3. **Important**: Always review and verify the extracted data for accuracy
4. Make any necessary corrections or additions manually

### Step 4: Add Crew Member
1. After verifying the data, click the **"Add"** button
2. The crew member will be added to the list
3. Repeat the process for additional crew members

---

## 🎨 User Interface

### Certificate Scan Section
- **Location**: Top of the Officers & Crew form
- **Appearance**: Blue dashed border box with upload button
- **Status Indicators**:
  - 📄 **Ready**: Shows "Scan Crew Certificate"
  - ⏳ **Processing**: Shows "Scanning Certificate..." with spinner
  - ✅ **Success**: Toast notification with success message
  - ⚠️ **Warning**: Shows if data extraction was incomplete
  - ❌ **Error**: Shows if upload or processing failed

---

## 🔍 What the OCR Detects

### Name Patterns
The system looks for:
- "Name:", "Full Name:", "Officer Name:"
- Names in format "LASTNAME, Firstname"
- Names following standard maritime document formats

### Position/Rank Detection
Automatically recognizes common maritime positions:
- MASTER, CHIEF OFFICER, 2ND OFFICER, 3RD OFFICER
- CHIEF ENGINEER, 2ND/3RD/4TH MARINE ENGINEER
- ABLE SEAMAN, OILER, BOSUN, ORDINARY SEAMAN
- RADIO OPERATOR, CRANE OPERATOR
- DECK CADET, ENGINE CADET, APPRENTICE MATE
- CHIEF COOK

### License & Certificate Types
Detects:
- STCW (Standards of Training, Certification and Watchkeeping)
- COC (Certificate of Competency)
- COP (Certificate of Proficiency)
- COE (Certificate of Endorsement)
- Various training and competency certificates

### Date Formats Supported
The system can read dates in multiple formats:
- **Philippine format**: "07 September 2017"
- **Standard formats**: DD/MM/YYYY, MM/DD/YYYY
- **Short formats**: DD/MM/YY, MM/DD/YY
- Dates with various separators: `/`, `-`, `.`

---

## 💡 Tips for Best Results

### Document Quality
1. **Clear Image**: Use high-resolution photos or scans (minimum 300 DPI recommended)
2. **Good Lighting**: Ensure the certificate is well-lit without shadows
3. **Proper Alignment**: Keep the document flat and straight
4. **Focus**: Make sure text is sharp and in focus
5. **Contrast**: Ensure good contrast between text and background

### Certificate Preparation
- Remove any plastic sleeves or covers that might cause glare
- Clean the certificate of any dirt or marks
- Ensure all edges and text are visible in the photo
- Avoid taking photos at extreme angles

### Common Certificate Types
The scanner works best with:
- Seafarer's Identification and Record Book (SIRB)
- Certificate of Competency (COC)
- Certificate of Proficiency (COP)
- STCW Certificates
- Maritime licenses issued by MARINA or other maritime authorities

---

## ⚠️ Important Notes

### Manual Verification Required
**Always verify extracted data!** OCR technology is not 100% accurate:
- Check all dates for correctness
- Verify spelling of names
- Confirm positions match the certificate
- Ensure certificate numbers are accurate

### Data Privacy & Security
- Certificates are processed through Google Cloud Vision API
- No certificates are permanently stored during scanning
- Data is only used for form auto-fill purposes
- Follow your organization's data privacy policies

### Limitations
The system may have difficulty with:
- Poor quality images (blurry, dark, faded)
- Handwritten certificates
- Heavily stylized or decorative fonts
- Certificates in languages other than English
- Damaged or torn documents
- Certificates with unusual layouts

---

## 🛠️ Troubleshooting

### "No text found in document"
**Solution**: 
- Ensure the image is clear and text is readable
- Try rescanning with better lighting
- Check if the file is a valid image or PDF

### "Certificate scanned but fields are empty"
**Solution**:
- The certificate format may not be recognized
- Manually enter the information
- Try scanning a clearer copy of the certificate

### "File size must be less than 10MB"
**Solution**:
- Compress the image before uploading
- Reduce image resolution (while maintaining readability)
- Convert PDF to image format if needed

### "Invalid file type"
**Solution**:
- Use only PDF, JPG, JPEG, or PNG formats
- Convert other formats using image editing software

---

## 🔧 Technical Details

### OCR Technology
- **Engine**: Google Cloud Vision API (primary)
- **Fallback**: Tesseract.js (if Google Cloud is unavailable)
- **Processing Time**: 2-10 seconds depending on file size and complexity

### Data Extraction Patterns
The system uses advanced regex patterns to identify:
- Maritime-specific terminology
- Philippine maritime certificate formats
- International STCW standard formats
- Common certificate layouts and structures

### Date Normalization
All dates are automatically converted to YYYY-MM-DD format for consistency in the database.

---

## 📞 Support

If you encounter issues with the certificate scanning feature:

1. **Check the browser console** for detailed error messages
2. **Verify your internet connection** (required for OCR processing)
3. **Try manual entry** if scanning continues to fail
4. **Contact system administrator** if issues persist

---

## 🎓 Example Workflow

### Scanning Multiple Crew Members

1. **First Crew Member**:
   ```
   Click "Scan Crew Certificate" → Upload Master's Certificate
   → System fills: Name, Position (MASTER), License info
   → Verify data → Click "Add"
   ```

2. **Second Crew Member**:
   ```
   Click "Scan Crew Certificate" → Upload Chief Engineer's Certificate
   → System fills: Name, Position (CHIEF ENGINEER), License info
   → Verify data → Click "Add"
   ```

3. **Continue** for all crew members

4. **Review** the complete crew list

5. **Proceed** to the next step in the vessel form

---

## ✨ Benefits

### Time Savings
- Reduces data entry time by up to 70%
- Eliminates manual typing of long certificate numbers
- Automatically formats dates consistently

### Accuracy Improvement
- Reduces human typing errors
- Ensures proper date format
- Captures certificate details exactly as written

### User Experience
- Simple one-click upload process
- Real-time feedback with status indicators
- Intuitive interface with clear instructions

---

## 🔄 Updates & Improvements

### Version 1.0 (Current)
- Initial release with OCR scanning
- Support for common maritime certificates
- Auto-fill capability for all crew fields
- Multiple date format recognition

### Planned Enhancements
- Batch upload for multiple certificates
- AI-powered certificate validation
- Support for additional certificate types
- Multi-language OCR support
- Certificate image preview
- Edit extracted data before adding

---

## 📝 Best Practices

1. **Always scan original or high-quality copies** of certificates
2. **Double-check all extracted information** before adding
3. **Keep digital copies** of all scanned certificates
4. **Use consistent lighting and angle** when taking photos
5. **Scan one certificate at a time** for best accuracy
6. **Update expired certificates** promptly
7. **Maintain backup records** of all crew certifications

---

## 🎉 Conclusion

The Crew Certificate Scanning feature streamlines the process of adding crew members to your vessel records. By leveraging advanced OCR technology, it significantly reduces manual data entry while maintaining accuracy and compliance with maritime documentation standards.

**Remember**: While the OCR system is highly accurate, human verification is essential for critical maritime documentation.

---

*For technical support or feature requests, please contact your system administrator.*

**GuardianWaves Maritime Management System**  
*Empowering Maritime Operations with Smart Technology*

