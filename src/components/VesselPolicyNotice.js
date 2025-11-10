import React from 'react';
import '../styles/vessel-policy-notice.css';

const VesselPolicyNotice = ({ show, onClose }) => {
  const handleUnderstand = () => {
    onClose();
    
    // Auto-scroll to vessel card after a short delay
    setTimeout(() => {
      const vesselCard = document.getElementById('vessel-registered-card');
      if (vesselCard) {
        vesselCard.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center',
          inline: 'nearest'
        });
        
        // Add a highlight effect
        vesselCard.style.transition = 'all 0.3s ease';
        vesselCard.style.transform = 'scale(1.02)';
        vesselCard.style.boxShadow = '0 12px 30px rgba(16, 185, 129, 0.3)';
        
        // Remove highlight after 2 seconds
        setTimeout(() => {
          vesselCard.style.transform = 'scale(1)';
          vesselCard.style.boxShadow = '';
        }, 2000);
      }
    }, 300);
  };

  if (!show) return null;

  return (
    <div className="vessel-policy-notice-overlay">
      <div className="vessel-policy-notice">
        <div className="notice-header">
          <div className="notice-icon">
            <i className="fas fa-info-circle"></i>
          </div>
          <h3>One Vessel Per Account Policy</h3>
          <button 
            className="close-btn"
            onClick={onClose}
            title="Close notice"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
        
        <div className="notice-content">
          <p>
            <strong>Important:</strong> Each account can only register one vessel. 
            This policy ensures proper compliance tracking and resource management.
          </p>
          
          <div className="policy-details">
            <h4>What this means:</h4>
            <ul>
              <li>✅ You can register one vessel per account</li>
              <li>✅ You can edit and update your registered vessel</li>
              <li>✅ You can view your vessel's compliance status</li>
              <li>❌ You cannot register multiple vessels with the same account</li>
            </ul>
          </div>
          
          <div className="policy-actions">
            <p>
              <strong>Need to register another vessel?</strong><br/>
              Contact our support team to discuss your requirements.
            </p>
          </div>
        </div>
        
        <div className="notice-footer">
          <button 
            className="btn-primary"
            onClick={handleUnderstand}
          >
            <i className="fas fa-check"></i>
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};

export default VesselPolicyNotice;
