  String? _dateFilter; // For registration date filter
  String _normalizedStatus(Map<String, dynamic> data) {
    final rawStatus = data['submissionStatus'] ??
        data['status'] ??
        data['approvalStatus'] ??
        data['vesselStatus'] ??
        '';
    return rawStatus.toString().toLowerCase();
  }

  bool _isApprovedStatus(Map<String, dynamic> data) {
    return _normalizedStatus(data) == 'approved';
  }

  bool _isSoftDeleted(Map<String, dynamic> data) {
    return data['isSoftDeleted'] == true;
  }

  bool _isArchived(Map<String, dynamic> data) {
    if (data['isArchived'] == true || data['archived'] == true) {
      return true;
    }

    final archivedStatus = (data['archiveStatus'] ?? data['archivedStatus'] ?? '')
        .toString()
        .toLowerCase();
    return archivedStatus == 'archived';
  }

  bool _shouldDisplayVessel(Map<String, dynamic> data) {
    return _isApprovedStatus(data) && !_isSoftDeleted(data) && !_isArchived(data);
  }

  Map<String, int> _calculateStatistics(List<Map<String, dynamic>> vessels) {
    int validCertificates = 0;
    int expiredCertificates = 0;
    int expiringSoon = 0;
    int officersAndCrew = 0;
