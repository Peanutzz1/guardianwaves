# Validation Testing Guide

## Issue: Validation Not Appearing After Server Restart

### Quick Fix Steps:

#### 1. **Hard Refresh the Browser** (Most Common Solution)
   - **Windows/Linux**: `Ctrl + Shift + R` or `Ctrl + F5`
   - **Mac**: `Cmd + Shift + R`
   - This clears the cached JavaScript and CSS files

#### 2. **Clear Browser Cache Completely**
   - Chrome: `Ctrl + Shift + Delete` → Select "Cached images and files" → Clear data
   - Then restart the browser

#### 3. **Restart Development Server Properly**
```bash
# Stop the current server (Ctrl + C)
# Then run:
npm start
```

#### 4. **Check Browser Console for Validation Logs**
When you click "Next" without filling fields, you should see in the console:
```
Next button clicked for step: 1
Form data before validation: {vesselType: "", vesselName: "", ...}
Validation errors: {vesselType: "Vessel type is required", ...}
Validation failed: Vessel type is required
Vessel name is required
...
```

---

## Test Validation is Working:

### Step 1 - Vessel Information Test

1. **Open the vessel form** (Add New Vessel)
2. **Leave all fields empty**
3. **Click "Next" button**

**Expected Result:**
- ❌ Form should NOT move to Step 2
- ✅ Error messages should appear in RED below each field:
  - "Vessel type is required"
  - "Vessel name is required"
  - "IMO number is required"
  - "Company/Owner is required"
  - "Shipping Code is required"
  - "Contact number is required"
  - "Master name is required"
  - "Chief Engineer name is required"

4. **Check Browser Console** (F12) - Should show:
```
Next button clicked for step: 1
Validation errors: {vesselType: "Vessel type is required", ...}
Validation failed, staying on current step
```

---

## Specific Field Tests:

### IMO Number Test:
1. Enter: "123" → Click Next
   - ❌ Error: "Invalid IMO number (enter exactly 7 digits or 'NA'/'N.A')"
2. Enter: "1234567" → Click Next
   - ✅ Valid (should pass if other fields filled)
3. Enter: "NA" → Click Next
   - ✅ Valid (should pass if other fields filled)

### Contact Number Test:
1. Enter: "123" → Click Next
   - ❌ Error: "Contact number is too short..."
2. Enter: "09171234567" → Click Next
   - ✅ Valid (auto-converts to +63 917 123 4567)
3. Enter: "+63 917 123 4567" → Click Next
   - ✅ Valid
4. Enter: "9171234567" → Click Next
   - ✅ Valid

---

## If Validation Still Not Working:

### Check 1: Verify Files Were Saved
```bash
cd C:\Users\eljun\Desktop\GuardianWaves\guardianwaves
git status
```
Should show modified files.

### Check 2: Check for Compilation Errors
Look at the terminal where `npm start` is running:
- ✅ Should say "Compiled successfully"
- ❌ If errors appear, the validation won't load

### Check 3: Check Browser Console for Errors
Press F12 → Console tab
- Look for any RED error messages
- Common issues:
  - "Cannot read property of undefined"
  - "Module not found"

### Check 4: Verify the handleNext Function
Open Browser Console (F12) and run:
```javascript
// This should log the validation function
console.log(document.querySelector('.next-btn'));
```

---

## Nuclear Option: Complete Reset

If nothing works:

```bash
# 1. Stop dev server (Ctrl + C)

# 2. Clear node modules and reinstall
rmdir /s /q node_modules
rmdir /s /q build
del package-lock.json
npm install

# 3. Clear browser cache completely
# Chrome: Settings → Privacy → Clear browsing data → Cached images and files

# 4. Restart dev server
npm start

# 5. Hard refresh browser
# Ctrl + Shift + R (Windows) or Cmd + Shift + R (Mac)
```

---

## Validation Implementation Checklist:

✅ All validation rules implemented in `VesselForm.js` (lines 1042-1617)
✅ Shipping Code field added to UI (line 6070-6083)
✅ Error messages display for all fields
✅ `setValidation(errors)` called at line 1599
✅ `handleNext` function calls `validateCurrentStep()` at line 888
✅ Validation prevents navigation when errors exist (line 890-903)

---

## Common Issues and Solutions:

### Issue 1: "Validation shows but doesn't prevent navigation"
**Solution**: Check if `handleNext` is being called. Line 9310 should call `handleNext()`.

### Issue 2: "No validation errors appear at all"
**Solution**: 
1. Hard refresh browser (Ctrl + Shift + R)
2. Check console for errors
3. Verify `setValidation(errors)` is being called

### Issue 3: "Validation works for some fields but not others"
**Solution**: Check specific field names match between:
- Form state (line 110-286)
- Validation logic (line 1042-1596)
- UI rendering (line 5963-6214)

---

## Debug Mode:

Add this to see validation in action:

1. Open Browser Console (F12)
2. Before clicking "Next", run:
```javascript
// This will show current form state
console.log('Current form:', window.localStorage);
```

3. Click "Next" and watch console for:
```
Next button clicked for step: 1
Form data before validation: {...}
Validating step: 1 Form data: {...}
Validation errors: {...}
```

If you see these logs, validation IS working!

---

## Contact Information:

If validation still doesn't work after trying all steps above, provide:
1. Screenshot of browser console (F12)
2. Screenshot of the form with fields empty after clicking "Next"
3. Terminal output where `npm start` is running


