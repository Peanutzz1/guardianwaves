import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db } from '../firebase';
import { updateDoc, doc, getDoc } from 'firebase/firestore';
import './styles/vessel-review-table.css';

const VesselReviewTable = ({ submissions, title, onClose, showActions }) => {
  const [user] = useAuthState(auth);
  const navigate = useNavigate();
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [reviewComments, setReviewComments] = useState('');
  const [loading, setLoading] = useState(false);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return '#28a745';
      case 'declined': return '#dc3545';
      case 'pending': return '#ffc107';
      default: return '#6c757d';
    }
  };

  const getClientInfo = async (userId) => {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        return {
          name: userData.displayName || userData.email?.split('@')[0] || 'Unknown Client',
          email: userData.email || 'N/A',
          company: userData.company || 'N/A'
        };
      }
    } catch (error) {
      console.error('Error fetching client info:', error);
    }
    return {
      name: 'Unknown Client',
      email: 'N/A',
      company: 'N/A'
    };
  };

  const handleStatusUpdate = async (submissionId, newStatus) => {
    setLoading(true);
    try {
      const updateData = {
        submissionStatus: newStatus,
        reviewedAt: new Date().toISOString(),
        reviewedBy: user?.uid,
        reviewComments: reviewComments
      };

      await updateDoc(doc(db, 'vessels', submissionId), updateData);
      
      // Show success message
      alert(`Submission ${newStatus} successfully!`);
      
      // Close modal and refresh parent component
      setSelectedSubmission(null);
      setReviewComments('');
      onClose(); // This will trigger a refresh in the parent
      
    } catch (error) {
      console.error('Error updating submission status:', error);
      alert('Error updating submission status');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = (submission) => {
    // Navigate to the vessel form in read-only mode
    navigate(`/vessels/edit/${submission.id}?mode=review`);
  };

  return (
    <div className="vessel-review-table-overlay">
      <div className="vessel-review-table-container">
        <div className="table-header">
          <h2>{title}</h2>
          <button className="close-btn" onClick={onClose}>
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="table-content">
          {submissions.length === 0 ? (
            <div className="no-submissions">
              <i className="fas fa-inbox"></i>
              <h3>No submissions found</h3>
              <p>No vessel submissions match the current criteria.</p>
            </div>
          ) : (
            <div className="submissions-table">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Vessel Name</th>
                    <th>IMO Number</th>
                    <th>Vessel Type</th>
                    <th>Submitted On</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((submission) => (
                    <tr key={submission.id}>
                      <td>
                        <div className="client-info">
                          <span className="client-name">
                            {submission.userDisplayName || submission.userEmail?.split('@')[0] || 'Unknown'}
                          </span>
                          <span className="client-company">
                            {submission.companyOwner || 'N/A'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="vessel-name">
                          {submission.vesselName || 'Unnamed Vessel'}
                        </span>
                      </td>
                      <td>
                        <span className="imo-number">
                          {submission.imoNumber || 'N/A'}
                        </span>
                      </td>
                      <td>
                        <span className="vessel-type">
                          {submission.vesselType || 'N/A'}
                        </span>
                      </td>
                      <td>
                        <span className="submission-date">
                          {formatDate(submission.submittedAt)}
                        </span>
                      </td>
                      <td>
                        <span 
                          className="status-badge"
                          style={{ backgroundColor: getStatusColor(submission.submissionStatus) }}
                        >
                          {(submission.submissionStatus || 'pending').toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <div className="action-buttons">
                          <button 
                            className="btn-view"
                            onClick={() => handleViewDetails(submission)}
                            title="View Full Details"
                          >
                            <i className="fas fa-eye"></i>
                            View
                          </button>
                          {showActions && submission.submissionStatus === 'pending' && (
                            <>
                              <button 
                                className="btn-approve"
                                onClick={() => {
                                  setSelectedSubmission(submission);
                                  setReviewComments('');
                                }}
                                title="Approve Submission"
                              >
                                <i className="fas fa-check"></i>
                                Approve
                              </button>
                              <button 
                                className="btn-decline"
                                onClick={() => {
                                  setSelectedSubmission(submission);
                                  setReviewComments('');
                                }}
                                title="Decline Submission"
                              >
                                <i className="fas fa-times"></i>
                                Decline
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Review Modal */}
      {selectedSubmission && (
        <div className="review-modal-overlay">
          <div className="review-modal">
            <div className="modal-header">
              <h3>
                {selectedSubmission.submissionStatus === 'pending' ? 'Review Submission' : 'Submission Details'}
              </h3>
              <button 
                className="modal-close"
                onClick={() => setSelectedSubmission(null)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-content">
              <div className="vessel-summary">
                <h4>{selectedSubmission.vesselName}</h4>
                <div className="summary-details">
                  <p><strong>IMO:</strong> {selectedSubmission.imoNumber}</p>
                  <p><strong>Type:</strong> {selectedSubmission.vesselType}</p>
                  <p><strong>Company:</strong> {selectedSubmission.companyOwner}</p>
                  <p><strong>Master:</strong> {selectedSubmission.master}</p>
                  <p><strong>Submitted:</strong> {formatDate(selectedSubmission.submittedAt)}</p>
                </div>
              </div>

              {selectedSubmission.submissionStatus === 'pending' && (
                <div className="review-form">
                  <label htmlFor="reviewComments">Review Comments:</label>
                  <textarea
                    id="reviewComments"
                    value={reviewComments}
                    onChange={(e) => setReviewComments(e.target.value)}
                    placeholder="Add comments about this submission (required for decline)..."
                    rows={4}
                  />
                  <small className="help-text">
                    Comments are required when declining a submission.
                  </small>
                </div>
              )}

              {selectedSubmission.reviewComments && (
                <div className="existing-comments">
                  <h5>Previous Review Comments:</h5>
                  <p>{selectedSubmission.reviewComments}</p>
                </div>
              )}
            </div>

            <div className="modal-actions">
              {selectedSubmission.submissionStatus === 'pending' ? (
                <>
                  <button 
                    className="btn-approve-modal"
                    onClick={() => handleStatusUpdate(selectedSubmission.id, 'approved')}
                    disabled={loading}
                  >
                    <i className="fas fa-check"></i>
                    Approve Submission
                  </button>
                  <button 
                    className="btn-decline-modal"
                    onClick={() => handleStatusUpdate(selectedSubmission.id, 'declined')}
                    disabled={loading || (!reviewComments.trim())}
                  >
                    <i className="fas fa-times"></i>
                    Decline Submission
                  </button>
                  <button 
                    className="btn-cancel"
                    onClick={() => setSelectedSubmission(null)}
                    disabled={loading}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button 
                  className="btn-close"
                  onClick={() => setSelectedSubmission(null)}
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VesselReviewTable;
