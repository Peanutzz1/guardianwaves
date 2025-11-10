import React from 'react';
import VesselApprovalService from '../services/vesselApprovalService';
import '../styles/vessel-approval-progress.css';

/**
 * VesselApprovalProgress Component
 * 
 * Displays the multi-step approval progress for vessel registration
 */
const VesselApprovalProgress = ({ vesselData, showDetails = true }) => {
  const currentStatus = VesselApprovalService.getStatusDisplay(vesselData);

  return (
    <div className="vessel-approval-progress-container">
      {showDetails && (
        <div className="approval-header">
          <h3>Approval Status</h3>
          <div className="current-status">
            <span className="status-icon">{currentStatus.icon}</span>
            <span className="status-text">{currentStatus.name}</span>
          </div>
          
          {/* Show which steps are approved vs require verification */}
          {(currentStatus.step >= 1 && currentStatus.step < 5) && (
            <div className="approval-summary">
              <div className="approval-steps-group">
                <div className="steps-approved">
                  <i className="fas fa-check-circle"></i>
                  <div>
                    <strong>Steps 1-3 Approved ✓</strong>
                    <p>Vessel information, particulars, and manning requirements have been automatically verified.</p>
                  </div>
                </div>
                <div className="steps-pending">
                  <i className="fas fa-building"></i>
                  <div>
                    <strong>Steps 4-5 Require Physical Verification</strong>
                    <p>Visit Naga Coast Guard office to verify certificates and licenses in person.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Coast Guard Visit Notice - Always show if not fully approved */}
      {(currentStatus.step < 5) && (
        <div className="coast-guard-notice prominent">
          <div className="notice-header">
            <i className="fas fa-exclamation-circle"></i>
            <h4>Physical Verification Required</h4>
          </div>
          <div className="notice-content">
            <p>
              <strong>To complete your vessel registration,</strong> you must visit the <strong>Naga Coast Guard</strong> office for onsite verification of your licenses and certifications.
            </p>
            <div className="notice-info-grid">
              <div className="info-item">
                <i className="fas fa-building"></i>
                <div>
                  <strong>Location</strong>
                  <a 
                    href="https://www.google.com/maps/place/Philippine+Coast+Guard+Coast+Guard+District+Central+Visayas+Coast+Guard+Station+Cebu+Coast+Guard+Sub+-+Station+Naga/@10.2046432,123.7607219,21z/data=!4m6!3m5!1s0x33a97851da8d4779:0x43adb4601e05970c!8m2!3d10.2046554!4d123.7608594!16s%2Fg%2F11clwl9spm?entry=ttu&g_ep=EgoyMDI1MTAyMi4wIKXMDSoASAFQAw%3D%3D"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="location-link"
                  >
                    <i className="fas fa-map-marker-alt"></i>
                    Naga Coast Guard Office
                    <i className="fas fa-external-link-alt"></i>
                  </a>
                </div>
              </div>
              <div className="info-item">
                <i className="fas fa-clipboard-check"></i>
                <div>
                  <strong>What to Bring</strong>
                  <p>Original certificates & licenses</p>
                </div>
              </div>
            </div>
            <div className="notice-checklist">
              <p><strong>Required Documents:</strong></p>
              <ul>
                <li>✓ Original copies of all vessel certificates</li>
                <li>✓ Identification documents</li>
                <li>✓ Vessel registration documents</li>
                <li>✓ Crew licenses and certificates</li>
              </ul>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};

export default VesselApprovalProgress;

