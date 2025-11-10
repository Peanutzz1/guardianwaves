import unifiedCloudinaryService from '../services/unifiedCloudinaryService';

/**
 * Legacy upload function - now uses unified service
 * @deprecated Use unifiedCloudinaryService.uploadFile() directly
 */
export const uploadToCloudinary = async (file, category = 'temp-uploads', metadata = {}) => {
  console.warn('uploadToCloudinary is deprecated. Use unifiedCloudinaryService.uploadFile() instead.');
  
  // For backward compatibility, upload to temp-uploads folder
  return await unifiedCloudinaryService.uploadFile(file, category, metadata);
};

// Export the unified service for new implementations
export { default as unifiedCloudinaryService } from '../services/unifiedCloudinaryService';
