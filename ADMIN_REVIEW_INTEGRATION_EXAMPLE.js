/**
 * ADMIN REVIEW INTEGRATION EXAMPLE
 * 
 * This file shows how to integrate document approval/rejection notifications
 * into your AdminReview.js component.
 * 
 * Copy the relevant sections into your AdminReview.js file.
 */

// ============================================
// STEP 1: Add imports at the top of AdminReview.js
// ============================================

import documentReviewService from '../services/documentReviewService';

// ============================================
// STEP 2: Add state for document review UI
// ============================================

// Inside your AdminReview component, add these state variables:
const [selectedDocumentForReview, setSelectedDocumentForReview] = useState(null);
const [documentRejectionReason, setDocumentRejectionReason] = useState('');
const [reviewingDocument, setReviewingDocument] = useState(false);

// ============================================
// STEP 3: Add document approval handler
// ============================================

/**
 * Handle approving a single document/certificate
 * @param {Object} document - The document/certificate to approve
 * @param {Object} vessel - The vessel the document belongs to
 */
const handleApproveDocument = async (document, vessel) => {
  try {
    setReviewingDocument(true);
    
    const result = await documentReviewService.approveDocument(
      document,
      vessel,
      {
        uid: user?.uid,
        displayName: user?.displayName,
        email: user?.email
      },
      'Document verified and approved' // Optional comment
    );
    
    if (result.success) {
      alert('✅ Document approved! User has been notified.');
      // Refresh submissions to show updated status
      await fetchSubmissions();
    } else {
      alert(`❌ Error: ${result.message}`);
    }
  } catch (error) {
    console.error('Error approving document:', error);
    alert('Error approving document');
  } finally {
    setReviewingDocument(false);
  }
};

// ============================================
// STEP 4: Add document rejection handler
// ============================================

/**
 * Handle rejecting a single document/certificate
 * @param {Object} document - The document/certificate to reject
 * @param {Object} vessel - The vessel the document belongs to
 * @param {string} reason - The rejection reason
 */
const handleRejectDocument = async (document, vessel, reason) => {
  try {
    if (!reason || reason.trim() === '') {
      alert('❌ Please provide a rejection reason');
      return;
    }
    
    setReviewingDocument(true);
    
    const result = await documentReviewService.rejectDocument(
      document,
      vessel,
      {
        uid: user?.uid,
        displayName: user?.displayName,
        email: user?.email
      },
      reason
    );
    
    if (result.success) {
      alert('📩 Document rejected. User has been notified with the reason.');
      setDocumentRejectionReason('');
      setSelectedDocumentForReview(null);
      // Refresh submissions to show updated status
      await fetchSubmissions();
    } else {
      alert(`❌ Error: ${result.message}`);
    }
  } catch (error) {
    console.error('Error rejecting document:', error);
    alert('Error rejecting document');
  } finally {
    setReviewingDocument(false);
  }
};

// ============================================
// STEP 5: Add batch approval handler (optional)
// ============================================

/**
 * Handle approving all documents/certificates for a vessel
 * @param {Object} vessel - The vessel with documents to approve
 */
const handleApproveAllDocuments = async (vessel) => {
  try {
    // Gather all documents from the vessel
    const documents = [];
    
    // Add certificates
    if (vessel.certificates && Array.isArray(vessel.certificates)) {
      documents.push(...vessel.certificates.map(cert => ({
        id: cert.id || `cert_${cert.certificateType}_${Date.now()}`,
        userId: vessel.userId,
        vesselId: vessel.id,
        vesselName: vessel.vesselName,
        name: cert.name || cert.certificateType,
        documentType: cert.certificateType,
        certificateType: cert.certificateType,
        ...cert
      })));
    }
    
    // Add other documents if you have them stored elsewhere
    // documents.push(...vessel.otherDocuments);
    
    if (documents.length === 0) {
      alert('No documents to approve');
      return;
    }
    
    setReviewingDocument(true);
    
    const result = await documentReviewService.approveDocumentsBatch(
      documents,
      vessel,
      {
        uid: user?.uid,
        displayName: user?.displayName,
        email: user?.email
      },
      'All documents verified and approved'
    );
    
    if (result.success) {
      alert(`✅ ${result.successful} documents approved!`);
      await fetchSubmissions();
    } else {
      alert(`⚠️ Approved ${result.successful} documents, ${result.failed} failed`);
    }
  } catch (error) {
    console.error('Error in batch approval:', error);
    alert('Error approving documents');
  } finally {
    setReviewingDocument(false);
  }
};

