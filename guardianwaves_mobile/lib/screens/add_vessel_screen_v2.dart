import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/shipping_companies.dart';
import '../providers/auth_provider.dart';
import '../services/cloudinary_service.dart';
import '../services/data_extraction_service.dart';
import '../services/ocr_service.dart';
import '../widgets/vessel_submission_success_dialog.dart';
import 'approval_status_screen.dart';

class AddVesselScreenV2 extends StatefulWidget {
  Timer? _debounceTimer;
  Timer? _draftSaveDebounce;
  Timer? _draftSaveDebounce;
  late final Map<String, String> _companyNameToCode; // For O(1) code lookup
  static const String _draftStorageKey = 'add_vessel_form_v2_draft';
  bool _isRestoringDraft = false;
  bool _shouldPersistDraftOnDispose = true;
  late final List<TextEditingController> _step1Controllers;

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _draftSaveDebounce?.cancel();
    _draftSaveDebounce?.cancel();
    for (final controller in _step1Controllers) {
      controller.removeListener(_onDraftFieldChanged);
    }
    if (_shouldPersistDraftOnDispose) {
      unawaited(_saveDraft());
    }
      _vesselNameController.dispose();
      _officialNumberController.dispose();
    _shippingCodeController.dispose();
    _contactNumberController.dispose();
    _masterController.dispose();
    _chiefEngineerController.dispose();
    _typeOfShipController.dispose();
    _grossTonnageController.dispose();
    _netTonnageController.dispose();
    _placeBuiltController.dispose();
    _yearBuiltController.dispose();
    _builderController.dispose();
    _lengthController.dispose();
    _homeportController.dispose();
    _numberOfEnginesController.dispose();
    _kilowattController.dispose();
    _authorizedCrewController.dispose();
    _othersNumberController.dispose();
    _philippineRegistryDateController.dispose();
    _ownershipDateController.dispose();
    _tonnageDateController.dispose();
    super.dispose();
  }

  Future<bool> _validateStep3() async {
    // Batch all errors in a single setState call
    String? authorizedCrewError;
    String? othersNumberError;

    bool hasErrors = false;

    // Validate Authorized Crew
    final authorizedCrew = int.tryParse(_authorizedCrewController.text);
    if (authorizedCrew == null || authorizedCrew <= 0) {
      authorizedCrewError = 'Authorized crew must be a positive number';
      hasErrors = true;
    }

    // Validate Others Number
    final othersNumber = int.tryParse(_othersNumberController.text);
    if (othersNumber == null || othersNumber < 0) {
      othersNumberError = 'Others number must be 0 or more';
      hasErrors = true;
    }

    // Update all errors in a single setState call
    setState(() {
      _authorizedCrewError = authorizedCrewError;
      _othersNumberError = othersNumberError;
    });

    return !hasErrors;
  }

  Future<bool> _validateStep4() async {
    final certificateConfigs = [
      {
        'id': 'philippineRegistry',
        'date': _philippineRegistryDateController.text.trim(),
      },
      {
        'id': 'ownership',
        'date': _ownershipDateController.text.trim(),
      },
      {
        'id': 'tonnage',
        'date': _tonnageDateController.text.trim(),
      },
    ];

    final invalidDates = <String>[];
    final missingFiles = <String>[];

    for (final config in certificateConfigs) {
      final certId = config['id'] as String;
      final dateIssued = (config['date'] as String).trim();
      final label = _noExpiryCertificateLabels[certId] ?? certId;
      final status = _calculateValidityStatus(dateIssued);

      if (status != 'VALID') {
        invalidDates.add(label);
        continue;
      }

      if (!_hasNoExpirySupportingFile(certId)) {
        missingFiles.add(label);
      }
    }

    if (invalidDates.isNotEmpty || missingFiles.isNotEmpty) {
      setState(() {});

      final messages = <String>[];
      if (invalidDates.isNotEmpty) {
        messages.add(
          'Set a valid issued date (today or a past date) for: ${invalidDates.join(', ')}.',
        );
      }
      if (missingFiles.isNotEmpty) {
        messages.add(
          'Upload supporting files for: ${missingFiles.join(', ')}.',
        );
      }

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(messages.join('\n')),
          backgroundColor: Colors.red,
        ),
      );
      return false;
    }

    return true;
  }

  Future<bool> _validateStep5() async {
    final missingSections = <String>{};
    final issues = <String>{};

    // Validate SIRB entries
    if (_sirbMembers.isEmpty) {
      missingSections.add('SIRB');
    } else {
      var missingName = false;
      var missingPosition = false;
      var missingExpiry = false;
      var invalidExpiry = false;
      var missingFile = false;

      for (final member in _sirbMembers) {
        final name = member['name']?.toString().trim() ?? '';
        final position = member['position']?.toString().trim() ?? '';
        final expiry = member['dateExpiry']?.toString().trim() ?? '';

        if (name.isEmpty) missingName = true;
        if (position.isEmpty) missingPosition = true;
        if (expiry.isEmpty) {
          missingExpiry = true;
        } else if (_parseDate(expiry) == null) {
          invalidExpiry = true;
        }
        if (!_hasSupportingFile(member, _sirbFiles)) missingFile = true;
      }

      if (missingName) {
        issues.add('Provide a name for each SIRB entry.');
      }
      if (missingPosition) {
        issues.add('Select a position for each SIRB entry.');
      }
      if (missingExpiry) {
        issues.add('Set an expiry date for each SIRB entry.');
      }
      if (invalidExpiry) {
        issues.add('Use valid expiry dates for all SIRB entries.');
      }
      if (missingFile) {
        issues.add('Upload the supporting SIRB file for each entry.');
      }
    }

    // Validate Certificate of Competency entries
    if (_competencyCertificates.isEmpty) {
      missingSections.add('Certificate of Competency');
    } else {
      var missingName = false;
      var missingPosition = false;
      var missingExpiry = false;
      var invalidExpiry = false;
      var missingFile = false;

      for (final cert in _competencyCertificates) {
        final name = cert['name']?.toString().trim() ?? '';
        final position = cert['position']?.toString().trim() ?? '';
        final expiry = cert['dateExpiry']?.toString().trim() ?? '';

        if (name.isEmpty) missingName = true;
        if (position.isEmpty) missingPosition = true;
        if (expiry.isEmpty) {
          missingExpiry = true;
        } else if (_parseDate(expiry) == null) {
          invalidExpiry = true;
        }
        if (!_hasSupportingFile(cert, _competencyFiles)) missingFile = true;
      }

      if (missingName) {
        issues.add('Provide a name for each Certificate of Competency entry.');
      }
      if (missingPosition) {
        issues.add('Select a position for each Certificate of Competency entry.');
      }
      if (missingExpiry) {
        issues.add('Set an expiry date for each Certificate of Competency entry.');
      }
      if (invalidExpiry) {
        issues.add('Use valid expiry dates for all Certificate of Competency entries.');
      }
      if (missingFile) {
        issues.add('Upload the supporting Certificate of Competency file for each entry.');
      }
    }

    // Validate License entries
    if (_competencyLicenses.isEmpty) {
      missingSections.add('License');
    } else {
      var missingLicenseType = false;
      var missingName = false;
      var missingExpiry = false;
      var invalidExpiry = false;
      var missingFile = false;

      for (final license in _competencyLicenses) {
        final licenseType = license['licenseType']?.toString().trim() ?? '';
        final name = license['name']?.toString().trim() ?? '';
        final expiry = license['dateExpiry']?.toString().trim() ?? '';

        if (licenseType.isEmpty) missingLicenseType = true;
        if (name.isEmpty) missingName = true;
        if (expiry.isEmpty) {
          missingExpiry = true;
        } else if (_parseDate(expiry) == null) {
          invalidExpiry = true;
        }
        if (!_hasSupportingFile(license, _licenseFiles)) missingFile = true;
      }

      if (missingLicenseType) {
        issues.add('Provide a license type for each License entry.');
      }
      if (missingName) {
        issues.add('Provide a name for each License entry.');
      }
      if (missingExpiry) {
        issues.add('Set an expiry date for each License entry.');
      }
      if (invalidExpiry) {
        issues.add('Use valid expiry dates for all License entries.');
      }
      if (missingFile) {
        issues.add('Upload the supporting License file for each entry.');
      }
    }

    if (missingSections.isNotEmpty || issues.isNotEmpty) {
      final messages = <String>[];
      if (missingSections.isNotEmpty) {
        messages.add('Add at least one entry for: ${missingSections.join(', ')}.');
      }
      messages.addAll(issues);

      _showErrorDialog('Complete Crew Details', messages.join('\n'));
      return false;
    }

    return true;
  }

  Future<void> _continue() async {
    // Validate current step before continuing
    if (_currentStep == 0) {
      final isValid = await _validateStep1();
      if (!isValid) {
        return; // Don't proceed if validation fails
      }
    } else if (_currentStep == 1) {
      final isValid = await _validateStep2();
      if (!isValid) {
        return; // Don't proceed if validation fails
      }
    } else if (_currentStep == 2) {
      final isValid = await _validateStep3();
      if (!isValid) {
        return; // Don't proceed if validation fails
      }
    }

    if (_currentStep == 3 && !_isEditMode) {
      final isValid = await _validateStep4();
      if (!isValid) {
        return; // Don't proceed if validation fails
      }
    }

    if (_isEditMode) {
      if (_currentStep < 2) {
        setState(() => _currentStep += 1);
      }
    } else {
      if (_currentStep < 4) {
        setState(() => _currentStep += 1);
      }
    }
  }

  Map<String, String> _noExpiryFiles = {}; // certificate type -> file path

  final List<String> _licenses = [
    '2ND MATE',
    '2ND MARINE ENGINEER',
    '3RD MATE',
    '3RD MARINE ENGINEER',
    '4TH MARINE ENGINEER',
    'BOAT CAPTAIN 2',
    'BOAT CAPTAIN 1',
    'CHIEF MATE',
    'CHIEF ENGINEER',
    'MAJOR PATRON',
    'MINOR PATRON',
    'MARINE DIESEL MECHANIC 2',
    'MARINE DIESEL MECHANIC 1',
    'MARINE ENGINE MECHANIC 3',
    'MARINE ENGINE MECHANIC 2',
    'MARINE ENGINE MECHANIC 1',
    'MOTORMAN',
    'MASTER MARINER',
    'OIC-NAVIGATIONAL WATCH',
    'OIC-ENGINEERING WATCH',
  ];

  static const Map<String, String> _noExpiryCertificateLabels = {
    'philippineRegistry': 'Certificate of Philippine Registry',
    'ownership': 'Certificate of Ownership',
    'tonnage': 'Tonnage Measurement',
  };

  static const Map<String, String> _noExpiryCertificateTypes = {
    'philippineRegistry': 'CERTIFICATE OF PHILIPPINE REGISTRY',
    'ownership': 'CERTIFICATE OF OWNERSHIP',
    'tonnage': 'TONNAGE MEASUREMENT',
  };

  static const Map<String, String> _noExpiryLegacyFileKeys = {
    'philippineRegistry': 'philippineRegistryFileUrl',
    'ownership': 'ownershipFileUrl',
    'tonnage': 'tonnageFileUrl',
  };

  String _calculateValidityStatus(String dateIssued) {
    if (dateIssued.isEmpty) return 'NOT SET';

    try {
      final parts = dateIssued.split('/');
      if (parts.length == 3) {
        final day = int.parse(parts[0]);
        final month = int.parse(parts[1]);
        final year = int.parse(parts[2]);

        // Validate date values are reasonable
        if (day < 1 ||
            day > 31 ||
            month < 1 ||
            month > 12 ||
            year < 1900 ||
            year > 2100) {
          return 'INVALID';
        }

        // For NO EXPIRY certificates, ensure the issued date is not in the future
        final issuedDate = DateTime(year, month, day);
        final normalizedIssuedDate =
            DateTime(issuedDate.year, issuedDate.month, issuedDate.day);
        final today = DateTime.now();
        final normalizedToday = DateTime(today.year, today.month, today.day);

        final isExactMatch = issuedDate.year == year &&
            issuedDate.month == month &&
            issuedDate.day == day;

        if (isExactMatch && !normalizedIssuedDate.isAfter(normalizedToday)) {
          return 'VALID';
        } else {
          return 'INVALID';
        }
      }
    } catch (e) {
      return 'INVALID';
    }
    return 'NOT SET';
  }

  bool _isNullOrEmpty(Object? value) {
    if (value == null) return true;
    final stringValue = value.toString().trim();
    return stringValue.isEmpty;
  }

  bool _hasNoExpirySupportingFile(String certId) {
    final localPath = _noExpiryFiles[certId];
    if (localPath != null && localPath.trim().isNotEmpty) {
      return true;
    }

    if (_isEditMode && widget.vesselData != null) {
      final docs = widget.vesselData!['noExpiryDocs'] as List? ?? [];
      final firestoreType = _noExpiryCertificateTypes[certId];
      if (firestoreType != null) {
        for (final doc in docs) {
          final type = doc['certificateType']?.toString();
          if (type == firestoreType) {
            final url = doc['url'] ??
                doc['certificateFileUrl'] ??
                doc['fileUrl'];
            if (!_isNullOrEmpty(url)) {
              return true;
            }
          }
        }
      }

      final legacyKey = _noExpiryLegacyFileKeys[certId];
      if (legacyKey != null) {
        final legacyUrl = widget.vesselData![legacyKey];
        if (!_isNullOrEmpty(legacyUrl)) {
          return true;
        }
      }
    }

    return false;
  }

  bool _hasSupportingFile(Map<String, dynamic> item, Map<String, String> localFiles) {
    final id = item['id']?.toString();
    if (id != null) {
      final localPath = localFiles[id];
      if (localPath != null && localPath.trim().isNotEmpty) {
        return true;
      }
    }

    const possibleKeys = ['fileUrl', 'certificateFileUrl', 'url', 'documentUrl'];
    for (final key in possibleKeys) {
      final value = item[key];
      if (value != null && value.toString().trim().isNotEmpty) {
        return true;
      }
    }

    return false;
  }
 
  DateTime? _parseDate(String dateStr) {
     if (dateStr.isEmpty) return null;