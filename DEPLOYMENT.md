# GuardianWaves Deployment Guide

## Overview
This guide explains how to deploy the GuardianWaves application to Firebase Hosting, moving it from localhost to a production environment.

## Prerequisites
1. Install Firebase CLI globally:
```bash
npm install -g firebase-tools
```

2. Login to Firebase:
```bash
firebase login
```

## Deployment Steps

### 1. Initial Setup
1. Clone the repository:
```bash
git clone https://github.com/your-org/guardianwaves.git
cd guardianwaves
```

2. Install dependencies:
```bash
npm install
```

### 2. Configure Firebase
1. Initialize Firebase:
```bash
firebase init
```

2. Select the following features:
- Hosting
- Firestore
- Storage
- Emulators (optional)

3. Choose your Firebase project:
- Select `guardianwaves-68df1`

### 3. Deploy to Staging
Test your changes in a staging environment first:
```bash
npm run deploy:staging
```

Your staging site will be available at: https://guardianwaves-staging.web.app

### 4. Deploy to Production
Once testing is complete, deploy to production:
```bash
npm run deploy:prod
```

Your production site will be available at: https://guardianwaves-68df1.web.app

## Post-Deployment Verification
1. Visit your deployed site
2. Test all critical features:
   - User authentication
   - Vessel access requests
   - Document uploads
   - Admin functions
3. Monitor Firebase Console for any errors

## Troubleshooting
If you encounter issues:

1. Check Firebase Console for errors
2. Verify your Firebase configuration
3. Check browser console for client-side errors
4. Review Firebase Hosting logs:
```bash
firebase hosting:log
```

## Rollback
To rollback to a previous version:
```bash
firebase hosting:clone VERSION_ID
```

## Support
For deployment issues, contact the DevOps team or refer to the Firebase Hosting documentation.
