import React, { useState } from 'react';
import '../styles/verification-guidelines.css';

const VerificationGuidelines = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState('overview');

  if (!isOpen) return null;

  const guidelines = {
    overview: {
      title: "Certificate Verification Overview",
      shortTitle: "Overview",
      compactTitle: "Overview",
      content: (
        <div className="guidelines-content">
          <div className="overview-section">
            <h3>Our Enhanced Verification System</h3>
            <p>We've implemented a comprehensive certificate verification system that combines automatic checks with manual review to ensure the highest standards of maritime compliance.</p>
            
            <div className="feature-grid">
              <div className="feature-card">
                <div className="feature-icon">🤖</div>
                <h4>Automatic Verification</h4>
                <p>AI-powered checks for document integrity, format validation, and authority verification</p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">👁️</div>
                <h4>Manual Review</h4>
                <p>Human oversight with structured checklists for final approval decisions</p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">📊</div>
                <h4>Scoring System</h4>
                <p>Comprehensive scoring based on multiple verification criteria</p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">📋</div>
                <h4>Audit Trail</h4>
                <p>Complete tracking of all verification decisions and reasoning</p>
              </div>
            </div>
          </div>
        </div>
      )
    },
    authenticity: {
      title: "Document Authenticity Verification",
      shortTitle: "Authenticity",
      compactTitle: "Auth",
      content: (
        <div className="guidelines-content">
          <div className="checklist-section">
            <h3>What to Look For</h3>
            <div className="checklist-grid">
              <div className="checklist-item">
                <div className="check-icon">✓</div>
                <div className="check-content">
                  <h4>Official Watermarks & Seals</h4>
                  <p>Look for legitimate government or maritime authority watermarks, official seals, and embossed stamps</p>
                </div>
              </div>
              <div className="checklist-item">
                <div className="check-icon">✓</div>
                <div className="check-content">
                  <h4>Consistent Typography</h4>
                  <p>Check for consistent fonts, formatting, and professional layout typical of official documents</p>
                </div>
              </div>
              <div className="checklist-item">
                <div className="check-icon">✓</div>
                <div className="check-content">
                  <h4>No Digital Tampering</h4>
                  <p>Look for signs of photo editing, inconsistent image quality, or suspicious digital artifacts</p>
                </div>
              </div>
              <div className="checklist-item">
                <div className="check-icon">✓</div>
                <div className="check-content">
                  <h4>Proper Paper Quality</h4>
                  <p>Official certificates are typically printed on high-quality paper with specific security features</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="warning-section">
            <h3>Red Flags to Watch For</h3>
            <div className="warning-grid">
              <div className="warning-item">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                  <h4>Blurry or Low-Quality Images</h4>
                  <p>May indicate scanning of a photocopy or digital manipulation</p>
                </div>
              </div>
              <div className="warning-item">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                  <h4>Inconsistent Fonts or Spacing</h4>
                  <p>Could suggest document assembly from multiple sources</p>
                </div>
              </div>
              <div className="warning-item">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                  <h4>Missing Security Features</h4>
                  <p>Official documents typically have holograms, security threads, or other anti-counterfeiting measures</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    },
    authority: {
      title: "Issuing Authority Verification",
      shortTitle: "Authority",
      compactTitle: "Authority",
      content: (
        <div className="guidelines-content">
          <div className="authority-section">
            <h3>Recognized Maritime Authorities</h3>
            <div className="authority-grid">
              <div className="authority-category">
                <h4>🇵🇭 Philippine Authorities</h4>
                <ul>
                  <li>Maritime Industry Authority (MARINA)</li>
                  <li>Philippine Coast Guard (PCG)</li>
                  <li>Bureau of Customs (BOC)</li>
                  <li>Bureau of Immigration (BI)</li>
                  <li>Department of Transportation (DOTr)</li>
                </ul>
              </div>
              <div className="authority-category">
                <h4>🌍 International Authorities</h4>
                <ul>
                  <li>International Maritime Organization (IMO)</li>
                  <li>Lloyd's Register</li>
                  <li>Bureau Veritas</li>
                  <li>DNV (Det Norske Veritas)</li>
                  <li>American Bureau of Shipping (ABS)</li>
                </ul>
              </div>
            </div>
          </div>
          
          <div className="verification-steps">
            <h3>Authority Verification Steps</h3>
            <div className="steps-list">
              <div className="step-item">
                <div className="step-number">1</div>
                <div className="step-content">
                  <h4>Check Authority Legitimacy</h4>
                  <p>Verify the issuing authority is recognized and has jurisdiction over the certificate type</p>
                </div>
              </div>
              <div className="step-item">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h4>Validate Contact Information</h4>
                  <p>Look for official contact details, addresses, and verification methods</p>
                </div>
              </div>
              <div className="step-item">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h4>Cross-Reference Standards</h4>
                  <p>Ensure the certificate format matches the authority's current standards</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    },
    format: {
      title: "Certificate Format Validation",
      shortTitle: "Format",
      compactTitle: "Format",
      content: (
        <div className="guidelines-content">
          <div className="format-section">
            <h3>Standard Certificate Elements</h3>
            <div className="elements-grid">
              <div className="element-item required">
                <div className="element-icon">📋</div>
                <div className="element-content">
                  <h4>Certificate Type</h4>
                  <p>Must clearly state the type of certificate (e.g., "Certificate of Public Convenience")</p>
                  <span className="requirement">Required</span>
                </div>
              </div>
              <div className="element-item required">
                <div className="element-icon">🔢</div>
                <div className="element-content">
                  <h4>Certificate Number</h4>
                  <p>Unique identifier following authority-specific numbering conventions</p>
                  <span className="requirement">Required</span>
                </div>
              </div>
              <div className="element-item required">
                <div className="element-icon">🏛️</div>
                <div className="element-content">
                  <h4>Issuing Authority</h4>
                  <p>Official name and details of the issuing organization</p>
                  <span className="requirement">Required</span>
                </div>
              </div>
              <div className="element-item required">
                <div className="element-icon">📅</div>
                <div className="element-content">
                  <h4>Issue Date</h4>
                  <p>Date when the certificate was officially issued</p>
                  <span className="requirement">Required</span>
                </div>
              </div>
              <div className="element-item conditional">
                <div className="element-icon">⏰</div>
                <div className="element-content">
                  <h4>Expiry Date</h4>
                  <p>Expiration date (not all certificates have expiry dates)</p>
                  <span className="requirement">Conditional</span>
                </div>
              </div>
              <div className="element-item optional">
                <div className="element-icon">📝</div>
                <div className="element-content">
                  <h4>Remarks/Notes</h4>
                  <p>Additional information or special conditions</p>
                  <span className="requirement">Optional</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="format-validation">
            <h3>Format Validation Rules</h3>
            <div className="validation-rules">
              <div className="rule-item">
                <h4>Date Logic</h4>
                <ul>
                  <li>Issue date must be before expiry date (if applicable)</li>
                  <li>Issue date cannot be in the future</li>
                  <li>Expiry date must be reasonable for the certificate type</li>
                </ul>
              </div>
              <div className="rule-item">
                <h4>Certificate Numbers</h4>
                <ul>
                  <li>Must follow authority-specific format patterns</li>
                  <li>Should be unique and non-sequential</li>
                  <li>May include prefixes or suffixes indicating authority</li>
                </ul>
              </div>
              <div className="rule-item">
                <h4>Authority Names</h4>
                <ul>
                  <li>Must match official authority names exactly</li>
                  <li>Should include full organizational titles</li>
                  <li>Contact information should be current and valid</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )
    },
    process: {
      title: "Verification Process",
      shortTitle: "Process",
      compactTitle: "Process",
      content: (
        <div className="guidelines-content">
          <div className="process-flow">
            <h3>Step-by-Step Verification Process</h3>
            <div className="flow-steps">
              <div className="flow-step">
                <div className="step-header">
                  <div className="step-number">1</div>
                  <h4>Automatic Verification</h4>
                </div>
                <div className="step-content">
                  <p>The system automatically performs:</p>
                  <ul>
                    <li>Document integrity checks</li>
                    <li>File format validation</li>
                    <li>Expiry date analysis</li>
                    <li>Authority recognition</li>
                    <li>OCR text extraction and matching</li>
                  </ul>
                  <div className="step-note">
                    <strong>Note:</strong> Automatic verification provides a baseline score but cannot replace human judgment.
                  </div>
                </div>
              </div>
              
              <div className="flow-step">
                <div className="step-header">
                  <div className="step-number">2</div>
                  <h4>Manual Review</h4>
                </div>
                <div className="step-content">
                  <p>Admin reviewers must complete all checklist items:</p>
                  <ul>
                    <li>Document authenticity assessment</li>
                    <li>Authority legitimacy verification</li>
                    <li>Certificate number format validation</li>
                    <li>Required fields completion check</li>
                    <li>Date logic verification</li>
                  </ul>
                  <div className="step-note">
                    <strong>Requirement:</strong> All manual checks must be completed before approval.
                  </div>
                </div>
              </div>
              
              <div className="flow-step">
                <div className="step-header">
                  <div className="step-number">3</div>
                  <h4>Final Decision</h4>
                </div>
                <div className="step-content">
                  <p>Based on combined automatic and manual verification:</p>
                  <ul>
                    <li>Overall score calculation (0-100%)</li>
                    <li>Approval or rejection decision</li>
                    <li>Documentation of reasoning</li>
                    <li>Audit trail creation</li>
                  </ul>
                  <div className="step-note">
                    <strong>Threshold:</strong> Certificates scoring below 70% are typically rejected.
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="scoring-guide">
            <h3>Verification Scoring Guide</h3>
            <div className="score-levels">
              <div className="score-level excellent">
                <div className="score-range">90-100%</div>
                <div className="score-label">Excellent</div>
                <div className="score-description">Certificate passes all checks with high confidence</div>
              </div>
              <div className="score-level good">
                <div className="score-range">80-89%</div>
                <div className="score-label">Good</div>
                <div className="score-description">Certificate meets standards with minor issues</div>
              </div>
              <div className="score-level fair">
                <div className="score-range">70-79%</div>
                <div className="score-label">Fair</div>
                <div className="score-description">Certificate acceptable but requires careful review</div>
              </div>
              <div className="score-level poor">
                <div className="score-range">60-69%</div>
                <div className="score-label">Poor</div>
                <div className="score-description">Certificate has significant issues</div>
              </div>
              <div className="score-level failed">
                <div className="score-range">0-59%</div>
                <div className="score-label">Failed</div>
                <div className="score-description">Certificate fails verification requirements</div>
              </div>
            </div>
          </div>
        </div>
      )
    }
  };

  return (
    <div className="modal-overlay guidelines-overlay" onClick={onClose}>
      <div className="guidelines-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guidelines-header">
          <h2>Certificate Verification Guidelines</h2>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>
        
        <div className="guidelines-content-wrapper">
          <div className="guidelines-nav">
            {Object.keys(guidelines).map((key) => (
              <button
                key={key}
                className={`nav-tab ${activeTab === key ? 'active' : ''}`}
                onClick={() => setActiveTab(key)}
                title={guidelines[key].title}
              >
                <span className="nav-tab-full">{guidelines[key].title}</span>
                <span className="nav-tab-short">{guidelines[key].shortTitle}</span>
                <span className="nav-tab-compact">{guidelines[key].compactTitle}</span>
              </button>
            ))}
          </div>
          
          <div className="guidelines-body">
            {guidelines[activeTab].content}
          </div>
        </div>
        
        <div className="guidelines-footer">
          <button className="btn-close" onClick={onClose}>
            Close Guidelines
          </button>
        </div>
      </div>
    </div>
  );
};

export default VerificationGuidelines;
