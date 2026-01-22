import React, { useState } from 'react';
import { storage } from '../../../firebase';
import unifiedCloudinaryService from '../../../services/unifiedCloudinaryService';
import { toast } from 'react-toastify';
import { 
  createCertificateUpdateNotification, 
  createCertificateFileUploadNotification,
  sendAdminCertificateNotification 
} from '../../../utils/notificationUtils';
import { db } from '../../../firebase';
import { addDoc, collection, query, where, getDocs, setDoc, doc } from 'firebase/firestore';
import { useAuth } from '../../../contexts/AuthContext';

const Certificates = ({ form, setForm, vesselId, validation, loading }) => {
  const [uploading, setUploading] = useState(false);
  const { user } = useAuth(); // Get current user for notifications

  // NO EXPIRY certificate types
  const noExpiryCertificates = [
    'CERTIFICATE OF PHILIPPINE REGISTRY',
    'CERTIFICATE OF OWNERSHIP',
    'TONNAGE MEASUREMENT'
  ];

  const handleFileUpload = async (e, category, certificateType) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log('=== CERTIFICATE FILE UPLOAD DEBUG ===');
    console.log('File:', file.name, file.size, file.type);
    console.log('Category:', category);
    console.log('Certificate Type:', certificateType);
    console.log('Vessel ID:', vesselId);

    setUploading(true);
    try {
      console.log('🔄 Starting Cloudinary upload...');
      // Upload to Cloudinary using unified service
      const uploadResult = await unifiedCloudinaryService.uploadVesselCertificate(
        vesselId,
        `${category}_${Date.now()}`,
        file,
        (progress, message) => {
          console.log(`Upload progress: ${progress}% - ${message}`);
        }
      );
      console.log('✅ Cloudinary upload successful:', uploadResult);
      const downloadURL = uploadResult.url;

      const newDoc = {
        id: Date.now(),
        name: file.name,
        url: downloadURL,
        cloudinaryUrl: downloadURL,
        downloadURL: downloadURL,  // Add all URL variants for compatibility
        fileUrl: downloadURL,
        documentUrl: downloadURL,
        file: {
          url: downloadURL,
          name: file.name,
          type: file.type,
          uploadDate: new Date().toISOString()
        },
        uploadDate: new Date().toISOString(),
        status: 'active',
        certificateType: certificateType,
        dateIssued: new Date().toISOString().split('T')[0]
      };

      console.log('📄 Created document object:', newDoc);

      if (category === 'noExpiry') {
        console.log('📂 Storing NO EXPIRY certificate file directly in form properties');
        // Store file information directly in form properties based on certificate type
        if (certificateType === 'CERTIFICATE OF PHILIPPINE REGISTRY') {
          setForm(prev => ({
            ...prev,
            philippineRegistryFile: file,
            philippineRegistryFileUrl: downloadURL,
            philippineRegistryFileName: file.name
          }));
        } else if (certificateType === 'CERTIFICATE OF OWNERSHIP') {
          setForm(prev => ({
            ...prev,
            ownershipFile: file,
            ownershipFileUrl: downloadURL,
            ownershipFileName: file.name
          }));
        } else if (certificateType === 'TONNAGE MEASUREMENT') {
          setForm(prev => ({
            ...prev,
            tonnageFile: file,
            tonnageFileUrl: downloadURL,
            tonnageFileName: file.name
          }));
        }
        
        // Also add to noExpiryDocs for backward compatibility
        setForm(prev => ({
          ...prev,
          noExpiryDocs: [...(prev.noExpiryDocs || []), newDoc]
        }));

        // Send admin notification for no-expiry certificate upload
        try {
          const vesselData = {
            id: vesselId,
            vesselName: form.vesselName || 'Unknown Vessel',
            userId: user?.uid
          };
          
          const certificateData = {
            certificateType: certificateType,
            name: certificateType,
            dateExpiry: null // No expiry for these certificates
          };
          
          // Create notification
          const notificationData = createCertificateFileUploadNotification(
            vesselData, 
            certificateData, 
            file.name, 
            user
          );
          
          // Send to all admins
          await sendAdminCertificateNotification(
            notificationData, 
            db, 
            setDoc, 
            doc, 
            collection, 
            query, 
            where, 
            getDocs
          );
          
          console.log('🔔 Admin notification sent for no-expiry certificate upload');
        } catch (notificationError) {
          console.error('❌ Error sending admin notification:', notificationError);
          // Don't fail the upload if notification fails
        }
      } else if (category === 'expiry') {
        console.log('📂 Adding to expiryCertificates');
        setForm(prev => {
          // Find the matching certificate
          const existingCertIndex = (prev.expiryCertificates || []).findIndex(cert => 
            cert.certificateType === certificateType
          );

          // Create the updated certificate object
          const updatedCert = {
            ...(existingCertIndex !== -1 ? prev.expiryCertificates[existingCertIndex] : {}),
            id: Date.now().toString(),
            certificateType: certificateType,
            // Add all URL variants for maximum compatibility
            url: downloadURL,
            cloudinaryUrl: downloadURL,
            downloadURL: downloadURL,
            fileUrl: downloadURL,
            documentUrl: downloadURL,
            certificateUrl: downloadURL,
            docUrl: downloadURL,
            imageUrl: downloadURL,
            pdfUrl: downloadURL,
            // Add structured file object
            file: {
              url: downloadURL,
              name: file.name,
              type: file.type,
              uploadDate: new Date().toISOString(),
              downloadURL: downloadURL,
              size: file.size
            },
            // Add file metadata at root level too
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            uploadDate: new Date().toISOString(),
            // Keep existing dates if available
            dateIssued: prev.expiryCertificates?.[existingCertIndex]?.dateIssued || new Date().toISOString().split('T')[0],
            dateExpiry: prev.expiryCertificates?.[existingCertIndex]?.dateExpiry,
            status: prev.expiryCertificates?.[existingCertIndex]?.status || 'VALID'
          };

          console.log('📄 Updated certificate object:', updatedCert);

          // Update the certificates array
          const updatedCertificates = [...(prev.expiryCertificates || [])];
          if (existingCertIndex !== -1) {
            // Update existing certificate
            updatedCertificates[existingCertIndex] = {
              ...updatedCertificates[existingCertIndex],
              ...updatedCert,
              file: {
                ...updatedCert.file,
                url: downloadURL,  // Ensure URL is set in file object
                downloadURL: downloadURL  // Add downloadURL to file object
              }
            };
          } else {
            // Add new certificate
            updatedCertificates.push(updatedCert);
          }

          // Also store in expiryDocs for backward compatibility
          const expiryDocs = [...(prev.expiryDocs || [])];
          const existingDocIndex = expiryDocs.findIndex(doc => doc.certificateType === certificateType);
          if (existingDocIndex !== -1) {
            expiryDocs[existingDocIndex] = {
              ...expiryDocs[existingDocIndex],
              ...updatedCert
            };
          } else {
            expiryDocs.push(updatedCert);
          }

          const updated = {
            ...prev,
            expiryCertificates: updatedCertificates,
            expiryDocs: expiryDocs  // Store in both arrays
          };
          console.log('📋 Updated form with expiryCertificates:', updated.expiryCertificates);
          return updated;
        });

        // Send admin notification for certificate update
        try {
          const vesselData = {
            id: vesselId,
            vesselName: form.vesselName || 'Unknown Vessel',
            userId: user?.uid
          };
          
          const certificateData = {
            certificateType: certificateType,
            name: certificateType,
            dateExpiry: form.expiryCertificates?.[existingCertIndex]?.dateExpiry
          };
          
          // Determine if this is a renewal or new upload
          const updateType = existingCertIndex !== -1 ? 'renewal' : 'new';
          
          // Create notification
          const notificationData = createCertificateUpdateNotification(
            vesselData, 
            certificateData, 
            updateType, 
            user
          );
          
          // Send to all admins
          await sendAdminCertificateNotification(
            notificationData, 
            db, 
            setDoc, 
            doc, 
            collection, 
            query, 
            where, 
            getDocs
          );
          
          console.log('🔔 Admin notification sent for certificate update');
        } catch (notificationError) {
          console.error('❌ Error sending admin notification:', notificationError);
          // Don't fail the upload if notification fails
        }
      } else {
        console.log('📂 Adding to endorsementDocs');
        setForm(prev => ({
          ...prev,
          endorsementDocs: [...(prev.endorsementDocs || []), newDoc]
        }));
      }

      console.log('✅ File upload completed successfully');
      toast.success(`${certificateType || 'Document'} uploaded successfully`);
      
      // Auto-save to Firestore when file is uploaded (for existing vessels)
      if (vesselId && vesselId !== 'temp') {
        console.log('🔄 Auto-saving certificate upload to Firestore...');
        try {
          // Import required Firestore functions
          const { updateDoc, doc } = await import('firebase/firestore');
          const { db } = await import('../../firebase');
          
          const vesselData = {
            lastUpdated: new Date().toISOString()
          };
          
          // Update the specific certificate field based on category
          if (category === 'noExpiry') {
            if (certificateType === 'CERTIFICATE OF PHILIPPINE REGISTRY') {
              vesselData.philippineRegistryFile = newDoc;
              vesselData.philippineRegistryFileUrl = downloadURL;
              vesselData.philippineRegistryFileName = file.name;
            } else if (certificateType === 'CERTIFICATE OF OWNERSHIP') {
              vesselData.ownershipFile = newDoc;
              vesselData.ownershipFileUrl = downloadURL;
              vesselData.ownershipFileName = file.name;
            } else if (certificateType === 'TONNAGE MEASUREMENT') {
              vesselData.tonnageFile = newDoc;
              vesselData.tonnageFileUrl = downloadURL;
              vesselData.tonnageFileName = file.name;
            }
          }
          
          await updateDoc(doc(db, 'vessels', vesselId), vesselData);
          console.log('✅ Certificate upload auto-saved to Firestore');
          
          // Show success notification
          toast.success('Certificate uploaded and saved successfully!', {
            position: "top-right",
            autoClose: 3000,
          });
        } catch (saveError) {
          console.error('❌ Failed to auto-save certificate upload:', saveError);
          toast.warning('File uploaded but not saved. Please save manually.', {
            position: "top-right",
            autoClose: 5000,
          });
        }
      }
    } catch (error) {
      console.error('Error uploading document:', error);
      toast.error('Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (category, id) => {
    // Confirm deletion
    const confirmMessage = category === 'noExpiry' 
      ? 'Are you sure you want to delete this certificate file?'
      : 'Are you sure you want to remove this certificate file?';
    
    if (!window.confirm(confirmMessage)) {
      return;
    }

    if (category === 'noExpiry') {
      // Handle deletion of NO EXPIRY certificate files
      if (typeof id === 'string') {
        // id is the certificate type
        if (id === 'CERTIFICATE OF PHILIPPINE REGISTRY') {
          setForm(prev => ({
            ...prev,
            philippineRegistryFile: undefined,
            philippineRegistryFileUrl: undefined,
            philippineRegistryFileName: undefined
          }));
          toast.success('Certificate file deleted successfully');
        } else if (id === 'CERTIFICATE OF OWNERSHIP') {
          setForm(prev => ({
            ...prev,
            ownershipFile: undefined,
            ownershipFileUrl: undefined,
            ownershipFileName: undefined
          }));
          toast.success('Certificate file deleted successfully');
        } else if (id === 'TONNAGE MEASUREMENT') {
          setForm(prev => ({
            ...prev,
            tonnageFile: undefined,
            tonnageFileUrl: undefined,
            tonnageFileName: undefined
          }));
          toast.success('Certificate file deleted successfully');
        }
      } else {
        // Fallback to existing doc system
        setForm(prev => ({
          ...prev,
          noExpiryDocs: (prev.noExpiryDocs || []).filter(doc => doc.id !== id)
        }));
        toast.success('Certificate deleted successfully');
      }
    } else if (category === 'expiry') {
      // Handle deletion from expiryCertificates array - remove file only
      setForm(prev => ({
        ...prev,
        expiryCertificates: (prev.expiryCertificates || []).map((cert, index) => {
          // If this is the certificate to delete (by id or index)
          if (cert.id === id || index === id) {
            // Remove file information but keep the certificate structure
            const { certificateFile, certificateFileUrl, certificateFileName, file, fileUrl, url, downloadURL, cloudinaryUrl, ...certWithoutFile } = cert;
            return {
              ...certWithoutFile,
              certificateFile: undefined,
              certificateFileUrl: undefined,
              certificateFileName: undefined,
              file: undefined,
              fileUrl: undefined,
              url: undefined,
              downloadURL: undefined,
              cloudinaryUrl: undefined
            };
          }
          return cert;
        })
      }));
      toast.success('Certificate file removed successfully');
    } else {
      setForm(prev => ({
        ...prev,
        endorsementDocs: (prev.endorsementDocs || []).filter(doc => doc.id !== id)
      }));
      toast.success('Document deleted successfully');
    }
  };

  const handleDateChange = (id, newDate) => {
    setForm(prev => ({
      ...prev,
      noExpiryDocs: (prev.noExpiryDocs || []).map(doc => 
        doc.id === id ? { ...doc, dateIssued: newDate } : doc
      )
    }));
  };

  const renderNoExpiryTable = () => {
    // Debug what the Certificates component is receiving
    console.log('🔍 Certificates.js - Current form state for NO EXPIRY:', {
      philippineRegistryFileUrl: form.philippineRegistryFileUrl,
      philippineRegistryFileName: form.philippineRegistryFileName,
      ownershipFileUrl: form.ownershipFileUrl,
      ownershipFileName: form.ownershipFileName,
      tonnageFileUrl: form.tonnageFileUrl,
      tonnageFileName: form.tonnageFileName,
    });
    
    return (
      <div className="manning-table no-expiry-table">
        <div className="manning-header">
          <div>CERTIFICATE TYPE</div>
          <div>DATE ISSUED</div>
          <div>REMARKS</div>
          <div>UPLOAD FILE</div>
        </div>
      
      {noExpiryCertificates.map((certType, index) => {
        // Check for direct file properties based on certificate type
        let fileInfo = null;
        let dateIssued = '';
        
        if (certType === 'CERTIFICATE OF PHILIPPINE REGISTRY') {
          fileInfo = {
            url: form.philippineRegistryFileUrl,
            name: form.philippineRegistryFileName,
            hasFile: !!(form.philippineRegistryFileUrl || form.philippineRegistryFileName)
          };
          dateIssued = form.philippineRegistryDateIssued || '';
        } else if (certType === 'CERTIFICATE OF OWNERSHIP') {
          fileInfo = {
            url: form.ownershipFileUrl,
            name: form.ownershipFileName,
            hasFile: !!(form.ownershipFileUrl || form.ownershipFileName)
          };
          dateIssued = form.ownershipDateIssued || '';
        } else if (certType === 'TONNAGE MEASUREMENT') {
          fileInfo = {
            url: form.tonnageFileUrl,
            name: form.tonnageFileName,
            hasFile: !!(form.tonnageFileUrl || form.tonnageFileName)
          };
          dateIssued = form.tonnageDateIssued || '';
        }
        
        // Fallback to existing doc system if direct properties not found
        const existingDoc = (form.noExpiryDocs || []).find(doc => doc.certificateType === certType);
        if (!fileInfo?.hasFile && existingDoc) {
          fileInfo = {
            url: existingDoc.url,
            name: existingDoc.name,
            hasFile: true
          };
          dateIssued = existingDoc.dateIssued || '';
        }
        
        // Calculate remarks based on date issued
        const getRemarks = () => {
          if (!dateIssued) return '';
          const issuedDate = new Date(dateIssued);
          const today = new Date();
          return issuedDate <= today ? 'VALID' : 'INVALID';
        };

        console.log(`🔍 NO EXPIRY Certificate ${certType}:`, {
          fileInfo,
          dateIssued,
          existingDoc,
          hasFile: fileInfo?.hasFile,
          formData: {
            philippineRegistryFileUrl: form.philippineRegistryFileUrl,
            philippineRegistryFileName: form.philippineRegistryFileName,
            ownershipFileUrl: form.ownershipFileUrl,
            ownershipFileName: form.ownershipFileName,
            tonnageFileUrl: form.tonnageFileUrl,
            tonnageFileName: form.tonnageFileName
          }
        });

        return (
          <div key={index} className="manning-row">
            <div className="position-cell">
              {certType}
            </div>
            <div className="date-cell">
              <input
                type="date"
                value={dateIssued}
                onClick={(e) => {
                  e.preventDefault();
                  e.target.focus();
                  try {
                    e.target.showPicker && e.target.showPicker();
                  } catch (error) {
                    e.target.focus();
                  }
                }}
                onChange={(e) => {
                  // Update the appropriate date field based on certificate type
                  if (certType === 'CERTIFICATE OF PHILIPPINE REGISTRY') {
                    setForm(prev => ({ ...prev, philippineRegistryDateIssued: e.target.value }));
                  } else if (certType === 'CERTIFICATE OF OWNERSHIP') {
                    setForm(prev => ({ ...prev, ownershipDateIssued: e.target.value }));
                  } else if (certType === 'TONNAGE MEASUREMENT') {
                    setForm(prev => ({ ...prev, tonnageDateIssued: e.target.value }));
                  }
                }}
                disabled={loading}
                placeholder="dd/mm/yyyy"
              />
            </div>
            <div className="remarks-cell">
              <span className={`remarks-badge ${getRemarks() === 'VALID' ? 'valid' : 'invalid'}`}>
                {getRemarks() || 'N/A'}
              </span>
            </div>
            <div className="upload-cell">
              <input
                type="file"
                id={`no-expiry-${index}`}
                onChange={(e) => handleFileUpload(e, 'noExpiry', certType)}
                disabled={loading || uploading}
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                style={{ display: 'none' }}
              />
              <label htmlFor={`no-expiry-${index}`} className="upload-btn">
                {fileInfo?.hasFile ? 'Change File' : 'Choose File'}
              </label>
              {fileInfo?.hasFile && (
                <div className="file-info">
                  <span className="file-name">{fileInfo.name || 'Uploaded File'}</span>
                  <a 
                    href={fileInfo.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="view-file-link"
                  >
                    View
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete('noExpiry', certType)}
                    className="delete-file-btn"
                    disabled={loading}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderDocumentList = (documents, category) => (
    <div className="document-list">
      {documents.map(doc => (
        <div key={doc.id} className="document-item">
          <span className="document-name">{doc.name}</span>
          <div className="document-actions">
            <a 
              href={doc.url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="view-btn"
            >
              View
            </a>
            <button
              type="button"
              onClick={() => handleDelete(category, doc.id)}
              className="delete-btn"
              disabled={loading}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  // Render WITH EXPIRY certificates table
  const renderExpiryTable = () => {
    // Get existing expiry certificates from form data
    const expiryCerts = form.expiryCertificates || [];
    
    return (
      <div className="expiry-certificates-table">
        {expiryCerts.length > 0 ? (
          expiryCerts.map((cert, index) => {
            // Check if certificate has file information directly in the certificate object
            const hasFile = cert.certificateFileUrl || cert.fileUrl || cert.url || cert.downloadURL || cert.cloudinaryUrl;
            const fileName = cert.certificateFileName || cert.fileName || cert.name;
            const fileUrl = cert.certificateFileUrl || cert.fileUrl || cert.url || cert.downloadURL || cert.cloudinaryUrl;
            
            console.log('🔍 Certificate file debug:', {
              certificateType: cert.certificateType,
              hasFile,
              fileName,
              fileUrl,
              cert: cert
            });
            
            return (
              <div key={cert.id || index} className="expiry-cert-row">
                <div className="cert-info">
                  <div className="cert-details">
                    <h5>{cert.certificateType || `Certificate #${index + 1}`}</h5>
                    <div className="cert-metadata">
                      <span>Issued: {cert.dateIssued || 'N/A'}</span>
                      <span>Expires: {cert.dateExpiry || 'N/A'}</span>
                      <span className={`cert-status ${cert.status?.toLowerCase()}`}>
                        {cert.status || 'Unknown'}
                      </span>
                    </div>
                  </div>
                  
                  <div className="cert-upload">
                    {!hasFile ? (
                      <div className="upload-area">
                        <input
                          type="file"
                          onChange={(e) => handleFileUpload(e, 'expiry', cert.certificateType)}
                          disabled={loading || uploading}
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                          className="file-input"
                        />
                        <label className="upload-label">
                          <i className="fas fa-upload"></i>
                          Upload Certificate Document
                        </label>
                      </div>
                    ) : (
                      <div className="file-uploaded">
                        <div className="file-info">
                          <i className="fas fa-file-check"></i>
                          <span>{fileName || 'Uploaded File'}</span>
                        </div>
                        <div className="file-actions">
                          <a 
                            href={fileUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="view-file-btn"
                          >
                            <i className="fas fa-eye"></i> View
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDelete('expiry', cert.id || index)}
                            className="delete-file-btn"
                            disabled={loading}
                          >
                            <i className="fas fa-trash"></i> Remove
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="no-expiry-certs">
            <p>No expiry certificates found. Certificates will be added automatically based on vessel type and requirements.</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="form-section">
      <h3 className="form-section-title">SHIP SHIPPING COMPANY</h3>
      <p className="form-section-subtitle">Manage vessel certificates and shipping company</p>

      <div className="certificates-container">
        {/* NO EXPIRY Section */}
        <div className="certificate-section">
          <h4 className="section-title">NO EXPIRY</h4>
          {renderNoExpiryTable()}
        </div>

        {/* WITH EXPIRY Section */}
        <div className="certificate-section">
          <h4 className="section-title">WITH EXPIRY</h4>
          {renderExpiryTable()}
        </div>
      </div>

      {uploading && (
        <div className="upload-overlay">
          <div className="upload-progress">Uploading...</div>
        </div>
      )}
    </div>
  );
};

export default Certificates;
