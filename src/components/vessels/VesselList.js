import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../firebase';
import { collection, getDocs, deleteDoc, doc, onSnapshot, query } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { vesselNotificationService } from '../../services/vesselNotificationService';
import archiveService from '../../services/archiveService';
import loggingService from '../../services/loggingService';
import { useAuth } from '../../contexts/AuthContext';
import '../../styles/vessel-list.css';
import '../../styles/admin-vessel-cards.css';
import AdminMenu from '../admin/AdminMenu';

function VesselList() {
  const { user } = useAuth();
  const [vessels, setVessels] = useState([]);
  const [filteredVessels, setFilteredVessels] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showExpiredTable, setShowExpiredTable] = useState(false);
  const [expiredVessels, setExpiredVessels] = useState([]);
  const [showMainTable, setShowMainTable] = useState(true);
  const [expiredSearchTerm, setExpiredSearchTerm] = useState('');
  const [expiredFilterType, setExpiredFilterType] = useState('all');
  const [expandedVessels, setExpandedVessels] = useState(new Set());
  const [showExpiringTable, setShowExpiringTable] = useState(false);
  const [expiringVessels, setExpiringVessels] = useState([]);
  const [expiringSearchTerm, setExpiringSearchTerm] = useState('');
  const [expiringFilterType, setExpiringFilterType] = useState('all');
  const [expandedExpiringVessels, setExpandedExpiringVessels] = useState(new Set());
  const [showValidTable, setShowValidTable] = useState(false);
  const [validVessels, setValidVessels] = useState([]);
  const [validSearchTerm, setValidSearchTerm] = useState('');
  const [validFilterType, setValidFilterType] = useState('all');
  const [expandedValidVessels, setExpandedValidVessels] = useState(new Set());
  const navigate = useNavigate();
  const archivedVesselIdsRef = useRef(new Set());

  // Helper function to parse expiry dates from various formats (mobile app uses DD/MM/YYYY or ISO strings)
  const parseExpiryDate = (expiryDateField) => {
    if (!expiryDateField) return null;
    
    try {
      // Handle Firestore Timestamp
      if (expiryDateField.toDate && typeof expiryDateField.toDate === 'function') {
        return expiryDateField.toDate();
      }
      
      // Handle Firestore Timestamp with seconds property
      if (expiryDateField.seconds) {
        return new Date(expiryDateField.seconds * 1000);
      }
      
      // Handle string dates
      if (typeof expiryDateField === 'string') {
        // Handle DD/MM/YYYY format (mobile app format: "30/11/2025")
        const ddmmyyyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
        const ddmmyyyyMatch = expiryDateField.match(ddmmyyyyPattern);
        if (ddmmyyyyMatch) {
          const day = parseInt(ddmmyyyyMatch[1], 10);
          const month = parseInt(ddmmyyyyMatch[2], 10) - 1; // Month is 0-indexed in Date
          const year = parseInt(ddmmyyyyMatch[3], 10);
          const date = new Date(year, month, day, 23, 59, 59, 999); // Set to end of day
          if (!isNaN(date.getTime())) {
            return date;
          }
        }
        
        // Handle ISO format (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss.sssZ)
        if (/^\d{4}-\d{2}-\d{2}/.test(expiryDateField)) {
          // If it's just a date string (YYYY-MM-DD), add time to make it a full day
          if (/^\d{4}-\d{2}-\d{2}$/.test(expiryDateField)) {
            return new Date(expiryDateField + 'T23:59:59.999Z');
          }
          return new Date(expiryDateField);
        }
        
        // Try parsing as-is (might be other formats)
        const parsed = new Date(expiryDateField);
        if (!isNaN(parsed.getTime())) {
          return parsed;
        }
      }
      
      // Handle Date objects
      if (expiryDateField instanceof Date) {
        return expiryDateField;
      }
      
      // Fallback: try to create a Date
      const fallback = new Date(expiryDateField);
      if (!isNaN(fallback.getTime())) {
        return fallback;
      }
      
      return null;
    } catch (error) {
      console.warn('Error parsing expiry date:', expiryDateField, error);
      return null;
    }
  };

  useEffect(() => {
    let vesselsUnsubscribe = null;
    let archivedUnsubscribe = null;

    const setupRealtimeListeners = async () => {
      try {
        setLoading(true);

        // Set up real-time listener for archived vessels
        const archivedQuery = query(collection(db, 'archivedVessels'));
        archivedUnsubscribe = onSnapshot(
          archivedQuery,
          (archivedSnapshot) => {
            const archivedIds = new Set();
            archivedSnapshot.docs.forEach(doc => {
              const data = doc.data();
              if (data.status === 'archived') {
                // Check both field names - declined vessels use originalVesselId, others use originalEntityId
                const originalId = data.originalEntityId || data.originalVesselId;
                if (originalId) {
                  archivedIds.add(originalId);
                }
              }
            });
            archivedVesselIdsRef.current = archivedIds;
            console.log('📊 Archived vessel IDs updated:', Array.from(archivedIds));
          },
          (error) => {
            console.error('Error in archived vessels listener:', error);
          }
        );

        // Set up real-time listener for vessels
        const vesselsQuery = query(collection(db, 'vessels'));
        vesselsUnsubscribe = onSnapshot(
          vesselsQuery,
          (vesselsSnapshot) => {
            console.log('🔄 Real-time vessel update received in VesselList');
            
            const allVessels = vesselsSnapshot.docs.map(doc => ({
              id: doc.id,
              ...doc.data()
            }));

            // Filter to show only approved vessels that are not soft-deleted AND not archived
            const approvedVessels = allVessels.filter(vessel => {
              const isApproved = vessel.submissionStatus === 'approved';
              const isNotSoftDeleted = !vessel.isSoftDeleted;
              const isNotArchived = !archivedVesselIdsRef.current.has(vessel.id);
              
              if (!isNotArchived) {
                console.log(`🚫 Filtering out archived vessel: ${vessel.vesselName} (${vessel.id})`);
              }
              
              return isApproved && isNotSoftDeleted && isNotArchived;
            });

            setVessels(approvedVessels);
            console.log('✅ VesselList - Updated vessels count:', approvedVessels.length);
            
            // Debug: Log certificate data for each vessel
            approvedVessels.forEach(vessel => {
              const certCounts = {
                certificates: vessel.certificates?.length || 0,
                expiryCertificates: vessel.expiryCertificates?.length || 0,
                competencyCertificates: vessel.competencyCertificates?.length || 0,
                competencyLicenses: vessel.competencyLicenses?.length || 0,
                officersCrew: vessel.officersCrew?.length || 0,
                noExpiryDocs: vessel.noExpiryDocs?.length || 0
              };
              console.log(`📊 Vessel "${vessel.vesselName}" (${vessel.id}) certificate counts:`, certCounts);
            });
            
            setLoading(false);
          },
          (error) => {
            console.error('Error in real-time vessel listener:', error);
            toast.error('Failed to load vessels. Please check your connection.');
            setVessels([]);
            setLoading(false);
          }
        );
      } catch (error) {
        console.error('Error setting up real-time listeners:', error);
        toast.error('Failed to set up real-time updates.');
        setLoading(false);
      }
    };

    setupRealtimeListeners();

    // Cleanup function
    return () => {
      if (vesselsUnsubscribe) {
        vesselsUnsubscribe();
      }
      if (archivedUnsubscribe) {
        archivedUnsubscribe();
      }
    };
  }, []);

  useEffect(() => {
    let filtered = vessels;

    // Apply search filter
    if (searchTerm.trim() !== '') {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(vessel => {
        return (
          vessel.vesselName?.toLowerCase().includes(searchLower) ||
          vessel.imoNumber?.toLowerCase().includes(searchLower) ||
          vessel.companyOwner?.toLowerCase().includes(searchLower) ||
          vessel.master?.toLowerCase().includes(searchLower) ||
          vessel.chiefEngineer?.toLowerCase().includes(searchLower) ||
          vessel.vesselType?.toLowerCase().includes(searchLower)
        );
      });
    }

    // Apply date filter
    if (dateFilter.trim() !== '') {
      filtered = filtered.filter(vessel => {
        try {
          let vesselDate;
          if (vessel.createdAt) {
            if (vessel.createdAt.seconds) {
              vesselDate = new Date(vessel.createdAt.seconds * 1000);
            } else if (vessel.createdAt.toDate) {
              vesselDate = vessel.createdAt.toDate();
            } else if (typeof vessel.createdAt === 'string') {
              vesselDate = new Date(vessel.createdAt);
            } else {
              vesselDate = new Date(vessel.createdAt);
            }
          } else {
            return false;
          }
          
          const vesselDateString = vesselDate.toISOString().split('T')[0];
          return vesselDateString === dateFilter;
        } catch (error) {
          console.warn('Error processing vessel date for filter:', error);
          return false;
        }
      });
    }

    setFilteredVessels(filtered);
  }, [searchTerm, dateFilter, vessels]);

  // Note: fetchVessels is no longer needed as we use real-time listeners
  // Keeping this comment for reference in case we need a manual refresh function

  const handleDelete = async (id) => {
    if (!user) {
      toast.error('You must be logged in to delete vessels');
      return;
    }

    const vessel = vessels.find(v => v.id === id);
    if (!vessel) {
      toast.error('Vessel not found');
      return;
    }

    const deletionReason = prompt(
      'Please provide a reason for deleting this vessel (optional):\n\n' +
      `Vessel: ${vessel.vesselName || 'Unknown'}\n` +
      `IMO: ${vessel.imoNumber || 'N/A'}\n` +
      `Company: ${vessel.companyOwner || 'Unknown'}`
    );

    if (window.confirm('Are you sure you want to delete this vessel?\n\nThis will archive the vessel and it can be recovered anytime.')) {
      try {
        console.log(`🗑️ Soft deleting vessel: ${id}`);

        // Archive the vessel (soft delete)
        const adminInfo = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email
        };

        await archiveService.archiveEntity(
          'vessels',
          id,
          vessel,
          deletionReason || 'Deleted by admin',
          adminInfo,
          {
            vesselName: vessel.vesselName || 'Unknown',
            imoNumber: vessel.imoNumber || 'N/A',
            companyOwner: vessel.companyOwner || 'Unknown',
            vesselType: vessel.vesselType || 'Unknown'
          }
        );

        // Log vessel deletion to audit logs
        await loggingService.logAdminEvent(
          'VESSEL_DELETED',
          user.uid,
          user.email,
          'admin',
          `Deleted vessel: ${vessel.vesselName || 'Unknown'} (${vessel.imoNumber || 'N/A'})`,
          {
            vesselId: id,
            vesselName: vessel.vesselName || 'Unknown',
            imoNumber: vessel.imoNumber || 'N/A',
            companyOwner: vessel.companyOwner || 'Unknown',
            vesselType: vessel.vesselType || 'Unknown',
            deletionReason: deletionReason || 'Deleted by admin'
          }
        );

        // Clean up notifications
        console.log(`🗑️ Cleaning up notifications for vessel: ${id}`);
        const deletedNotificationsCount = await vesselNotificationService.deleteVesselNotifications(id);
        
        if (deletedNotificationsCount > 0) {
          console.log(`✅ Deleted ${deletedNotificationsCount} notifications for vessel ${id}`);
        }

        // Remove from local state
        setVessels(vessels.filter(vessel => vessel.id !== id));
        toast.success('Vessel archived successfully. Can be recovered anytime.');
      } catch (error) {
        console.error('Error archiving vessel:', error);
        toast.error('Failed to archive vessel: ' + error.message);
      }
    }
  };

  const getTodayRegistrations = () => {
    try {
      const today = new Date();
      const todayString = today.toISOString().split('T')[0]; // YYYY-MM-DD format
      
      return vessels.filter(vessel => {
        try {
          // Handle different timestamp formats
          let vesselDate;
          if (vessel.createdAt) {
            if (vessel.createdAt.seconds) {
              vesselDate = new Date(vessel.createdAt.seconds * 1000);
            } else if (vessel.createdAt.toDate) {
              vesselDate = vessel.createdAt.toDate();
            } else if (typeof vessel.createdAt === 'string') {
              vesselDate = new Date(vessel.createdAt);
            } else {
              vesselDate = new Date(vessel.createdAt);
            }
          } else {
            return false;
          }
          
          const vesselDateString = vesselDate.toISOString().split('T')[0];
          return vesselDateString === todayString;
        } catch (error) {
          console.warn('Error processing vessel date:', error);
          return false;
        }
      }).length;
    } catch (error) {
      console.error('Error calculating today registrations:', error);
      return 0;
    }
  };

  const getExpiredCertificates = () => {
    try {
      const today = new Date();
      
      return vessels.filter(vessel => {
        try {
          // Check all certificate types for expired certificates with source tracking
          const certificates = [
            ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
            ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
            ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
            ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
            ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
          ];
          
          return certificates.some(cert => {
            // Check for different possible expiry date field names based on certificate source
            let expiryDateField;
            if (cert.source === 'competency') {
              // COC certificates - check certificateExpiry first (what mobile app saves)
              expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'license') {
              // License certificates
              expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'officersCrew') {
              // SIRB certificates
              expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            } else {
              // Other certificates (ship certificates)
              expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            }
            
            if (!expiryDateField) return false;
            
            const expiryDate = parseExpiryDate(expiryDateField);
            if (!expiryDate || isNaN(expiryDate.getTime())) {
              return false; // Invalid date means not expired
            }
            
            // Check if certificate has expired (expiry date is before today)
            return expiryDate < today;
          });
        } catch (error) {
          console.warn('Error processing certificate expiry:', error);
          return false;
        }
      }).length;
    } catch (error) {
      console.error('Error calculating expired certificates:', error);
      return 0;
    }
  };

  const getExpiringVesselsDetails = () => {
    try {
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
      
      console.log('🔍 getExpiringVesselsDetails - Checking', vessels.length, 'vessels');
      
      const expiringVesselsList = vessels.map(vessel => {
        const expiringCertificates = [];
        
        // Check all certificate types for expiring certificates (including officersCrew)
        const certificates = [
          ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
          ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
          ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
          ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
          ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
        ];
        
        if (certificates.length > 0) {
          console.log(`🔍 Checking vessel "${vessel.vesselName}" for expiring certificates. Total: ${certificates.length}`);
        }
        
        certificates.forEach(cert => {
          // Check for different possible expiry date field names based on certificate source
          let expiryDateField;
          if (cert.source === 'competency') {
            // COC certificates - check certificateExpiry first (what mobile app saves)
            expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'license') {
            // License certificates
            expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'officersCrew') {
            // SIRB certificates
            expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          } else {
            // Other certificates (ship certificates)
            expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          }
          
          if (!expiryDateField) return;
          
          const expiryDate = parseExpiryDate(expiryDateField);
          if (!expiryDate || isNaN(expiryDate.getTime())) {
            return; // Skip invalid dates
          }
          
          // Check if certificate is expiring within 30 days (not expired yet, but expiring soon)
          if (expiryDate >= today && expiryDate <= thirtyDaysFromNow) {
            const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
            
            // Determine certificate name and type based on the source array
            let certName = 'Unknown Certificate';
            let certType = 'Certificate';
            
            // Check multiple possible field names for certificate name
            const nameField = cert.certificateType || cert.name || cert.licenseType || cert.certificateName || cert.title || cert.certName || cert.position;
            
            if (nameField) {
              certName = nameField;
              // Determine type based on source
              if (cert.source === 'license') {
                certType = 'License';
              } else if (cert.source === 'officersCrew') {
                certType = 'SIRB';
              } else {
                certType = 'Certificate';
              }
            }
            
            expiringCertificates.push({
              name: certName,
              expiryDate: expiryDate.toISOString().split('T')[0],
              daysUntilExpiry: daysUntilExpiry,
              type: certType,
              source: cert.source
            });
          }
        });
        
        if (expiringCertificates.length > 0) {
          console.log(`✅ Vessel "${vessel.vesselName}" has ${expiringCertificates.length} expiring certificates`);
        }
        
        return {
          ...vessel,
          expiringCertificates: expiringCertificates
        };
      }).filter(vessel => vessel.expiringCertificates.length > 0);
      
      console.log(`📊 getExpiringVesselsDetails - Found ${expiringVesselsList.length} vessels with expiring certificates`);
      setExpiringVessels(expiringVesselsList);
      return expiringVesselsList;
    } catch (error) {
      console.error('Error getting expiring vessels details:', error);
      return [];
    }
  };

  const getExpiredVesselsDetails = () => {
    try {
      const today = new Date();
      
      const expiredVesselsList = vessels.map(vessel => {
        const expiredCertificates = [];
        
        // Debug: Log vessel data structure
        console.log('🔍 Vessel Data Debug for', vessel.vesselName, ':', {
          certificates: vessel.certificates?.length || 0,
          expiryCertificates: vessel.expiryCertificates?.length || 0,
          competencyCertificates: vessel.competencyCertificates?.length || 0,
          competencyLicenses: vessel.competencyLicenses?.length || 0,
          expiryCertificatesData: vessel.expiryCertificates
        });
        
        // Check all certificate types for expired certificates (including officersCrew)
        const certificates = [
          ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
          ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
          ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
          ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
          ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
        ];
        
        console.log('📋 Total certificates to check:', certificates.length);
        
        certificates.forEach(cert => {
          console.log('🔍 Certificate Debug:', {
            source: cert.source,
            cert: cert,
            hasDateExpiry: !!cert.dateExpiry,
            dateExpiry: cert.dateExpiry,
            certificateType: cert.certificateType,
            name: cert.name,
            licenseType: cert.licenseType,
            position: cert.position
          });
          
          // Check for different possible expiry date field names based on certificate source
          let expiryDateField;
          if (cert.source === 'competency') {
            // COC certificates - check certificateExpiry first (what mobile app saves)
            expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'license') {
            // License certificates
            expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'officersCrew') {
            // SIRB certificates
            expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          } else {
            // Other certificates (ship certificates)
            expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          }
          
          if (!expiryDateField) {
            console.log('❌ No expiry date found for certificate:', cert);
            return;
          }
          
          console.log('✅ Found expiry date field:', expiryDateField);
          
          const expiryDate = parseExpiryDate(expiryDateField);
          if (!expiryDate || isNaN(expiryDate.getTime())) {
            console.log('❌ Invalid expiry date:', expiryDateField);
            return; // Skip invalid dates
          }
          
          console.log('📅 Expiry Check:', {
            expiryDate: expiryDate,
            today: today,
            isExpired: expiryDate < today
          });
          
          // Check if certificate has expired (expiry date is before today)
          if (expiryDate < today) {
            const daysExpired = Math.floor((today - expiryDate) / (1000 * 60 * 60 * 24));
            
            // Determine certificate name and type based on the source array
            let certName = 'Unknown Certificate';
            let certType = 'Certificate';
            
            // Check multiple possible field names for certificate name
            const nameField = cert.certificateType || cert.name || cert.licenseType || cert.certificateName || cert.title || cert.certName || cert.position;
            
            if (nameField) {
              certName = nameField;
              // Determine type based on source
              if (cert.source === 'license') {
                certType = 'License';
              } else if (cert.source === 'officersCrew') {
                certType = 'SIRB';
              } else {
                certType = 'Certificate';
              }
            }
            
            console.log('📄 Certificate processed:', {
              name: certName,
              type: certType,
              source: cert.source
            });
            
            expiredCertificates.push({
              name: certName,
              expiryDate: expiryDate.toISOString().split('T')[0],
              daysExpired: daysExpired,
              type: certType,
              source: cert.source
            });
          }
        });
        
        return {
          ...vessel,
          expiredCertificates: expiredCertificates
        };
      }).filter(vessel => vessel.expiredCertificates.length > 0);
      
      setExpiredVessels(expiredVesselsList);
      return expiredVesselsList;
    } catch (error) {
      console.error('Error getting expired vessels details:', error);
      return [];
    }
  };

  const getExpiringCertificates = () => {
    try {
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
      
      return vessels.filter(vessel => {
        try {
          // Check all certificate types for expiring certificates with source tracking
          const certificates = [
            ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
            ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
            ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
            ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
            ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
          ];
          
          return certificates.some(cert => {
            // Check for different possible expiry date field names based on certificate source
            let expiryDateField;
            if (cert.source === 'competency') {
              // COC certificates - check certificateExpiry first (what mobile app saves)
              expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'license') {
              // License certificates
              expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'officersCrew') {
              // SIRB certificates
              expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            } else {
              // Other certificates (ship certificates)
              expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            }
            
            if (!expiryDateField) return false;
            
            const expiryDate = parseExpiryDate(expiryDateField);
            if (!expiryDate || isNaN(expiryDate.getTime())) {
              return false; // Invalid date means not expiring
            }
            
            // Check if certificate expires within 30 days (not expired yet, but expiring soon)
            return expiryDate >= today && expiryDate <= thirtyDaysFromNow;
          });
        } catch (error) {
          console.warn('Error processing certificate expiry:', error);
          return false;
        }
      }).length;
    } catch (error) {
      console.error('Error calculating expiring certificates:', error);
      return 0;
    }
  };

  const getValidVessels = () => {
    try {
      const today = new Date();
      
      return vessels.filter(vessel => {
        try {
          // Check all certificate types for valid certificates with source tracking
          const certificates = [
            ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
            ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
            ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
            ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
            ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
          ];
          
          // Debug logging for vessels with certificates
          if (certificates.length > 0) {
            console.log(`🔍 Checking vessel "${vessel.vesselName}" (${vessel.id}) for valid status. Total certificates: ${certificates.length}`);
          }
          
          // If vessel has no certificates, consider it valid
          if (certificates.length === 0) {
            return true;
          }
          
          // A vessel is valid if it has at least one valid certificate
          // (not expired and not expiring within 30 days)
          const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
          
          const hasValidCert = certificates.some(cert => {
            // Check for different possible expiry date field names based on certificate source
            let expiryDateField;
            if (cert.source === 'competency') {
              // COC certificates - check certificateExpiry first (what mobile app saves)
              expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'license') {
              // License certificates
              expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
            } else if (cert.source === 'officersCrew') {
              // SIRB certificates
              expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            } else {
              // Other certificates (ship certificates)
              expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
            }
            
            // Certificate with no expiry date is considered valid
            if (!expiryDateField) {
              return true;
            }
            
            const expiryDate = parseExpiryDate(expiryDateField);
            if (!expiryDate || isNaN(expiryDate.getTime())) {
              console.warn(`Invalid expiry date for certificate in vessel "${vessel.vesselName}":`, expiryDateField);
              return false; // Invalid date means not valid
            }
            
            // Certificate is valid if it's not expired and not expiring within 30 days
            const isValid = expiryDate > thirtyDaysFromNow;
            return isValid;
          });
          
          if (hasValidCert) {
            console.log(`✅ Vessel "${vessel.vesselName}" is VALID (has at least one valid certificate)`);
          } else {
            console.log(`🚫 Vessel "${vessel.vesselName}" is NOT valid (no valid certificates)`);
          }
          
          return hasValidCert;
        } catch (error) {
          console.warn(`Error processing certificate validity for vessel "${vessel.vesselName}":`, error);
          return false;
        }
      }).length;
    } catch (error) {
      console.error('Error calculating valid vessels:', error);
      return 0;
    }
  };

  const getValidVesselsDetails = () => {
    try {
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
      
      console.log('🔍 getValidVesselsDetails - Checking', vessels.length, 'vessels');
      
      const validVesselsList = vessels.map(vessel => {
        const validCertificates = [];
        
        // Check all certificate types for valid certificates (including officersCrew)
        const certificates = [
          ...(vessel.certificates || []).map(cert => ({ ...cert, source: 'certificates' })),
          ...(vessel.expiryCertificates || []).map(cert => ({ ...cert, source: 'expiry' })),
          ...(vessel.competencyCertificates || []).map(cert => ({ ...cert, source: 'competency' })),
          ...(vessel.competencyLicenses || []).map(cert => ({ ...cert, source: 'license' })),
          ...(vessel.officersCrew || []).map(cert => ({ ...cert, source: 'officersCrew' }))
        ];
        
        if (certificates.length > 0) {
          console.log(`🔍 Checking vessel "${vessel.vesselName}" for valid certificates. Total: ${certificates.length}`);
        }
        
        certificates.forEach(cert => {
          // Check for different possible expiry date field names based on certificate source
          let expiryDateField;
          if (cert.source === 'competency') {
            // COC certificates - check certificateExpiry first (what mobile app saves)
            expiryDateField = cert.certificateExpiry || cert.seafarerIdExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'license') {
            // License certificates
            expiryDateField = cert.licenseExpiry || cert.expiryDate || cert.dateExpiry || cert.dateExpiration || cert.expirationDate;
          } else if (cert.source === 'officersCrew') {
            // SIRB certificates
            expiryDateField = cert.seafarerIdExpiry || cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          } else {
            // Other certificates (ship certificates)
            expiryDateField = cert.dateExpiry || cert.expiryDate || cert.dateExpiration || cert.expirationDate;
          }
          
          if (!expiryDateField) {
            // Certificate with no expiry date is considered valid
            const nameField = cert.certificateType || cert.name || cert.licenseType || cert.certificateName || cert.title || cert.certName || cert.position;
            let certName = 'Unknown Certificate';
            let certType = 'Certificate';
            
            if (nameField) {
              certName = nameField;
              if (cert.source === 'license') {
                certType = 'License';
              } else if (cert.source === 'officersCrew') {
                certType = 'SIRB';
              } else {
                certType = 'Certificate';
              }
            }
            
            validCertificates.push({
              name: certName,
              expiryDate: 'No Expiry',
              daysUntilExpiry: 'N/A',
              type: certType,
              source: cert.source
            });
            return;
          }
          
          const expiryDate = parseExpiryDate(expiryDateField);
          if (!expiryDate || isNaN(expiryDate.getTime())) {
            return; // Skip invalid dates
          }
          
          // Check if certificate is valid (not expired and not expiring within 30 days)
          if (expiryDate > thirtyDaysFromNow) {
            const daysUntilExpiry = Math.floor((expiryDate - today) / (1000 * 60 * 60 * 24));
            
            // Determine certificate name and type based on the source array
            let certName = 'Unknown Certificate';
            let certType = 'Certificate';
            
            // Check multiple possible field names for certificate name
            const nameField = cert.certificateType || cert.name || cert.licenseType || cert.certificateName || cert.title || cert.certName || cert.position;
            
            if (nameField) {
              certName = nameField;
              // Determine type based on source
              if (cert.source === 'license') {
                certType = 'License';
              } else if (cert.source === 'officersCrew') {
                certType = 'SIRB';
              } else {
                certType = 'Certificate';
              }
            }
            
            validCertificates.push({
              name: certName,
              expiryDate: expiryDate.toISOString().split('T')[0],
              daysUntilExpiry: daysUntilExpiry,
              type: certType,
              source: cert.source
            });
          }
        });
        
        if (validCertificates.length > 0) {
          console.log(`✅ Vessel "${vessel.vesselName}" has ${validCertificates.length} valid certificates`);
        }
        
        return {
          ...vessel,
          validCertificates: validCertificates
        };
      }).filter(vessel => vessel.validCertificates.length > 0);
      
      console.log(`📊 getValidVesselsDetails - Found ${validVesselsList.length} vessels with valid certificates`);
      setValidVessels(validVesselsList);
      return validVesselsList;
    } catch (error) {
      console.error('Error getting valid vessels details:', error);
      return [];
    }
  };

  const handleExpiredCardClick = () => {
    console.log('Expired card clicked. Current state:', { showExpiredTable, showMainTable });
    getExpiredVesselsDetails();
    const newShowExpiredTable = !showExpiredTable;
    setShowExpiredTable(newShowExpiredTable);
    setShowMainTable(!newShowExpiredTable); // Hide main table when showing expired table
    setShowExpiringTable(false); // Hide expiring table
    setShowValidTable(false); // Hide valid table
    setExpiringSearchTerm(''); // Clear expiring search
    setExpiringFilterType('all'); // Reset expiring filter
    setValidSearchTerm(''); // Clear valid search
    setValidFilterType('all'); // Reset valid filter
    setExpandedExpiringVessels(new Set()); // Collapse expiring vessels
    setExpandedValidVessels(new Set()); // Collapse valid vessels
    console.log('New state will be:', { showExpiredTable: newShowExpiredTable, showMainTable: !newShowExpiredTable });
  };

  const handleExpiringCardClick = () => {
    console.log('Expiring card clicked. Current state:', { showExpiringTable, showMainTable });
    getExpiringVesselsDetails();
    const newShowExpiringTable = !showExpiringTable;
    setShowExpiringTable(newShowExpiringTable);
    setShowMainTable(!newShowExpiringTable); // Hide main table when showing expiring table
    setShowExpiredTable(false); // Hide expired table
    setShowValidTable(false); // Hide valid table
    setExpiredSearchTerm(''); // Clear expired search
    setExpiredFilterType('all'); // Reset expired filter
    setValidSearchTerm(''); // Clear valid search
    setValidFilterType('all'); // Reset valid filter
    setExpandedVessels(new Set()); // Collapse expired vessels
    setExpandedValidVessels(new Set()); // Collapse valid vessels
    console.log('New state will be:', { showExpiringTable: newShowExpiringTable, showMainTable: !newShowExpiringTable });
  };

  const handleValidCardClick = () => {
    console.log('Valid card clicked. Current state:', { showValidTable, showMainTable });
    getValidVesselsDetails();
    const newShowValidTable = !showValidTable;
    setShowValidTable(newShowValidTable);
    setShowMainTable(!newShowValidTable); // Hide main table when showing valid table
    setShowExpiredTable(false); // Hide expired table
    setShowExpiringTable(false); // Hide expiring table
    setExpiredSearchTerm(''); // Clear expired search
    setExpiredFilterType('all'); // Reset expired filter
    setExpiringSearchTerm(''); // Clear expiring search
    setExpiringFilterType('all'); // Reset expiring filter
    setExpandedVessels(new Set()); // Collapse expired vessels
    setExpandedExpiringVessels(new Set()); // Collapse expiring vessels
    console.log('New state will be:', { showValidTable: newShowValidTable, showMainTable: !newShowValidTable });
  };

  const toggleVesselExpansion = (vesselId) => {
    const newExpanded = new Set(expandedVessels);
    if (newExpanded.has(vesselId)) {
      newExpanded.delete(vesselId);
    } else {
      newExpanded.add(vesselId);
    }
    setExpandedVessels(newExpanded);
  };

  const getFilteredExpiredVessels = () => {
    let filtered = expiredVessels;

    // Apply search filter
    if (expiredSearchTerm.trim() !== '') {
      const searchLower = expiredSearchTerm.toLowerCase();
      filtered = filtered.filter(vessel => {
        return (
          vessel.vesselName?.toLowerCase().includes(searchLower) ||
          vessel.imoNumber?.toLowerCase().includes(searchLower) ||
          vessel.expiredCertificates.some(cert => 
            cert.name?.toLowerCase().includes(searchLower)
          )
        );
      });
    }

    // Apply type filter
    if (expiredFilterType !== 'all') {
      filtered = filtered.map(vessel => ({
        ...vessel,
        expiredCertificates: vessel.expiredCertificates.filter(cert => {
          if (expiredFilterType === 'expiry') {
            // Filter for expiry certificates (from expiryCertificates array)
            return cert.type === 'Certificate' && cert.source === 'expiry';
          } else if (expiredFilterType === 'competency') {
            // Filter for competency certificates (from competencyCertificates array)
            return cert.type === 'Certificate' && cert.source === 'competency';
          } else if (expiredFilterType === 'license') {
            // Filter for competency licenses (from competencyLicenses array)
            return cert.type === 'License' && cert.source === 'license';
          } else if (expiredFilterType === 'sirb') {
            // Filter for SIRB certificates (from officersCrew array)
            return cert.type === 'SIRB' && cert.source === 'officersCrew';
          }
          return true;
        })
      })).filter(vessel => vessel.expiredCertificates.length > 0);
    }

    return filtered;
  };

  const getFilteredExpiringVessels = () => {
    let filtered = expiringVessels;

    // Apply search filter
    if (expiringSearchTerm.trim() !== '') {
      const searchLower = expiringSearchTerm.toLowerCase();
      filtered = filtered.filter(vessel => {
        return (
          vessel.vesselName?.toLowerCase().includes(searchLower) ||
          vessel.imoNumber?.toLowerCase().includes(searchLower) ||
          vessel.expiringCertificates.some(cert => 
            cert.name?.toLowerCase().includes(searchLower)
          )
        );
      });
    }

    // Apply type filter
    if (expiringFilterType !== 'all') {
      filtered = filtered.map(vessel => ({
        ...vessel,
        expiringCertificates: vessel.expiringCertificates.filter(cert => {
          if (expiringFilterType === 'expiry') {
            // Filter for expiry certificates (from expiryCertificates array)
            return cert.type === 'Certificate' && cert.source === 'expiry';
          } else if (expiringFilterType === 'competency') {
            // Filter for competency certificates (from competencyCertificates array)
            return cert.type === 'Certificate' && cert.source === 'competency';
          } else if (expiringFilterType === 'license') {
            // Filter for competency licenses (from competencyLicenses array)
            return cert.type === 'License' && cert.source === 'license';
          } else if (expiringFilterType === 'sirb') {
            // Filter for SIRB certificates (from officersCrew array)
            return cert.type === 'SIRB' && cert.source === 'officersCrew';
          }
          return true;
        })
      })).filter(vessel => vessel.expiringCertificates.length > 0);
    }

    return filtered;
  };

  const getFilteredValidVessels = () => {
    let filtered = validVessels;

    // Apply search filter
    if (validSearchTerm.trim() !== '') {
      const searchLower = validSearchTerm.toLowerCase();
      filtered = filtered.filter(vessel => {
        return (
          vessel.vesselName?.toLowerCase().includes(searchLower) ||
          vessel.imoNumber?.toLowerCase().includes(searchLower) ||
          vessel.validCertificates.some(cert => 
            cert.name?.toLowerCase().includes(searchLower)
          )
        );
      });
    }

    // Apply type filter
    if (validFilterType !== 'all') {
      filtered = filtered.map(vessel => ({
        ...vessel,
        validCertificates: vessel.validCertificates.filter(cert => {
          if (validFilterType === 'expiry') {
            // Filter for expiry certificates (from expiryCertificates array)
            return cert.type === 'Certificate' && cert.source === 'expiry';
          } else if (validFilterType === 'competency') {
            // Filter for competency certificates (from competencyCertificates array)
            return cert.type === 'Certificate' && cert.source === 'competency';
          } else if (validFilterType === 'license') {
            // Filter for competency licenses (from competencyLicenses array)
            return cert.type === 'License' && cert.source === 'license';
          } else if (validFilterType === 'sirb') {
            // Filter for SIRB certificates (from officersCrew array)
            return cert.type === 'SIRB' && cert.source === 'officersCrew';
          }
          return true;
        })
      })).filter(vessel => vessel.validCertificates.length > 0);
    }

    return filtered;
  };

  const getCertificateTypeCounts = (vessel) => {
    const counts = {
      expiry: 0,
      competency: 0,
      license: 0,
      sirb: 0,
      total: vessel.expiredCertificates.length
    };
    
    vessel.expiredCertificates.forEach(cert => {
      if (cert.source === 'expiry') {
        counts.expiry++;
      } else if (cert.source === 'competency') {
        counts.competency++;
      } else if (cert.source === 'license') {
        counts.license++;
      } else if (cert.source === 'officersCrew') {
        counts.sirb++;
      }
    });
    
    return counts;
  };

  const getExpiringCertificateTypeCounts = (vessel) => {
    const counts = {
      expiry: 0,
      competency: 0,
      license: 0,
      sirb: 0,
      total: vessel.expiringCertificates.length
    };
    
    vessel.expiringCertificates.forEach(cert => {
      if (cert.source === 'expiry') {
        counts.expiry++;
      } else if (cert.source === 'competency') {
        counts.competency++;
      } else if (cert.source === 'license') {
        counts.license++;
      } else if (cert.source === 'officersCrew') {
        counts.sirb++;
      }
    });
    
    return counts;
  };

  const getValidCertificateTypeCounts = (vessel) => {
    const counts = {
      expiry: 0,
      competency: 0,
      license: 0,
      sirb: 0,
      total: vessel.validCertificates.length
    };
    
    vessel.validCertificates.forEach(cert => {
      if (cert.source === 'expiry') {
        counts.expiry++;
      } else if (cert.source === 'competency') {
        counts.competency++;
      } else if (cert.source === 'license') {
        counts.license++;
      } else if (cert.source === 'officersCrew') {
        counts.sirb++;
      }
    });
    
    return counts;
  };

  const toggleExpiringVesselExpansion = (vesselId) => {
    const newExpanded = new Set(expandedExpiringVessels);
    if (newExpanded.has(vesselId)) {
      newExpanded.delete(vesselId);
    } else {
      newExpanded.add(vesselId);
    }
    setExpandedExpiringVessels(newExpanded);
  };

  const toggleValidVesselExpansion = (vesselId) => {
    const newExpanded = new Set(expandedValidVessels);
    if (newExpanded.has(vesselId)) {
      newExpanded.delete(vesselId);
    } else {
      newExpanded.add(vesselId);
    }
    setExpandedValidVessels(newExpanded);
  };

  if (loading) {
    return <div className="loading">Loading vessels...</div>;
  }

  return (
    <div className="vessel-list-page-wrapper">
      <div className="vessel-list-container">
        <AdminMenu />
        <div className="vessel-list-header">
          <h2>Vessel Information</h2>
          <p>Complete registry of maritime vessels with detailed specifications and compliance data</p>
        </div>

      {/* Filter Statistics Section */}
      <div className="vessel-stats-filter">
        <div className="stats-cards">
          <div className="admin-stat-card admin-total-approved-card" onClick={() => {
            setShowExpiredTable(false);
            setShowExpiringTable(false);
            setShowValidTable(false);
            setShowMainTable(true);
            setExpiredSearchTerm('');
            setExpiredFilterType('all');
            setExpiringSearchTerm('');
            setExpiringFilterType('all');
            setValidSearchTerm('');
            setValidFilterType('all');
            setExpandedVessels(new Set());
            setExpandedExpiringVessels(new Set());
            setExpandedValidVessels(new Set());
          }} title="Click to view all approved vessels">
            <div className="admin-stat-icon">
              <i className="fas fa-ship"></i>
            </div>
              <div className="admin-stat-content">
                <div className="admin-stat-number">{vessels.length}</div>
                <div className="admin-stat-label">Total Approved</div>
              </div>
          </div>
          
          <div className="admin-stat-card admin-valid-vessels-card" onClick={handleValidCardClick} title="Click to view vessels with valid certificates">
            <div className="admin-stat-icon">
              <i className="fas fa-check-circle"></i>
            </div>
            <div className="admin-stat-content">
              <div className="admin-stat-number">{getValidVessels()}</div>
              <div className="admin-stat-label">Valid Vessels</div>
            </div>
          </div>
          
          <div className="admin-stat-card admin-expired-vessels-card" onClick={handleExpiredCardClick} title="Click to view vessels with expired certificates/licenses">
            <div className="admin-stat-icon">
              <i className="fas fa-times-circle"></i>
            </div>
            <div className="admin-stat-content">
              <div className="admin-stat-number">{getExpiredCertificates()}</div>
              <div className="admin-stat-label">Expired Vessels</div>
            </div>
          </div>
          
          <div className="admin-stat-card admin-expiring-soon-card" onClick={handleExpiringCardClick} title="Click to view vessels with certificates expiring within 30 days">
            <div className="admin-stat-icon">
              <i className="fas fa-exclamation-triangle"></i>
            </div>
            <div className="admin-stat-content">
              <div className="admin-stat-number">{getExpiringCertificates()}</div>
              <div className="admin-stat-label">Expiring Soon</div>
            </div>
          </div>
        </div>
      </div>

      {/* Valid Vessels Table */}
      {showValidTable && (
        <div className="valid-vessels-container">
          <div className="sticky-header-wrapper">
            <div className="valid-vessels-header">
              <h3>
                <i className="fas fa-check-circle"></i>
                Valid Certificates Report
              </h3>
              <button 
                className="close-valid-btn"
                onClick={() => {
                  setShowValidTable(false);
                  setShowExpiredTable(false);
                  setShowExpiringTable(false);
                  setShowMainTable(true);
                  setValidSearchTerm('');
                  setValidFilterType('all');
                  setExpiredSearchTerm('');
                  setExpiredFilterType('all');
                  setExpiringSearchTerm('');
                  setExpiringFilterType('all');
                  setExpandedValidVessels(new Set());
                  setExpandedVessels(new Set());
                  setExpandedExpiringVessels(new Set());
                }}
                title="Close valid vessels table"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Search and Filter Controls */}
            <div className="valid-search-filter-section">
              <div className="valid-search-group">
                <div className="valid-search-container">
                  <i className="fas fa-search valid-search-icon"></i>
                  <input
                    type="text"
                    placeholder="Search vessels or certificates..."
                    value={validSearchTerm}
                    onChange={(e) => setValidSearchTerm(e.target.value)}
                    className="valid-search-input"
                  />
                  {validSearchTerm && (
                    <button
                      className="clear-valid-search-btn"
                      onClick={() => setValidSearchTerm('')}
                      title="Clear search"
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  )}
                </div>
              </div>
              
              <div className="valid-filter-group">
                <label htmlFor="validFilterType" className="valid-filter-label">
                  <i className="fas fa-filter"></i>
                  Filter by Type
                </label>
                <select
                  id="validFilterType"
                  value={validFilterType}
                  onChange={(e) => setValidFilterType(e.target.value)}
                  className="valid-filter-select"
                >
                  <option value="all">All Types</option>
                  <option value="expiry">With Expiry Certificates</option>
                  <option value="competency">Competency Certificates</option>
                  <option value="license">Competency Licenses</option>
                  <option value="sirb">SIRB Certificates</option>
                </select>
                {validFilterType !== 'all' && (
                  <button
                    className="clear-filter-btn"
                    onClick={() => setValidFilterType('all')}
                    title="Clear filter"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {getFilteredValidVessels().length > 0 ? (
            <div className="valid-vessels-cards-container">
              {getFilteredValidVessels().map(vessel => {
                const counts = getValidCertificateTypeCounts(vessel);
                const isExpanded = expandedValidVessels.has(vessel.id);
                
                return (
                  <div key={vessel.id} className="valid-vessel-card">
                    <div 
                      className="vessel-card-header"
                      onClick={() => toggleValidVesselExpansion(vessel.id)}
                    >
                      <div className="vessel-info">
                        <div className="vessel-name-section">
                          <span className="vessel-name">{vessel.vesselName || 'N/A'}</span>
                          <span className="vessel-imo">{vessel.imoNumber || 'No IMO'}</span>
                        </div>
                        <div className="vessel-summary">
                          <span className="total-valid">
                            {counts.total} valid item{counts.total !== 1 ? 's' : ''}
                          </span>
                          {counts.expiry > 0 && (
                            <button 
                              className={`expiry-count clickable-badge ${validFilterType === 'expiry' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setValidFilterType('expiry');
                              }}
                              title="Filter by Expiry Certificates"
                            >
                              {counts.expiry} expiry cert{counts.expiry !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.competency > 0 && (
                            <button 
                              className={`competency-count clickable-badge ${validFilterType === 'competency' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setValidFilterType('competency');
                              }}
                              title="Filter by Competency Certificates"
                            >
                              {counts.competency} competency cert{counts.competency !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.license > 0 && (
                            <button 
                              className={`license-count clickable-badge ${validFilterType === 'license' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setValidFilterType('license');
                              }}
                              title="Filter by Competency Licenses"
                            >
                              {counts.license} license{counts.license !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.sirb > 0 && (
                            <button 
                              className={`sirb-count clickable-badge ${validFilterType === 'sirb' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setValidFilterType('sirb');
                              }}
                              title="Filter by SIRB Certificates"
                            >
                              {counts.sirb} SIRB cert{counts.sirb !== 1 ? 's' : ''}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="expand-icon">
                        <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`}></i>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="vessel-certificates-list">
                        <div className="certificates-header">
                          <span>Certificate/License</span>
                          <span>Type</span>
                          <span>Expiry Date</span>
                          <span>Days Until Expiry</span>
                          <span>Status</span>
                        </div>
                        {vessel.validCertificates.map((cert, certIndex) => (
                          <div key={certIndex} className="certificate-item">
                            <span className="cert-name">{cert.name}</span>
                            <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>
                              {cert.type}
                            </span>
                            <span className="expiry-date">{cert.expiryDate}</span>
                            <span className={`days-valid ${cert.daysUntilExpiry === 'N/A' ? 'no-expiry' : cert.daysUntilExpiry > 365 ? 'long-term' : cert.daysUntilExpiry > 90 ? 'normal' : 'soon'}`}>
                              {cert.daysUntilExpiry === 'N/A' ? 'N/A' : `${cert.daysUntilExpiry} days`}
                            </span>
                            <span className="status-badge valid">VALID</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="no-valid-vessels">
              <i className="fas fa-check-circle"></i>
              <p>No valid certificates found!</p>
            </div>
          )}
        </div>
      )}

      {/* Expired Vessels Table */}
      {showExpiredTable && (
        <div className="expired-vessels-container">
          <div className="sticky-header-wrapper">
            <div className="expired-vessels-header">
              <h3>
                <i className="fas fa-exclamation-triangle"></i>
                Expired Certificates Report
              </h3>
              <button 
                className="close-expired-btn"
                onClick={() => {
                  setShowExpiredTable(false);
                  setShowExpiringTable(false);
                  setShowValidTable(false);
                  setShowMainTable(true);
                  setExpiredSearchTerm('');
                  setExpiredFilterType('all');
                  setExpiringSearchTerm('');
                  setExpiringFilterType('all');
                  setValidSearchTerm('');
                  setValidFilterType('all');
                  setExpandedVessels(new Set());
                  setExpandedExpiringVessels(new Set());
                  setExpandedValidVessels(new Set());
                }}
                title="Close expired vessels table"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Search and Filter Controls */}
            <div className="expired-search-filter-section">
              <div className="expired-search-group">
                <div className="expired-search-container">
                  <input
                    type="text"
                    placeholder="Search vessels or certificates..."
                    value={expiredSearchTerm}
                    onChange={(e) => setExpiredSearchTerm(e.target.value)}
                    className="expired-search-input"
                  />
                  {expiredSearchTerm && (
                    <button
                      className="clear-expired-search-btn"
                      onClick={() => setExpiredSearchTerm('')}
                      title="Clear search"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
              
              <div className="expired-filter-group">
                <label htmlFor="expiredFilterType" className="expired-filter-label">
                  <i className="fas fa-filter"></i>
                  Filter by Type
                </label>
                <select
                  id="expiredFilterType"
                  value={expiredFilterType}
                  onChange={(e) => setExpiredFilterType(e.target.value)}
                  className="expired-filter-select"
                >
                  <option value="all">All Types</option>
                  <option value="expiry">With Expiry Certificates</option>
                  <option value="competency">Competency Certificates</option>
                  <option value="license">Competency Licenses</option>
                  <option value="sirb">SIRB Certificates</option>
                </select>
                {expiredFilterType !== 'all' && (
                  <button
                    className="clear-filter-btn"
                    onClick={() => setExpiredFilterType('all')}
                    title="Clear filter"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {getFilteredExpiredVessels().length > 0 ? (
            <div className="expired-vessels-cards-container">
              {getFilteredExpiredVessels().map(vessel => {
                const counts = getCertificateTypeCounts(vessel);
                const isExpanded = expandedVessels.has(vessel.id);
                
                return (
                  <div key={vessel.id} className="expired-vessel-card">
                    <div 
                      className="vessel-card-header"
                      onClick={() => toggleVesselExpansion(vessel.id)}
                    >
                      <div className="vessel-info">
                        <div className="vessel-name-section">
                          <span className="vessel-name">{vessel.vesselName || 'N/A'}</span>
                          <span className="vessel-imo">{vessel.imoNumber || 'No IMO'}</span>
                        </div>
                        <div className="vessel-summary">
                          <span className="total-expired">
                            {counts.total} expired item{counts.total !== 1 ? 's' : ''}
                          </span>
                          {counts.expiry > 0 && (
                            <button 
                              className={`expiry-count clickable-badge ${expiredFilterType === 'expiry' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiredFilterType('expiry');
                              }}
                              title="Filter by Expiry Certificates"
                            >
                              {counts.expiry} expiry cert{counts.expiry !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.competency > 0 && (
                            <button 
                              className={`competency-count clickable-badge ${expiredFilterType === 'competency' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiredFilterType('competency');
                              }}
                              title="Filter by Competency Certificates"
                            >
                              {counts.competency} competency cert{counts.competency !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.license > 0 && (
                            <button 
                              className={`license-count clickable-badge ${expiredFilterType === 'license' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiredFilterType('license');
                              }}
                              title="Filter by Competency Licenses"
                            >
                              {counts.license} license{counts.license !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.sirb > 0 && (
                            <button 
                              className={`sirb-count clickable-badge ${expiredFilterType === 'sirb' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiredFilterType('sirb');
                              }}
                              title="Filter by SIRB Certificates"
                            >
                              {counts.sirb} SIRB cert{counts.sirb !== 1 ? 's' : ''}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="expand-icon">
                        <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`}></i>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="vessel-certificates-list">
                        <div className="certificates-header">
                          <span>Certificate/License</span>
                          <span>Type</span>
                          <span>Expiry Date</span>
                          <span>Days Expired</span>
                          <span>Status</span>
                        </div>
                        {vessel.expiredCertificates.map((cert, certIndex) => (
                          <div key={certIndex} className="certificate-item">
                            <span className="cert-name">{cert.name}</span>
                            <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>
                              {cert.type}
                            </span>
                            <span className="expiry-date">{cert.expiryDate}</span>
                            <span className={`days-expired ${cert.daysExpired > 90 ? 'critical' : cert.daysExpired > 30 ? 'warning' : 'recent'}`}>
                              {cert.daysExpired} days
                            </span>
                            <span className="status-badge expired">EXPIRED</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="no-expired-vessels">
              <i className="fas fa-check-circle"></i>
              <p>No expired certificates found!</p>
            </div>
          )}
        </div>
      )}

      {/* Expiring Vessels Table */}
      {showExpiringTable && (
        <div className="expiring-vessels-container">
          <div className="sticky-header-wrapper">
            <div className="expiring-vessels-header">
              <h3>
                <i className="fas fa-exclamation-triangle"></i>
                Expiring Certificates Report
              </h3>
              <button 
                className="close-expiring-btn"
                onClick={() => {
                  setShowExpiringTable(false);
                  setShowExpiredTable(false);
                  setShowValidTable(false);
                  setShowMainTable(true);
                  setExpiringSearchTerm('');
                  setExpiringFilterType('all');
                  setExpiredSearchTerm('');
                  setExpiredFilterType('all');
                  setValidSearchTerm('');
                  setValidFilterType('all');
                  setExpandedExpiringVessels(new Set());
                  setExpandedVessels(new Set());
                  setExpandedValidVessels(new Set());
                }}
                title="Close expiring vessels table"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Search and Filter Controls */}
            <div className="expiring-search-filter-section">
              <div className="expiring-search-group">
                <div className="expiring-search-container">
                  <i className="fas fa-search expiring-search-icon"></i>
                  <input
                    type="text"
                    placeholder="Search vessels or certificates..."
                    value={expiringSearchTerm}
                    onChange={(e) => setExpiringSearchTerm(e.target.value)}
                    className="expiring-search-input"
                  />
                  {expiringSearchTerm && (
                    <button
                      className="clear-expiring-search-btn"
                      onClick={() => setExpiringSearchTerm('')}
                      title="Clear search"
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  )}
                </div>
              </div>
              
              <div className="expiring-filter-group">
                <label htmlFor="expiringFilterType" className="expiring-filter-label">
                  <i className="fas fa-filter"></i>
                  Filter by Type
                </label>
                <select
                  id="expiringFilterType"
                  value={expiringFilterType}
                  onChange={(e) => setExpiringFilterType(e.target.value)}
                  className="expiring-filter-select"
                >
                  <option value="all">All Types</option>
                  <option value="expiry">With Expiry Certificates</option>
                  <option value="competency">Competency Certificates</option>
                  <option value="license">Competency Licenses</option>
                  <option value="sirb">SIRB Certificates</option>
                </select>
                {expiringFilterType !== 'all' && (
                  <button
                    className="clear-filter-btn"
                    onClick={() => setExpiringFilterType('all')}
                    title="Clear filter"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {getFilteredExpiringVessels().length > 0 ? (
            <div className="expiring-vessels-cards-container">
              {getFilteredExpiringVessels().map(vessel => {
                const counts = getExpiringCertificateTypeCounts(vessel);
                const isExpanded = expandedExpiringVessels.has(vessel.id);
                
                return (
                  <div key={vessel.id} className="expiring-vessel-card">
                    <div 
                      className="vessel-card-header"
                      onClick={() => toggleExpiringVesselExpansion(vessel.id)}
                    >
                      <div className="vessel-info">
                        <div className="vessel-name-section">
                          <span className="vessel-name">{vessel.vesselName || 'N/A'}</span>
                          <span className="vessel-imo">{vessel.imoNumber || 'No IMO'}</span>
                        </div>
                        <div className="vessel-summary">
                          <span className="total-expiring">
                            {counts.total} expiring item{counts.total !== 1 ? 's' : ''}
                          </span>
                          {counts.expiry > 0 && (
                            <button 
                              className={`expiry-count clickable-badge ${expiringFilterType === 'expiry' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiringFilterType('expiry');
                              }}
                              title="Filter by Expiry Certificates"
                            >
                              {counts.expiry} expiry cert{counts.expiry !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.competency > 0 && (
                            <button 
                              className={`competency-count clickable-badge ${expiringFilterType === 'competency' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiringFilterType('competency');
                              }}
                              title="Filter by Competency Certificates"
                            >
                              {counts.competency} competency cert{counts.competency !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.license > 0 && (
                            <button 
                              className={`license-count clickable-badge ${expiringFilterType === 'license' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiringFilterType('license');
                              }}
                              title="Filter by Competency Licenses"
                            >
                              {counts.license} license{counts.license !== 1 ? 's' : ''}
                            </button>
                          )}
                          {counts.sirb > 0 && (
                            <button 
                              className={`sirb-count clickable-badge ${expiringFilterType === 'sirb' ? 'active-filter' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpiringFilterType('sirb');
                              }}
                              title="Filter by SIRB Certificates"
                            >
                              {counts.sirb} SIRB cert{counts.sirb !== 1 ? 's' : ''}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="expand-icon">
                        <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`}></i>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="vessel-certificates-list">
                        <div className="certificates-header">
                          <span>Certificate/License</span>
                          <span>Type</span>
                          <span>Expiry Date</span>
                          <span>Days Until Expiry</span>
                          <span>Status</span>
                        </div>
                        {vessel.expiringCertificates.map((cert, certIndex) => (
                          <div key={certIndex} className="certificate-item">
                            <span className="cert-name">{cert.name}</span>
                            <span className={`cert-type-badge ${cert.type.toLowerCase()}`}>
                              {cert.type}
                            </span>
                            <span className="expiry-date">{cert.expiryDate}</span>
                            <span className={`days-expiring ${cert.daysUntilExpiry <= 7 ? 'urgent' : cert.daysUntilExpiry <= 14 ? 'warning' : 'normal'}`}>
                              {cert.daysUntilExpiry} days
                            </span>
                            <span className="status-badge expiring">EXPIRING</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="no-expiring-vessels">
              <i className="fas fa-check-circle"></i>
              <p>No expiring certificates found!</p>
            </div>
          )}
        </div>
      )}

      {/* Combined Search and Filter Section */}
      {showMainTable && (
        <div className="combined-search-filter-section">
        <div className="search-filter-controls">
          <div className="search-group">
            <div className="search-container">
              <input
                type="text"
                placeholder="Search vessels..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              {searchTerm && (
                <button
                  className="clear-search-btn"
                  onClick={() => setSearchTerm('')}
                  title="Clear search"
                >
                  ×
                </button>
              )}
            </div>
          </div>
          
          <div className="filter-group">
            <label htmlFor="dateFilter" className="filter-label">
              <i className="fas fa-calendar-alt"></i>
              Filter by Registration Date
            </label>
            <input
              type="date"
              id="dateFilter"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="date-filter-input"
            />
            {dateFilter && (
              <button
                className="clear-date-filter"
                onClick={() => setDateFilter('')}
                title="Clear date filter"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>
        </div>
        
        {(searchTerm || dateFilter) && (
          <div className="active-filters">
            <span className="filter-info">
              Showing {filteredVessels.length} of {vessels.length} approved vessels
              {searchTerm && <span className="filter-tag">Search: "{searchTerm}"</span>}
              {dateFilter && <span className="filter-tag">Date: {dateFilter}</span>}
            </span>
          </div>
        )}
        </div>
      )}
      
      {showMainTable && (
        <div className="vessel-table-container">
        <table className="vessel-table">
          <thead>
            <tr>
              <th>STN</th>
              <th>TYPE</th>
              <th>NAME OF VESSEL</th>
              <th>NAME OF MASTER</th>
              <th>CONTACT NR</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filteredVessels.map(vessel => (
              <tr key={vessel.id} className="vessel-row">
                <td className="station-col">CENT</td>
                <td className="type-col">
                  <span className="vessel-type-badge">{vessel.vesselType || 'N/A'}</span>
                </td>
                <td className="vessel-name-col">
                  <div className="vessel-name-cell">
                    <span className="vessel-name">{vessel.vesselName || 'N/A'}</span>
                  </div>
                </td>
                <td className="master-col">
                  <span className="master-name">{vessel.master || 'N.A'}</span>
                </td>
                <td className="contact-col">
                  <span className="contact-number">{vessel.contactNumber || 'N/A'}</span>
                </td>
                <td className="actions-col">
                  <div className="table-actions">
                    <button
                      className="table-view-btn"
                      onClick={() => navigate(`/admin/review?vessel=${vessel.id}`)}
                      title="Review Vessel Details"
                    >
                      <i className="fas fa-eye"></i>
                      View
                    </button>
                    <button
                      className="table-delete-btn"
                      onClick={() => handleDelete(vessel.id)}
                      title="Delete Vessel"
                    >
                      <i className="fas fa-trash"></i>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {showMainTable && filteredVessels.length === 0 && vessels.length > 0 && (
        <div className="no-vessels">
          No approved vessels found matching "{searchTerm}". Try a different search term.
        </div>
      )}
      
      {showMainTable && !loading && vessels.length === 0 && (
        <div className="no-vessels">
          No approved vessels found. Vessels will appear here once they are approved by an administrator.
        </div>
      )}
      </div>
    </div>
  );
}

export default VesselList;