# Vercel Deployment Guide

## Your project is already linked to Vercel! ✅
Project ID: `prj_IqVTGuqeUjvGW7pmBomMxZSAFC2S`

## Method 1: Git Integration (Recommended - Auto Deploy)

If your Vercel project is connected to GitHub/GitLab/Bitbucket:

1. **Stage your changes:**
   ```bash
   cd guardianwaves
   git add .
   ```

2. **Commit your changes:**
   ```bash
   git commit -m "Update login and about page logos to CGSS Naga logo"
   ```

3. **Push to your repository:**
   ```bash
   git push origin cert-add-button-42262
   ```
   (Or push to your main branch if that's what Vercel is watching)

4. **Vercel will automatically deploy** your changes! Check your Vercel dashboard.

---

## Method 2: Vercel CLI (Direct Deploy)

If you want to deploy directly without pushing to Git:

1. **Install Vercel CLI** (if not already installed):
   ```bash
   npm install -g vercel
   ```

2. **Login to Vercel** (if not already logged in):
   ```bash
   vercel login
   ```

3. **Deploy to production:**
   ```bash
   cd guardianwaves
   vercel --prod
   ```

   Or deploy to preview:
   ```bash
   vercel
   ```

---

## Method 3: Vercel Dashboard

1. Go to [vercel.com](https://vercel.com)
2. Navigate to your project dashboard
3. Click "Deployments" tab
4. Click "Redeploy" on the latest deployment, or
5. Go to Settings → Git and trigger a new deployment

---

## Files Changed (Ready to Deploy)

The following files have been modified and are ready to deploy:

### Logo Changes:
- ✅ `src/LoginForm.js` - Updated login page logos
- ✅ `src/components/LandingPage.js` - Updated About Us section logo
- ✅ `src/style.css` - Updated About Us heading centering
- ✅ `public/cgssnagalogo.jpg` - New logo file (needs to be committed)

### What Changed:
1. Login page now uses `/cgssnagalogo.jpg` instead of `/pcg-logo.png.jpg`
2. About Us section now uses `/cgssnagalogo.jpg` instead of `/pcg-logo.png.jpg`
3. About Us heading and blue line are now center-aligned

---

## Troubleshooting

### If git add fails with lock file error:
```bash
# Remove the lock file manually
rm .git/index.lock
# Then try git add again
```

### If Vercel build fails:
- Check that `cgssnagalogo.jpg` is in the `public/` folder
- Verify the file paths in your code match the actual file names
- Check Vercel build logs for specific errors

### Check Vercel Project Settings:
- Build Command: `npm run build` (default for React)
- Output Directory: `build` (default for Create React App)
- Install Command: `npm install`

---

## Quick Deploy Commands

```bash
# Navigate to project
cd guardianwaves

# If using Git (recommended):
git add .
git commit -m "Update logos to CGSS Naga"
git push

# If using Vercel CLI:
vercel --prod
```

---

## Verify Deployment

After deployment:
1. Visit your Vercel deployment URL
2. Check the login page - should show CGSS Naga logo
3. Navigate to About section - should show CGSS Naga logo with centered heading
