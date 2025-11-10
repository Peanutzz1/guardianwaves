# Google Cloud Vision API Setup Guide

## 🚀 Quick Setup Steps

### 1. Get Google Cloud Vision API Key
1. Go to: https://console.cloud.google.com/
2. Create a new project or select existing one
3. Enable Vision API:
   - Go to "APIs & Services" → "Library"
   - Search for "Cloud Vision API"
   - Click "Enable"
4. Create API Key:
   - Go to "APIs & Services" → "Credentials"
   - Click "Create Credentials" → "API Key"
   - Copy the API key

### 2. Configure API Key
**Option A: Environment Variable (Recommended)**
1. Create `.env` file in project root:
```bash
REACT_APP_GOOGLE_CLOUD_API_KEY=your_actual_api_key_here
```

**Option B: Direct Configuration**
1. Edit `src/config/ocrConfig.js`
2. Replace `'YOUR_GOOGLE_CLOUD_API_KEY_HERE'` with your actual API key

### 3. Restart Development Server
```bash
npm start
# or
yarn start
```

## 🎯 Expected Results

### Before Google Cloud Vision:
```
❌ "REPUBLEIC-OETHE PHILIPPINES" (garbled)
❌ "MARITIME INDUSTRYAUTHORIEY" (garbled)
❌ "Record Booklississued" (wrong name)
❌ "SepR02027" → "0202-09-30" (wrong date)
```

### After Google Cloud Vision:
```
✅ "REPUBLIC OF THE PHILIPPINES" (clean)
✅ "MARITIME INDUSTRY AUTHORITY" (clean)
✅ "EFREN C. RAMOS" (correct name)
✅ "Sep 30, 2027" (correct date)
```

## 🔍 Console Logs to Look For

**Successful Google Cloud Vision:**
```
🔍 Starting OCR processing for file: SEAMANS ID.jpg
✅ Google Cloud Vision API configured, using Vision API...
📄 Processing document with Google Cloud Vision...
✅ Google Cloud Vision OCR completed. Text length: 3383
📝 Extracted text preview: [Clean, readable text]
```

**Fallback to Tesseract.js:**
```
🔍 Starting OCR processing for file: SEAMANS ID.jpg
❌ Google Cloud Vision API not configured, using fallback...
🔧 Using Tesseract.js fallback OCR
```

## 💰 Cost Information

- **Google Cloud Vision API:** ~$1.50 per 1,000 images
- **First 1,000 images per month:** FREE
- **Your usage:** Likely < 100 images/month = FREE

## 🛡️ Security Notes

- Keep your API key secure
- Don't commit API keys to version control
- Use environment variables for production
- Consider API key restrictions in Google Cloud Console

## 🆘 Troubleshooting

**API Key Not Working:**
1. Check if Vision API is enabled
2. Verify API key is correct
3. Check billing is enabled (required for Vision API)
4. Restart development server

**Still Using Tesseract.js:**
1. Check console for error messages
2. Verify API key format
3. Check network connectivity
4. Verify `.env` file is in project root
