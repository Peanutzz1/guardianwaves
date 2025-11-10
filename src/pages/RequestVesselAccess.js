import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import VesselAccessRequestForm from '../components/VesselAccessRequestForm';
import vesselAccessRequestService from '../services/vesselAccessRequestService';
import { toast } from 'react-toastify';
import ClientLayout from '../components/ClientLayout';
import '../styles/request-vessel-access.css';

const RequestVesselAccess = () => {
  const { user } = useAuth();
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [userRequests, setUserRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch user's existing access requests
  useEffect(() => {
    const fetchUserRequests = async () => {
      if (user) {
        try {
          setLoading(true);
          const requests = await vesselAccessRequestService.getUserRequests(user.uid);
          setUserRequests(requests);
        } catch (error) {
          console.error('Error fetching user requests:', error);
          toast.error('Failed to load your access requests');
        } finally {
          setLoading(false);
        }
      }
    };

    fetchUserRequests();
  }, [user]);

  const handleRequestSuccess = (requestId) => {
    toast.success('Vessel access request submitted successfully!');
    setShowRequestForm(false);
    // Refresh the requests list
    const fetchUserRequests = async () => {
      try {
        const requests = await vesselAccessRequestService.getUserRequests(user.uid);
        setUserRequests(requests);
      } catch (error) {
        console.error('Error refreshing requests:', error);
      }
    };
    fetchUserRequests();
  };

  const handleDeleteRequest = async (requestId) => {
    if (window.confirm('Are you sure you want to delete this request? This action cannot be undone.')) {
      try {
        const result = await vesselAccessRequestService.deleteRequest(requestId, user.uid);
        if (result.success) {
          toast.success('Request deleted successfully');
          // Refresh the requests list
          const requests = await vesselAccessRequestService.getUserRequests(user.uid);
          setUserRequests(requests);
        } else {
          toast.error(result.error || 'Failed to delete request');
        }
      } catch (error) {
        console.error('Error deleting request:', error);
        toast.error('Failed to delete request');
      }
    }
  };

  const handleViewDetails = (request) => {
    // Create a detailed view modal or expand the card
    const details = `
Vessel: ${request.vesselName}
Request Type: ${getRequestTypeDisplay(request.requestType)}
Position: ${request.position}
Status: ${request.status}
Submitted: ${new Date(request.createdAt).toLocaleDateString()}
${request.message ? `Message: ${request.message}` : ''}
${request.adminComments ? `Admin Comments: ${request.adminComments}` : ''}
    `;
    alert(details);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <span className="status-badge pending">⏳ Pending Review</span>;
      case 'approved':
        return <span className="status-badge approved">✅ Access Granted</span>;
      case 'rejected':
        return <span className="status-badge rejected">❌ Request Denied</span>;
      default:
        return <span className="status-badge unknown">❓ Unknown</span>;
    }
  };

  const getRequestTypeDisplay = (requestType) => {
    switch (requestType) {
      case 'crew_access':
        return 'Crew Access';
      case 'crew_change':
        return 'Crew Change';
      case 'temporary_access':
        return 'Temporary Access';
      default:
        return requestType;
    }
  };


  return (
    <ClientLayout>
      <div className="request-vessel-access-page">
        <div className="page-header">
          <h1>🔑 Request Vessel Access</h1>
          <p>Request access to existing vessels for crew operations, crew changes, or temporary access.</p>
        </div>

      <div className="page-content">
        {/* Action Section */}
        <div className="action-section">
          <div className="action-card">
            <div className="card-icon">
              <i className="fas fa-hand-paper"></i>
            </div>
            <div className="card-content">
              <h3>Request Access to Existing Vessel</h3>
              <p>Need access to a vessel that's already registered? Submit a request for admin approval.</p>
              <button 
                className="btn btn-primary"
                onClick={() => setShowRequestForm(true)}
              >
                <i className="fas fa-plus"></i>
                Submit Access Request
              </button>
            </div>
          </div>
        </div>

        {/* User's Access Requests */}
        <div className="requests-section">
          <div className="section-header">
            <h2>📋 My Access Requests</h2>
            <p>Track the status of your vessel access requests</p>
          </div>

          {userRequests.length === 0 ? (
            <div className="no-requests">
              <div className="no-requests-icon">
                <i className="fas fa-inbox"></i>
              </div>
              <h3>No Access Requests Yet</h3>
              <p>You haven't submitted any vessel access requests. Click the button above to get started.</p>
            </div>
          ) : (
            <div className="requests-list">
              {userRequests.map((request) => (
                <div key={request.id} className={`request-card ${request.status}`}>
                  <div className="request-header">
                    <div className="vessel-info">
                      <h3>{request.vesselName}</h3>
                      <p className="vessel-type">{getRequestTypeDisplay(request.requestType)}</p>
                    </div>
                    {getStatusBadge(request.status)}
                  </div>
                  
                  <div className="request-details">
                    <div className="detail-row">
                      <span className="label">Your Position:</span>
                      <span className="value">{request.position}</span>
                    </div>
                    <div className="detail-row">
                      <span className="label">Submitted:</span>
                      <span className="value">{new Date(request.createdAt).toLocaleDateString()}</span>
                    </div>
                    {request.updatedAt !== request.createdAt && (
                      <div className="detail-row">
                        <span className="label">Last Updated:</span>
                        <span className="value">{new Date(request.updatedAt).toLocaleDateString()}</span>
                      </div>
                    )}
                    {request.message && (
                      <div className="detail-row">
                        <span className="label">Message:</span>
                        <span className="value">{request.message}</span>
                      </div>
                    )}
                    {request.adminComments && (
                      <div className="detail-row admin-comments">
                        <span className="label">Admin Comments:</span>
                        <span className="value">{request.adminComments}</span>
                      </div>
                    )}
                  </div>

                  <div className="request-actions">
                    <button 
                      className="action-btn view-btn"
                      onClick={() => handleViewDetails(request)}
                      title="View Details"
                    >
                      <i className="fas fa-eye"></i>
                      View Details
                    </button>
                    
                    {request.status === 'pending' && (
                      <button 
                        className="action-btn delete-btn"
                        onClick={() => handleDeleteRequest(request.id)}
                        title="Delete Request"
                      >
                        <i className="fas fa-trash"></i>
                        Delete
                      </button>
                    )}
                    
                    {request.status === 'approved' && (
                      <button 
                        className="action-btn success-btn"
                        onClick={() => handleViewDetails(request)}
                        title="Access Granted"
                      >
                        <i className="fas fa-check-circle"></i>
                        Access Granted
                      </button>
                    )}
                    
                    {request.status === 'rejected' && (
                      <button 
                        className="action-btn info-btn"
                        onClick={() => handleViewDetails(request)}
                        title="View Rejection Reason"
                      >
                        <i className="fas fa-info-circle"></i>
                        View Reason
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Request Form Modal */}
      {showRequestForm && (
        <div className="modal-overlay" onClick={() => setShowRequestForm(false)}>
          <div className="modal-content request-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Request Vessel Access</h2>
              <button 
                className="modal-close"
                onClick={() => setShowRequestForm(false)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              <VesselAccessRequestForm
                onSuccess={handleRequestSuccess}
                onCancel={() => setShowRequestForm(false)}
              />
            </div>
          </div>
        </div>
      )}
      </div>
    </ClientLayout>
  );
};

export default RequestVesselAccess;
