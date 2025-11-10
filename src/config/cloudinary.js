export const cloudinaryConfig = {
  cloudName: 'dqgvmw4u6',
  uploadPreset: 'guardian_waves', // Use the preset you'll create
  folders: {
    base: 'guardian-waves',
    profilePhotos: 'guardian-waves/profile-photos',
    vesselDocuments: 'guardian-waves/vessel-documents',
    certificates: 'guardian-waves/vessel-documents',
    companyDocuments: 'guardian-waves/company-documents',
    tempUploads: 'guardian-waves/temp-uploads'
  },
  // Flutter mobile app will use the same configuration
  mobileConfig: {
    cloudName: 'dqgvmw4u6',
    uploadPreset: 'guardian_waves',
    folders: {
      base: 'guardian-waves',
      profilePhotos: 'guardian-waves/profile-photos',
      vesselDocuments: 'guardian-waves/vessel-documents',
      certificates: 'guardian-waves/vessel-documents',
      companyDocuments: 'guardian-waves/company-documents',
      tempUploads: 'guardian-waves/temp-uploads'
    }
  }
};