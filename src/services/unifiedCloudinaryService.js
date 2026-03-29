/**
 * Unified Cloudinary Service
 * Handles all file uploads for both web and mobile (Flutter) compatibility
 * Provides consistent API across platforms
 */

import { cloudinaryConfig } from '../config/cloudinary';

class UnifiedCloudinaryService {
  constructor() {
    this.cloudName = cloudinaryConfig.cloudName;
    this.uploadPreset = cloudinaryConfig.uploadPreset;
    this.folders = cloudinaryConfig.folders;
  }

  /**
   * Upload file to Cloudinary with organized folder structure
   * @param {File} file - File to upload
   * @param {string} category - Upload category (profile-photos, vessel-documents, etc.)
   * @param {Object} metadata - Additional metadata (userId, vesselId, etc.)
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<Object>} Upload result with URL and metadata
   */
  async uploadFile(file, category, metadata = {}, onProgress = null) {
    try {
      console.log(`🚀 Uploading file: ${file.name} to category: ${category}`);
      
      // Validate file
      if (!this.isValidFile(file)) {
        throw new Error('Invalid file type or size');
      }

      // Get folder path based on category and metadata
      const folderPath = this.getFolderPath(category, metadata);
      
      // Prepare form data
      const formData = new FormData();
      formData.append('file', file);
      
      // Only add upload_preset if it's not empty
      if (this.uploadPreset && this.uploadPreset.trim() !== '') {
        formData.append('upload_preset', this.uploadPreset);
      }
      
      formData.append('folder', folderPath);
      
      // Add metadata tags for better organization
      const tags = this.generateTags(category, metadata);
      if (tags.length > 0) {
        formData.append('tags', tags.join(','));
      }

      // Upload with progress tracking
      const response = await this.uploadWithProgress(
        `https://api.cloudinary.com/v1_1/${this.cloudName}/auto/upload`,
        formData,
        onProgress
      );

      // Parse the response text as JSON
      let data;
      try {
        data = JSON.parse(response.responseText);
      } catch (parseError) {
        console.error('Failed to parse response as JSON:', response.responseText);
        throw new Error(`Invalid response format: ${response.responseText}`);
      }
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      const result = {
        success: true,
        url: data.secure_url,
        publicId: data.public_id,
        resourceType: data.resource_type,
        format: data.format,
        folder: folderPath,
        category: category,
        metadata: metadata,
        uploadedAt: new Date().toISOString()
      };

      console.log('✅ Upload successful:', result);
      return result;

    } catch (error) {
      console.error('❌ Upload failed:', error);
      throw new Error(`Upload failed: ${error.message}`);
    }
  }

  /**
   * Upload profile photo
   */
  async uploadProfilePhoto(userId, file, onProgress = null) {
    return await this.uploadFile(file, 'profile-photos', { userId }, onProgress);
  }

  /**
   * Upload vessel certificate
   */
  async uploadVesselCertificate(vesselId, certificateId, file, onProgress = null) {
    return await this.uploadFile(file, 'certificates', { 
      vesselId, 
      certificateId,
      subfolder: 'certificates'
    }, onProgress);
  }

  /**
   * Upload vessel document (general particulars, manning requirements, etc.)
   */
  async uploadVesselDocument(vesselId, documentType, file, onProgress = null) {
    return await this.uploadFile(file, 'vessel-documents', { 
      vesselId, 
      documentType,
      subfolder: documentType
    }, onProgress);
  }

  /**
   * Upload company document
   */
  async uploadCompanyDocument(companyId, file, onProgress = null) {
    return await this.uploadFile(file, 'company-documents', { companyId }, onProgress);
  }

  /**
   * Upload temporary file (for processing)
   */
  async uploadTempFile(userId, file, onProgress = null) {
    return await this.uploadFile(file, 'temp-uploads', { userId }, onProgress);
  }

  /**
   * Get folder path based on category and metadata
   */
  getFolderPath(category, metadata) {
    const baseFolder = this.folders[category] || this.folders.tempUploads;
    
    switch (category) {
      case 'profile-photos':
        return `${baseFolder}/${metadata.userId}`;
      
      case 'vessel-documents':
      case 'certificates':
        const subfolder = metadata.subfolder || 'documents';
        return `${baseFolder}/${metadata.vesselId}/${subfolder}`;
      
      case 'company-documents':
        return `${baseFolder}/${metadata.companyId}`;
      
      case 'temp-uploads':
        return `${baseFolder}/${metadata.userId}`;
      
      default:
        return baseFolder;
    }
  }

  /**
   * Generate tags for better organization
   */
  generateTags(category, metadata) {
    const tags = [category];
    
    if (metadata.userId) tags.push(`user-${metadata.userId}`);
    if (metadata.vesselId) tags.push(`vessel-${metadata.vesselId}`);
    if (metadata.companyId) tags.push(`company-${metadata.companyId}`);
    if (metadata.documentType) tags.push(metadata.documentType);
    
    return tags;
  }

  /**
   * Upload with progress tracking
   */
  async uploadWithProgress(url, formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      if (onProgress) {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const progress = Math.round((e.loaded / e.total) * 100);
            onProgress(progress, 'Uploading...');
          }
        });
      }
      
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr);
        } else {
          console.error('Upload failed with status:', xhr.status);
          console.error('Response text:', xhr.responseText);
          reject(new Error(`Upload failed with status: ${xhr.status} - ${xhr.responseText}`));
        }
      });
      
      xhr.addEventListener('error', () => {
        reject(new Error('Upload failed due to network error'));
      });
      
      xhr.open('POST', url);
      xhr.send(formData);
    });
  }

  /**
   * Validate file before upload
   */
  isValidFile(file) {
    // Check file type
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv'
    ];

    if (!allowedTypes.includes(file.type)) {
      return false;
    }

    // Check file size (50MB max for Cloudinary)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      return false;
    }

    return true;
  }

  /**
   * Delete file from Cloudinary
   */
  async deleteFile(publicId) {
    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${this.cloudName}/image/destroy`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            public_id: publicId,
            upload_preset: this.uploadPreset
          })
        }
      );

      const data = await response.json();
      return data.result === 'ok';
    } catch (error) {
      console.error('Delete failed:', error);
      return false;
    }
  }

  /**
   * Get file info from URL
   */
  getFileInfo(url) {
    try {
      const urlParts = url.split('/');
      const publicId = urlParts[urlParts.length - 1].split('.')[0];
      const folder = urlParts.slice(-3, -1).join('/');
      
      return {
        publicId,
        folder,
        url
      };
    } catch (error) {
      console.error('Error parsing file info:', error);
      return null;
    }
  }

  /**
   * Generate optimized image URL for mobile
   */
  getOptimizedImageUrl(publicId, options = {}) {
    const {
      width = 'auto',
      height = 'auto',
      quality = 'auto',
      format = 'auto',
      crop = 'scale'
    } = options;

    return `https://res.cloudinary.com/${this.cloudName}/image/upload/w_${width},h_${height},q_${quality},f_${format},c_${crop}/${publicId}`;
  }

  /**
   * Get configuration for Flutter mobile app
   */
  getMobileConfig() {
    return cloudinaryConfig.mobileConfig;
  }
}

const unifiedCloudinaryService = new UnifiedCloudinaryService();
export default unifiedCloudinaryService;
