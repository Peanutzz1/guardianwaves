// Flutter Cloudinary Configuration
// This file can be used in your Flutter mobile app for consistent configuration

class CloudinaryConfig {
  static const String cloudName = 'dqgvmw4u6';
  static const String uploadPreset = 'guardian_waves';
  
  // Folder structure - matches web app exactly
  static const Map<String, String> folders = {
    'base': 'guardian-waves',
    'profilePhotos': 'guardian-waves/profile-photos',
    'vesselDocuments': 'guardian-waves/vessel-documents',
    'certificates': 'guardian-waves/vessel-documents',
    'companyDocuments': 'guardian-waves/company-documents',
    'tempUploads': 'guardian-waves/temp-uploads',
  };
  
  // Upload categories
  static const String categoryProfilePhotos = 'profile-photos';
  static const String categoryVesselDocuments = 'vessel-documents';
  static const String categoryCertificates = 'certificates';
  static const String categoryCompanyDocuments = 'company-documents';
  static const String categoryTempUploads = 'temp-uploads';
  
  // File type validation
  static const List<String> allowedImageTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
  ];
  
  static const List<String> allowedDocumentTypes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
  ];
  
  // Max file sizes (in bytes)
  static const int maxImageSize = 10 * 1024 * 1024; // 10MB
  static const int maxDocumentSize = 50 * 1024 * 1024; // 50MB
  
  // Get folder path for specific category and metadata
  static String getFolderPath(String category, Map<String, dynamic> metadata) {
    String baseFolder = folders[category] ?? folders['tempUploads']!;
    
    switch (category) {
      case categoryProfilePhotos:
        return '$baseFolder/${metadata['userId']}';
      
      case categoryVesselDocuments:
      case categoryCertificates:
        String subfolder = metadata['subfolder'] ?? 'documents';
        return '$baseFolder/${metadata['vesselId']}/$subfolder';
      
      case categoryCompanyDocuments:
        return '$baseFolder/${metadata['companyId']}';
      
      case categoryTempUploads:
        return '$baseFolder/${metadata['userId']}';
      
      default:
        return baseFolder;
    }
  }
  
  // Generate tags for better organization
  static List<String> generateTags(String category, Map<String, dynamic> metadata) {
    List<String> tags = [category];
    
    if (metadata['userId'] != null) tags.add('user-${metadata['userId']}');
    if (metadata['vesselId'] != null) tags.add('vessel-${metadata['vesselId']}');
    if (metadata['companyId'] != null) tags.add('company-${metadata['companyId']}');
    if (metadata['documentType'] != null) tags.add(metadata['documentType']);
    
    return tags;
  }
  
  // Validate file type
  static bool isValidFileType(String mimeType, bool isImage) {
    if (isImage) {
      return allowedImageTypes.contains(mimeType);
    } else {
      return allowedDocumentTypes.contains(mimeType);
    }
  }
  
  // Validate file size
  static bool isValidFileSize(int fileSize, bool isImage) {
    if (isImage) {
      return fileSize <= maxImageSize;
    } else {
      return fileSize <= maxDocumentSize;
    }
  }
}

// Example usage in Flutter:
/*
import 'package:cloudinary_flutter/cloudinary_flutter.dart';

class CloudinaryService {
  static final Cloudinary cloudinary = Cloudinary.fromCloudName(CloudinaryConfig.cloudName);
  
  static Future<CloudinaryResponse> uploadFile(
    String filePath,
    String category,
    Map<String, dynamic> metadata,
  ) async {
    final folderPath = CloudinaryConfig.getFolderPath(category, metadata);
    final tags = CloudinaryConfig.generateTags(category, metadata);
    
    return await cloudinary.upload(
      file: filePath,
      resourceType: CloudinaryResourceType.auto,
      folder: folderPath,
      tags: tags,
      uploadPreset: CloudinaryConfig.uploadPreset,
    );
  }
  
  static Future<CloudinaryResponse> uploadProfilePhoto(
    String userId,
    String filePath,
  ) async {
    return await uploadFile(
      filePath,
      CloudinaryConfig.categoryProfilePhotos,
      {'userId': userId},
    );
  }
  
  static Future<CloudinaryResponse> uploadVesselCertificate(
    String vesselId,
    String certificateId,
    String filePath,
  ) async {
    return await uploadFile(
      filePath,
      CloudinaryConfig.categoryCertificates,
      {
        'vesselId': vesselId,
        'certificateId': certificateId,
        'subfolder': 'certificates',
      },
    );
  }
}
*/
