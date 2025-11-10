# Excel Upload Testing Guide

## 🧪 How to Test the Updated Excel Parsing

### Step 1: Upload Your Excel File
1. Go to the Dashboard
2. Click the "Upload" button
3. Select your Excel file with the database structure
4. Watch the browser console for debugging information

### Step 2: Check Console Logs
Open your browser's Developer Tools (F12) and look for these logs:

```
🔍 Extracting from combined database structure
Sheet data length: [number]
First few rows: [array of data]
📍 Section boundaries found:
Vessel Info: [row number]
General Particulars: [row number]
Manning: [row number]
Certificates: [row number]
Officers & Crew: [row number]
```

### Step 3: Verify Data Extraction
Look for these specific logs:
```
🚢 Extracting vessel information from row: [number]
📋 Header row: [array of headers]
📊 Data row: [array of data]
📍 Column indices: {vesselName: [index], imo: [index], ...}
✅ Extracted vessel info: {vesselName: "MV GUARDIAN WAVES", ...}
```

### Step 4: Check Form Auto-Fill
1. After upload, you should be redirected to the vessel form
2. The form should show an auto-fill indicator at the top
3. Fields should be populated with data from your Excel file

## 🔧 Troubleshooting

### If No Data is Extracted:
1. Check the console logs to see which sections were found
2. Verify your Excel file has the exact section headers:
   - "VESSEL INFORMATION"
   - "GENERAL PARTICULARS" 
   - "MANNING REQUIREMENTS"
   - "CERTIFICATES"
   - "OFFICERS & CREW"

### If Section Boundaries Are Not Found:
The parser looks for these exact text strings in your Excel file. Make sure they match exactly (case-sensitive).

### If Column Indices Are -1:
This means the header names don't match what the parser expects. Check the console logs to see what headers were found.

## 📊 Expected Data Structure

Your Excel file should have this structure:

```
Row 1: DATABASE (title)
Row 2: VESSEL INFORMATION (section header)
Row 3: Vessel Name | IMO Number | Company/Owner | Contact No. | Master | Chief Engineer (headers)
Row 4: MV GUARDIAN WAVES | 9876543 | Guardian Waves Inc. | 09171234567 | Capt. John Doe | C/E Jane Smith (data)
...
```

## 🎯 What Should Work Now

The updated parser should now:
- ✅ Detect your combined database structure
- ✅ Find section boundaries automatically
- ✅ Extract vessel information (Name, IMO, Company, Contact, Master, Chief Engineer)
- ✅ Extract general particulars (Type, Tonnage, Year Built, etc.)
- ✅ Extract manning requirements
- ✅ Extract certificates and crew information
- ✅ Auto-fill the vessel form

## 📝 Report Issues

If it still doesn't work, please share:
1. The console logs from the browser
2. Screenshots of any error messages
3. The exact structure of your Excel file

This will help me debug and fix any remaining issues!
