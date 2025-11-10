import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import vesselAccessRequestService from '../../services/vesselAccessRequestService';
import { toast } from 'react-toastify';
import '../../styles/vessel-access-request-manager.css';

const VesselAccessRequestManager = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, pending, approved, rejected
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [reviewComments, setReviewComments] = useState('');

  // Load requests on component mount
  useEffect(() => {
    loadRequests();
  }, []);

  // Load requests based on filter
  const loadRequests = async () => {
    setLoading(true);
    try {
      const allRequests = await vesselAccessRequestService.getAllRequests();
      setRequests(allRequests);
    } catch (error) {
      console.error('Error loading requests:', error);
      toast.error('Failed to load access requests');
    } finally {
      setLoading(false);
    }
  };

  // Filter requests based on status and search query
  const filteredRequests = requests.filter(request => {
    // First apply status filter
    if (filter !== 'all' && request.status !== filter) return false;
    
    // Then apply search query if it exists
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      return (
        request.vesselName?.toLowerCase().includes(query) ||
        request.requesterName?.toLowerCase().includes(query) ||
        request.requesterEmail?.toLowerCase().includes(query) ||
        request.position?.toLowerCase().includes(query)
      );
    }
    return true;
  });

  // Handle approve request
  const handleApprove = async (requestId) => {
    setActionLoading(true);
    try {
      const result = await vesselAccessRequestService.approveRequest(
        requestId, 
        user, 
        reviewComments
      );

      if (result.success) {
        toast.success('Access request approved successfully');
        await loadRequests(); // Reload requests
        setShowModal(false);
        setSelectedRequest(null);
        setReviewComments('');
      } else {
        toast.error(result.error || 'Failed to approve request');
      }
    } catch (error) {
      console.error('Error approving request:', error);
      toast.error('Failed to approve request');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle reject request
  const handleReject = async (requestId) => {
    setActionLoading(true);
    try {
      const result = await vesselAccessRequestService.rejectRequest(
        requestId, 
        user, 
        reviewComments
      );

      if (result.success) {
        toast.success('Access request rejected');
        await loadRequests(); // Reload requests
        setShowModal(false);
        setSelectedRequest(null);
        setReviewComments('');
      } else {
        toast.error(result.error || 'Failed to reject request');
      }
    } catch (error) {
      console.error('Error rejecting request:', error);
      toast.error('Failed to reject request');
    } finally {
      setActionLoading(false);
    }
  };

  // Open review modal
  const openReviewModal = (request) => {
    setSelectedRequest(request);
    setReviewComments('');
    setShowModal(true);
  };

  // Close review modal
  const closeModal = () => {
    setShowModal(false);
    setSelectedRequest(null);
    setReviewComments('');
  };

  // Format date
  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Get status badge class
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'pending': return 'status-pending';
      case 'approved': return 'status-approved';
      case 'rejected': return 'status-rejected';
      default: return 'status-pending';
    }
  };

  if (loading) {
    return (
      <div className="vessel-access-request-manager">
        <div className="loading-container">
          <i className="fas fa-spinner fa-spin"></i>
          <p>Loading access requests...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="vessel-access-request-manager">
      <div className="manager-header">
        <h1>Vessel Access Requests</h1>
        <p>Manage crew member requests for vessel access</p>
      </div>

      {/* Filter Tabs */}
      <div className="filter-section">
        <div className="search-bar">
          <input
            type="text"
            placeholder="Search by vessel, requester, email, or position..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          <i className="fas fa-search search-icon"></i>
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({requests.length})
          </button>
          <button
            className={`filter-tab ${filter === 'pending' ? 'active' : ''}`}
            onClick={() => setFilter('pending')}
          >
            Pending ({requests.filter(r => r.status === 'pending').length})
          </button>
          <button
            className={`filter-tab ${filter === 'approved' ? 'active' : ''}`}
            onClick={() => setFilter('approved')}
          >
            Approved ({requests.filter(r => r.status === 'approved').length})
          </button>
          <button
            className={`filter-tab ${filter === 'rejected' ? 'active' : ''}`}
            onClick={() => setFilter('rejected')}
          >
            Rejected ({requests.filter(r => r.status === 'rejected').length})
          </button>
        </div>
      </div>

      {/* Requests List */}
      <div className="requests-list">
        {filteredRequests.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-inbox"></i>
            <h3>No requests found</h3>
            <p>No access requests match the current filter.</p>
          </div>
        ) : (
          filteredRequests.map((request) => (
            <div key={request.id} className="request-card" data-request-id={request.id}>
              <div className="request-header">
                <div className="request-info">
                  <h3>{request.vesselName}</h3>
                  <p className="requester-info">
                    <strong>{request.requesterName}</strong> ({request.requesterEmail})
                  </p>
                  <p className="position-info">
                    <i className="fas fa-user-tag"></i>
                    {request.position}
                  </p>
                </div>
                <div className="request-status">
                  <span className={`status-badge ${getStatusBadgeClass(request.status)}`}>
                    {request.status}
                  </span>
                  <p className="request-date">
                    {formatDate(request.requestedAt)}
                  </p>
                </div>
              </div>

              <div className="request-details">
                <div className="detail-item">
                  <strong>Request Type:</strong> {request.requestType.replace('_', ' ')}
                </div>
                <div className="detail-item">
                  <strong>Additional Info:</strong> {request.additionalInfo}
                </div>
                {request.reviewComments && (
                  <div className="detail-item">
                    <strong>Admin Comments:</strong> {request.reviewComments}
                  </div>
                )}
                {request.reviewedBy && (
                  <div className="detail-item">
                    <strong>Reviewed by:</strong> {request.reviewedBy}
                  </div>
                )}
                {request.reviewedAt && (
                  <div className="detail-item">
                    <strong>Reviewed at:</strong> {formatDate(request.reviewedAt)}
                  </div>
                )}
              </div>

              <div className="request-actions">
                {request.status === 'pending' && (
                  <button
                    className="btn btn-primary"
                    onClick={() => openReviewModal(request)}
                  >
                    <i className="fas fa-gavel"></i>
                    Review Request
                  </button>
                )}
                {request.status !== 'pending' && (
                  <div className="review-info">
                    <span className="review-status">
                      {request.status === 'approved' ? '✅ Approved' : '❌ Rejected'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Review Modal */}
      {showModal && selectedRequest && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Review Vessel Access Request</h2>
              <button className="modal-close" onClick={closeModal} title="Close">
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-body">
              <div className="request-summary">
                <h3>Vessel Access Request Details</h3>
                <div className="summary-grid">
                  <div className="summary-item">
                    <strong>Vessel:</strong> {selectedRequest.vesselName}
                  </div>
                  <div className="summary-item">
                    <strong>Requester:</strong> {selectedRequest.requesterName}
                  </div>
                  <div className="summary-item">
                    <strong>Email:</strong> {selectedRequest.requesterEmail}
                  </div>
                  <div className="summary-item">
                    <strong>Position:</strong> {selectedRequest.position}
                  </div>
                  <div className="summary-item">
                    <strong>Request Type:</strong> {selectedRequest.requestType.replace('_', ' ')}
                  </div>
                  <div className="summary-item">
                    <strong>Requested:</strong> {formatDate(selectedRequest.requestedAt)}
                  </div>
                </div>
              </div>

              <div className="additional-info">
                <h4>Additional Information</h4>
                <p>{selectedRequest.additionalInfo}</p>
              </div>

              <div className="review-comments">
                <label htmlFor="reviewComments">
                  Review Comments <span className="required">*</span>
                </label>
                <textarea
                  id="reviewComments"
                  value={reviewComments}
                  onChange={(e) => setReviewComments(e.target.value)}
                  placeholder="Add your review comments..."
                  rows={4}
                  className="form-input"
                />
              </div>
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={closeModal}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => handleReject(selectedRequest.id)}
                disabled={actionLoading || !reviewComments.trim()}
              >
                {actionLoading ? (
                  <i className="fas fa-spinner fa-spin"></i>
                ) : (
                  <i className="fas fa-times"></i>
                )}
                Reject Request
              </button>
              <button
                className="btn btn-success"
                onClick={() => handleApprove(selectedRequest.id)}
                disabled={actionLoading || !reviewComments.trim()}
              >
                {actionLoading ? (
                  <i className="fas fa-spinner fa-spin"></i>
                ) : (
                  <i className="fas fa-check"></i>
                )}
                Approve Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VesselAccessRequestManager;
