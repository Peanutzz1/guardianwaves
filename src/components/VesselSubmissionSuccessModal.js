import React from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/vessel-submission-success-modal.css';

const VesselSubmissionSuccessModal = ({ isOpen, onClose, vesselName }) => {
  const navigate = useNavigate();

  const handleOkClick = () => {
    // Navigate to client dashboard where approval status is shown
    localStorage.setItem('dashboardRefresh', 'true');
    navigate('/client-dashboard');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="vessel-submission-modal-overlay" onClick={onClose}>
      <div className="vessel-submission-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-section">
          <div className="success-icon-wrapper">
            <i className="fas fa-check-circle"></i>
          </div>
          <h2 className="modal-title">Vessel Form Submitted Successfully!</h2>
        </div>

        <div className="modal-body-section">
          <div className="success-message">
            <p className="main-message">Your vessel has been submitted and is now under review.</p>
          </div>

          <div className="approval-status-info">
            <div className="status-item approved">
              <div className="status-icon">
                <i className="fas fa-check-circle"></i>
              </div>
              <div className="status-content">
                <strong>Steps 1-3 Automatically Approved</strong>
                <p>Vessel Info, Particulars, and Manning requirements have been verified.</p>
              </div>
            </div>

            <div className="status-item next-step">
              <div className="status-icon">
                <i className="fas fa-building"></i>
              </div>
              <div className="status-content">
                <strong>Next Step: Physical Verification</strong>
                <p>Visit Naga Coast Guard office for certificate verification.</p>
              </div>
            </div>
          </div>

          <div className="tracking-note">
            <i className="fas fa-info-circle"></i>
            <span>You can track your approval progress in your dashboard.</span>
          </div>
        </div>

        <div className="modal-footer-section">
          <button 
            className="modal-ok-button" 
            onClick={handleOkClick}
          >
            View Approval Status
            <i className="fas fa-arrow-right"></i>
          </button>
        </div>
      </div>
    </div>
  );
};

export default VesselSubmissionSuccessModal;
