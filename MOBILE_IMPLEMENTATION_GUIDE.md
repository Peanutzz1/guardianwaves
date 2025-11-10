# Flutter Mobile App Implementation Guide

## Cloudinary Integration for Flutter

This guide shows how to implement the same Cloudinary storage system in your Flutter mobile app for consistency with the web application.

### 1. Add Dependencies

Add these dependencies to your `pubspec.yaml`:

```yaml
dependencies:
  cloudinary_flutter: ^1.0.0
  http: ^1.1.0
  image_picker: ^1.0.4
  file_picker: ^6.1.1
```

### 2. Configuration

Use the provided `flutter_cloudinary_config.dart` file in your Flutter project. This ensures consistency with the web app.

### 3. Implementation Example

```dart
import 'package:cloudinary_flutter/cloudinary_flutter.dart';
import 'flutter_cloudinary_config.dart';

class CloudinaryService {
  static final Cloudinary cloudinary = Cloudinary.fromCloudName(CloudinaryConfig.cloudName);
  
  // Upload profile photo
  static Future<CloudinaryResponse> uploadProfilePhoto(
    String userId,
    String filePath,
  ) async {
    return await cloudinary.upload(
      file: filePath,
      resourceType: CloudinaryResourceType.auto,
      folder: CloudinaryConfig.getFolderPath(
        CloudinaryConfig.categoryProfilePhotos,
        {'userId': userId},
      ),
      tags: CloudinaryConfig.generateTags(
        CloudinaryConfig.categoryProfilePhotos,
        {'userId': userId},
      ),
      uploadPreset: CloudinaryConfig.uploadPreset,
    );
  }
  
  // Upload vessel certificate
  static Future<CloudinaryResponse> uploadVesselCertificate(
    String vesselId,
    String certificateId,
    String filePath,
  ) async {
    return await cloudinary.upload(
      file: filePath,
      resourceType: CloudinaryResourceType.auto,
      folder: CloudinaryConfig.getFolderPath(
        CloudinaryConfig.categoryCertificates,
        {
          'vesselId': vesselId,
          'certificateId': certificateId,
          'subfolder': 'certificates',
        },
      ),
      tags: CloudinaryConfig.generateTags(
        CloudinaryConfig.categoryCertificates,
        {
          'vesselId': vesselId,
          'certificateId': certificateId,
        },
      ),
      uploadPreset: CloudinaryConfig.uploadPreset,
    );
  }
  
  // Upload vessel document
  static Future<CloudinaryResponse> uploadVesselDocument(
    String vesselId,
    String documentType,
    String filePath,
  ) async {
    return await cloudinary.upload(
      file: filePath,
      resourceType: CloudinaryResourceType.auto,
      folder: CloudinaryConfig.getFolderPath(
        CloudinaryConfig.categoryVesselDocuments,
        {
          'vesselId': vesselId,
          'documentType': documentType,
          'subfolder': documentType,
        },
      ),
      tags: CloudinaryConfig.generateTags(
        CloudinaryConfig.categoryVesselDocuments,
        {
          'vesselId': vesselId,
          'documentType': documentType,
        },
      ),
      uploadPreset: CloudinaryConfig.uploadPreset,
    );
  }
}
```

### 4. File Upload Widget Example

```dart
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:file_picker/file_picker.dart';
import 'cloudinary_service.dart';

class FileUploadWidget extends StatefulWidget {
  final String category;
  final Map<String, dynamic> metadata;
  final Function(String) onUploadComplete;
  
  const FileUploadWidget({
    Key? key,
    required this.category,
    required this.metadata,
    required this.onUploadComplete,
  }) : super(key: key);

  @override
  _FileUploadWidgetState createState() => _FileUploadWidgetState();
}

class _FileUploadWidgetState extends State<FileUploadWidget> {
  bool _uploading = false;
  double _progress = 0.0;

  Future<void> _pickAndUploadFile() async {
    try {
      // Pick file
      FilePickerResult? result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx'],
      );

      if (result != null) {
        String filePath = result.files.first.path!;
        String fileName = result.files.first.name;
        
        // Validate file
        if (!_validateFile(fileName, result.files.first.size)) {
          _showError('Invalid file type or size');
          return;
        }

        setState(() {
          _uploading = true;
          _progress = 0.0;
        });

        // Upload file
        CloudinaryResponse response = await CloudinaryService.uploadFile(
          filePath,
          widget.category,
          widget.metadata,
        );

        if (response.isSuccessful) {
          widget.onUploadComplete(response.secureUrl);
          _showSuccess('File uploaded successfully');
        } else {
          _showError('Upload failed: ${response.error}');
        }
      }
    } catch (e) {
      _showError('Error: $e');
    } finally {
      setState(() {
        _uploading = false;
        _progress = 0.0;
      });
    }
  }

  bool _validateFile(String fileName, int fileSize) {
    String extension = fileName.split('.').last.toLowerCase();
    List<String> allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx'];
    
    if (!allowedExtensions.contains(extension)) return false;
    if (fileSize > CloudinaryConfig.maxDocumentSize) return false;
    
    return true;
  }

  void _showError(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: Colors.red),
    );
  }

  void _showSuccess(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: Colors.green),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        ElevatedButton(
          onPressed: _uploading ? null : _pickAndUploadFile,
          child: _uploading 
            ? CircularProgressIndicator(value: _progress)
            : Text('Upload File'),
        ),
        if (_uploading)
          LinearProgressIndicator(value: _progress),
      ],
    );
  }
}
```

### 5. Usage Examples

```dart
// Upload profile photo
FileUploadWidget(
  category: CloudinaryConfig.categoryProfilePhotos,
  metadata: {'userId': currentUser.uid},
  onUploadComplete: (url) {
    // Update user profile with new photo URL
    updateUserProfile(photoUrl: url);
  },
)

// Upload vessel certificate
FileUploadWidget(
  category: CloudinaryConfig.categoryCertificates,
  metadata: {
    'vesselId': vesselId,
    'certificateId': certificateId,
    'subfolder': 'certificates',
  },
  onUploadComplete: (url) {
    // Save certificate data to Firestore
    saveCertificateData(certificateId, url);
  },
)
```

### 6. Benefits of This Approach

- **Consistency**: Same folder structure and API as web app
- **Performance**: Cloudinary's CDN for fast image delivery
- **Optimization**: Automatic image optimization for mobile
- **Cost**: Better pricing than Firebase Storage for media
- **Features**: Built-in transformations and optimizations

### 7. Security Considerations

- Use Firebase Auth for user authentication
- Implement proper file validation
- Use Cloudinary's upload presets for security
- Add file size and type restrictions

### 8. Testing

Test the implementation with:
- Different file types (PDF, images, documents)
- Various file sizes
- Network connectivity issues
- Offline scenarios

This implementation ensures your Flutter mobile app has the same file storage system as your web application, providing a consistent user experience across platforms.
