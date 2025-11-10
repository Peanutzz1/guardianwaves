# EmailJS Quick Setup (You're Almost Done!)

## ✅ What You Have:
- Service ID: `service_ikaxb13` ✓
- Template: "One-Time Password" ✓
- View: Desktop ✓

## Next Steps:

### 1. Use the "One-Time Password" Template
- ✅ **Click "One-Time Password"** (already selected)
- ✅ **Click "Use" or "Select"** button
- ✅ The template will open in editor

### 2. Check Template Variables
The template should have a variable for the OTP code. Common names:
- `{{otp_code}}`
- `{{code}}`
- `{{verification_code}}`

**How to check:**
1. In the template editor, look for where it shows `{{code}}` or similar
2. Note the exact variable name (case-sensitive!)

### 3. Customize (Optional)
- Change "Generic Solutions" to "Guardian Waves"
- Update colors/branding if you want
- Save the template

### 4. Get Template ID
1. After saving, you'll see the Template ID
2. It looks like: `template_xxxxxxx`
3. **Copy it!**

### 5. Get Public Key
1. Go to **"Account"** → **"General"**
2. Find **"Public Key"** (looks like: `xxxxxxx_xxxxxxxxxxxx`)
3. **Copy it!**

### 6. Add to .env File
Open `guardianwaves/.env` and add:

```env
REACT_APP_EMAILJS_SERVICE_ID=service_ikaxb13
REACT_APP_EMAILJS_TEMPLATE_ID=template_xxxxxxx
REACT_APP_EMAILJS_PUBLIC_KEY=xxxxxxx_xxxxxxxxxxxx
```

**Replace:**
- `template_xxxxxxx` with your actual Template ID
- `xxxxxxx_xxxxxxxxxxxx` with your actual Public Key

### 7. Update Code if Variable Name is Different

If the template uses `{{code}}` instead of `{{otp_code}}`, we need to update the code.

**Check `guardianwaves/src/services/emailService.js` line 54** - make sure the variable name matches what's in your template!

### 8. Restart React App
```powershell
# Stop (Ctrl+C) and restart:
npm start
```

### 9. Test!
1. Sign in with Google as NEW user
2. Check email - OTP should arrive! 🎉

## Common Variable Names:
- ✅ `{{otp_code}}` - What our code uses
- ✅ `{{code}}` - Common in EmailJS templates
- ✅ `{{verification_code}}` - Alternative

**If your template uses `{{code}}`, tell me and I'll update the code!**

---

## Summary:
1. ✅ Service ID: `service_ikaxb13`
2. ⏳ Template ID: Get from EmailJS (after selecting template)
3. ⏳ Public Key: Get from Account → General
4. ⏳ Add all 3 to `.env` file
5. ⏳ Restart React app
6. ⏳ Test!

You're doing great! Just need the Template ID and Public Key! 🚀

