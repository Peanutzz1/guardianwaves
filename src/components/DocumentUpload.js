import React, { useState } from 'react';
import { uploadToCloudinary } from '../utils/uploadUtils';
import unifiedCloudinaryService from '../services/unifiedCloudinaryService';

const DocumentUpload = ({ onUploadComplete }) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setError('Please upload a PDF or image file');
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      setError('File size should be less than 5MB');
      return;
    }

    try {
      setUploading(true);
      setError(null);
      
      // Simulate progress
      const progressInterval = setInterval(() => {
        setProgress(prev => Math.min(prev + 10, 90));
      }, 500);

      const result = await unifiedCloudinaryService.uploadFile(file, 'vessel-documents', {}, (progress, message) => {
        setProgress(progress);
      });
      
      clearInterval(progressInterval);
      setProgress(100);
      
      onUploadComplete({
        fileName: file.name,
        ...result
      });
      
      // Reset after successful upload
      setTimeout(() => {
        setProgress(0);
        setUploading(false);
      }, 1000);

    } catch (err) {
      setError(err.message);
      setUploading(false);
    }
  };

  return (
    <div className="document-upload">
      <div className="upload-container">
        <input
          type="file"
          onChange={handleFileSelect}
          disabled={uploading}
          accept=".pdf,.jpg,.jpeg,.png"
          className="file-input"
          id="file-input"
        />
        <label htmlFor="file-input" className="upload-label">
          <i className="fas fa-cloud-upload-alt"></i>
          <span>{uploading ? 'Uploading...' : 'Choose File'}</span>
        </label>
      </div>

      {uploading && (
        <div className="progress-bar-container">
          <div className="progress-bar">
            <div 
              className="progress-fill"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <span className="progress-text">{progress}%</span>
        </div>
      )}

      {error && (
        <div className="error-message">
          <i className="fas fa-exclamation-circle"></i>
          {error}
        </div>
      )}
    </div>
  );
};

export default DocumentUpload;