// ============================================
// STEP 6: UI Component - Document Review Section
// ============================================

/**
 * Render document review section within vessel details
 * Add this to your vessel details modal/section
 */
const renderDocumentReviewSection = (vessel) => {
  return (
    <div className="document-review-section">
      <h3>📄 Documents & Certificates Review</h3>
      
      {/* Batch Action Button */}
      <div className="batch-actions" style={{ marginBottom: '20px' }}>
        <button 
          className="btn-primary"
          onClick={() => handleApproveAllDocuments(vessel)}
          disabled={reviewingDocument}
          style={{
            padding: '10px 20px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer'
          }}
        >
          ✅ Approve All Documents
        </button>
      </div>
      
      {/* Individual Document Review */}
      <div className="documents-list">
        {vessel.certificates && vessel.certificates.map((cert, index) => (
          <div 
            key={index} 
            className="document-item"
            style={{
              border: '1px solid #ddd',
              padding: '15px',
              marginBottom: '15px',
              borderRadius: '8px',
              backgroundColor: '#f9f9f9'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: '0 0 5px 0' }}>
                  {cert.certificateType || cert.name}
                </h4>
                <p style={{ margin: '5px 0', color: '#666' }}>
                  Expiry: {cert.dateExpiry || 'N/A'}
                </p>
                {cert.status && (
                  <span style={{
                    padding: '3px 10px',
                    borderRadius: '12px',
                    fontSize: '12px',
                    backgroundColor: cert.status === 'approved' ? '#d4edda' : 
                                   cert.status === 'rejected' ? '#f8d7da' : '#fff3cd',
                    color: cert.status === 'approved' ? '#155724' : 
                           cert.status === 'rejected' ? '#721c24' : '#856404'
                  }}>
                    {cert.status}
                  </span>
                )}
              </div>
              
              <div style={{ display: 'flex', gap: '10px' }}>
                {/* View Document Button */}
                {cert.certificateUrl && (
                  <button 
                    onClick={() => window.open(cert.certificateUrl, '_blank')}
                    style={{
                      padding: '8px 15px',
                      backgroundColor: '#007bff',
                      color: 'white',
                      border: 'none',
                      borderRadius: '5px',
                      cursor: 'pointer'
                    }}
                  >
                    👁️ View
                  </button>
                )}
                
                {/* Approve Button */}
                <button 
                  onClick={() => handleApproveDocument(
                    {
                      id: cert.id || `cert_${cert.certificateType}_${Date.now()}`,
                      userId: vessel.userId,
                      vesselId: vessel.id,
                      vesselName: vessel.vesselName,
                      name: cert.name || cert.certificateType,
                      documentType: cert.certificateType,
                      certificateType: cert.certificateType,
                      ...cert
                    },
                    vessel
                  )}
                  disabled={reviewingDocument || cert.status === 'approved'}
                  style={{
                    padding: '8px 15px',
                    backgroundColor: cert.status === 'approved' ? '#6c757d' : '#28a745',
                    color: 'white',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: cert.status === 'approved' ? 'not-allowed' : 'pointer',
                    opacity: cert.status === 'approved' ? 0.6 : 1
                  }}
                >
                  ✅ {cert.status === 'approved' ? 'Approved' : 'Approve'}
                </button>
                
                {/* Reject Button */}
                <button 
                  onClick={() => setSelectedDocumentForReview({
                    ...cert,
                    id: cert.id || `cert_${cert.certificateType}_${Date.now()}`,
                    userId: vessel.userId,
                    vesselId: vessel.id,
                    vesselName: vessel.vesselName,
                    vessel: vessel
                  })}
                  disabled={reviewingDocument || cert.status === 'rejected'}
                  style={{
                    padding: '8px 15px',
                    backgroundColor: cert.status === 'rejected' ? '#6c757d' : '#dc3545',
                    color: 'white',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: cert.status === 'rejected' ? 'not-allowed' : 'pointer',
                    opacity: cert.status === 'rejected' ? 0.6 : 1
                  }}
                >
                  ❌ {cert.status === 'rejected' ? 'Rejected' : 'Reject'}
                </button>
              </div>
            </div>
            
            {/* Show rejection reason if document was rejected */}
            {cert.status === 'rejected' && cert.rejectionReason && (
              <div style={{
                marginTop: '10px',
                padding: '10px',
                backgroundColor: '#f8d7da',
                borderLeft: '4px solid #dc3545',
                borderRadius: '4px'
              }}>
                <strong>Rejection Reason:</strong> {cert.rejectionReason}
              </div>
            )}
          </div>
        ))}
      </div>
      
      {/* Rejection Reason Modal/Form */}
      {selectedDocumentForReview && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '30px',
            borderRadius: '10px',
            maxWidth: '500px',
            width: '90%',
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ marginTop: 0 }}>
              Reject Document: {selectedDocumentForReview.certificateType || selectedDocumentForReview.name}
            </h3>
            
            <p style={{ color: '#666' }}>
              Please provide a clear reason for rejection to help the user fix the issue:
            </p>
            
            <textarea
              value={documentRejectionReason}
              onChange={(e) => setDocumentRejectionReason(e.target.value)}
              placeholder="Example: Document has expired. Please upload a valid certificate with expiry date after 2025-12-31"
              required
              style={{
                width: '100%',
                minHeight: '120px',
                padding: '10px',
                border: '1px solid #ddd',
                borderRadius: '5px',
                fontSize: '14px',
                fontFamily: 'inherit',
                resize: 'vertical'
              }}
            />
            
            <div style={{ 
              display: 'flex', 
              gap: '10px', 
              marginTop: '20px',
              justifyContent: 'flex-end'
            }}>
              <button
                onClick={() => {
                  setSelectedDocumentForReview(null);
                  setDocumentRejectionReason('');
                }}
                disabled={reviewingDocument}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '5px',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              
              <button
                onClick={() => handleRejectDocument(
                  {
                    ...selectedDocumentForReview,
                    name: selectedDocumentForReview.name || selectedDocumentForReview.certificateType,
                    documentType: selectedDocumentForReview.certificateType
                  },
                  selectedDocumentForReview.vessel,
                  documentRejectionReason
                )}
                disabled={!documentRejectionReason.trim() || reviewingDocument}
                style={{
                  padding: '10px 20px',
                  backgroundColor: documentRejectionReason.trim() ? '#dc3545' : '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '5px',
                  cursor: documentRejectionReason.trim() ? 'pointer' : 'not-allowed'
                }}
              >
                {reviewingDocument ? 'Rejecting...' : 'Submit Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================
// STEP 7: Add to your existing vessel details modal
// ============================================

// In your existing vessel detail view/modal, add:
// {renderDocumentReviewSection(selectedSubmission)}

// ============================================
// USAGE NOTES:
// ============================================

/*
1. Import documentReviewService at the top of AdminReview.js
2. Add the state variables to your component
3. Copy the handler functions (handleApproveDocument, handleRejectDocument, etc.)
4. Add renderDocumentReviewSection to your vessel details view
5. Make sure you have the user object from useAuth()

The notifications will be sent automatically when documents are approved/rejected.
Users will see them in their NotificationDropdown component.

Document data structure expected:
{
  id: string,
  userId: string,
  vesselId: string,
  vesselName: string,
  name: string,
  documentType: string,
  certificateType: string (for certificates),
  certificateUrl: string (optional),
  status: 'pending' | 'approved' | 'rejected',
  ...other fields
}
*/

