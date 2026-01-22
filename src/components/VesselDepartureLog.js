import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, query, getDocs, where, addDoc, updateDoc, doc, serverTimestamp, orderBy } from 'firebase/firestore';
import { SHIPPING_COMPANIES } from '../models/ShippingCompanies';
import '../styles/vessel-departure-log.css';
import '../styles/vessel-arrival-departure-modal.css';

const VesselDepartureLog = () => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showFormModal, setShowFormModal] = useState(false);
  const [dateFilter, setDateFilter] = useState({ startDate: '', endDate: '' });
  const [shippingCompanies, setShippingCompanies] = useState([]);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingLogId, setEditingLogId] = useState(null);
  
  // Form state
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState(false);
  const [formData, setFormData] = useState({
    vesselName: '',
    grossTonnage: '',
    netTonnage: '',
    shippingCompany: '',
    captainName: '',
    numberOfCrew: '',
    lastPort: '',
    nextPort: '',
    ata: '',
    etd: '',
    numberOfPassengers: '',
    rollingCargo: '',
    cargoOnboard: '',
    clearingOfficerName: '',
    clearingOfficerContact: '',
    movementType: 'arrival'
  });

  useEffect(() => {
    if (user) {
      fetchLogs();
      fetchShippingCompanies();
    }
  }, [user]);

  const fetchShippingCompanies = async () => {
    try {
      const companiesRef = collection(db, 'shippingCompanies');
      const q = query(companiesRef, orderBy('name', 'asc'));
      const snapshot = await getDocs(q);
      
      let companiesData = snapshot.docs
        .filter(doc => !doc.data().isSoftDeleted)
        .map(doc => ({
          id: doc.id,
          name: doc.data().name || doc.data().companyName,
          ...doc.data()
        }));

      // If no companies in database, use the predefined list
      if (companiesData.length === 0) {
        companiesData = SHIPPING_COMPANIES.map(company => ({
          name: company.name
        }));
      }
      
      // Sort alphabetically by name
      companiesData.sort((a, b) => a.name.localeCompare(b.name));
      setShippingCompanies(companiesData);
    } catch (error) {
      console.error('Error fetching shipping companies:', error);
      // Fallback to predefined list if database error
      const fallbackCompanies = SHIPPING_COMPANIES.map(company => ({
        name: company.name
      }));
      fallbackCompanies.sort((a, b) => a.name.localeCompare(b.name));
      setShippingCompanies(fallbackCompanies);
    }
  };

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const logsRef = collection(db, 'vesselArrivalDepartureLogs');
      
      // Fetch all logs for user first, then filter and sort in memory
      // This avoids Firestore index requirements
      const q = query(logsRef, where('userId', '==', user.uid));
      const querySnapshot = await getDocs(q);
      
      let logsData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date()
      }));

      // Sort by creation date (newest first)
      logsData.sort((a, b) => b.createdAt - a.createdAt);

      setLogs(logsData);
    } catch (error) {
      console.error('Error fetching logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = logs.filter(log => {
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = (
        log.vesselName?.toLowerCase().includes(searchLower) ||
        log.shippingCompany?.toLowerCase().includes(searchLower) ||
        log.captainName?.toLowerCase().includes(searchLower) ||
        log.lastPort?.toLowerCase().includes(searchLower) ||
        log.nextPort?.toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }

    // Date filter
    if (dateFilter.startDate || dateFilter.endDate) {
      const logDate = log.createdAt;
      if (!logDate) return false;

      const logDateObj = logDate.toDate ? logDate.toDate() : new Date(logDate);
      const logDateOnly = new Date(logDateObj.getFullYear(), logDateObj.getMonth(), logDateObj.getDate());

      if (dateFilter.startDate) {
        const startDate = new Date(dateFilter.startDate);
        if (logDateOnly < startDate) return false;
      }

      if (dateFilter.endDate) {
        const endDate = new Date(dateFilter.endDate);
        endDate.setHours(23, 59, 59, 999); // Include the entire end date
        if (logDateOnly > endDate) return false;
      }
    }

    return true;
  });

  const formatDate = (date) => {
    if (!date) return 'N/A';
    if (date.toDate) {
      date = date.toDate();
    }
    return new Date(date).toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (formError) setFormError('');
  };

  const validateForm = () => {
    if (!formData.vesselName.trim()) {
      setFormError('Vessel Name is required');
      return false;
    }
    if (!formData.shippingCompany.trim()) {
      setFormError('Shipping Company is required');
      return false;
    }
    if (!formData.captainName.trim()) {
      setFormError("Captain's Name is required");
      return false;
    }
    
    // Check if it's an arrival log (has Last Port and ATA)
    const isArrival = formData.lastPort.trim() || formData.ata.trim();
    
    if (isArrival) {
      // It's an arrival log - validate arrival requirements
      if (!formData.lastPort.trim()) {
        setFormError('Last Port is required for Arrival logs');
        return false;
      }
      if (!formData.ata.trim()) {
        setFormError('ATA (Actual Time of Arrival) is required');
        return false;
      }
    }
    // For departure logs, Next Port and ETD are optional, so no validation needed
    
    if (!formData.numberOfPassengers.trim()) {
      setFormError('Number of Passengers Onboard is required (use "Nil" if cargo-only)');
      return false;
    }
    if (!formData.clearingOfficerName.trim()) {
      setFormError('Clearing Officer Name is required');
      return false;
    }
    if (!formData.clearingOfficerContact.trim()) {
      setFormError('Clearing Officer Contact Number is required');
      return false;
    }
    return true;
  };

  const handleEditClick = (log) => {
    // Convert Firestore timestamps to datetime-local format
    const formatDateTimeLocal = (timestamp) => {
      if (!timestamp) return '';
      try {
        let date;
        if (timestamp.toDate) {
          // Firestore Timestamp
          date = timestamp.toDate();
        } else if (timestamp instanceof Date) {
          // Already a Date object
          date = timestamp;
        } else if (typeof timestamp === 'string') {
          // String date
          date = new Date(timestamp);
        } else {
          // Try to convert
          date = new Date(timestamp);
        }
        
        // Check if date is valid
        if (isNaN(date.getTime())) return '';
        
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
      } catch (error) {
        console.error('Error formatting date:', error);
        return '';
      }
    };

    setFormData({
      vesselName: log.vesselName || '',
      grossTonnage: log.grossTonnage || '',
      netTonnage: log.netTonnage || '',
      shippingCompany: log.shippingCompany || '',
      captainName: log.captainName || '',
      numberOfCrew: log.numberOfCrew || '',
      lastPort: log.lastPort || '',
      nextPort: log.nextPort || '',
      ata: formatDateTimeLocal(log.ata) || '',
      etd: formatDateTimeLocal(log.etd) || '',
      numberOfPassengers: log.numberOfPassengers || '',
      rollingCargo: log.rollingCargo || '',
      cargoOnboard: log.cargoOnboard || '',
      clearingOfficerName: log.clearingOfficerName || '',
      clearingOfficerContact: log.clearingOfficerContact || '',
      movementType: log.movementType || 'arrival'
    });
    setEditingLogId(log.id);
    setShowFormModal(true);
    setFormError('');
    setFormSuccess(false);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess(false);

    // Auto-detect movement type based on filled fields
    let detectedMovementType = 'departure'; // default to departure
    if (formData.lastPort.trim() && formData.ata.trim()) {
      detectedMovementType = 'arrival';
    } else if (formData.lastPort.trim() || formData.ata.trim()) {
      detectedMovementType = 'arrival';
    } else if (formData.nextPort.trim() || formData.etd.trim()) {
      detectedMovementType = 'departure';
    } else {
      // If neither arrival nor departure fields are filled, default to departure
      detectedMovementType = 'departure';
    }

    if (!validateForm()) {
      return;
    }

    setFormLoading(true);

    try {
      const logData = {
        ...formData,
        userId: user?.uid,
        userName: user?.displayName || user?.email,
        movementType: detectedMovementType
      };

      if (editingLogId) {
        // Update existing log
        await updateDoc(doc(db, 'vesselArrivalDepartureLogs', editingLogId), logData);
        setFormSuccess(true);
        setEditingLogId(null);
      } else {
        // Create new log
        await addDoc(collection(db, 'vesselArrivalDepartureLogs'), {
          ...logData,
          createdAt: serverTimestamp()
        });
        setFormSuccess(true);
      }
      
      // Reset form
      setFormData({
        vesselName: '',
        grossTonnage: '',
        netTonnage: '',
        shippingCompany: '',
        captainName: '',
        numberOfCrew: '',
        lastPort: '',
        nextPort: '',
        ata: '',
        etd: '',
        numberOfPassengers: '',
        rollingCargo: '',
        cargoOnboard: '',
        clearingOfficerName: '',
        clearingOfficerContact: '',
        movementType: detectedMovementType // Keep the detected type
      });

      // Refresh logs
      await fetchLogs();

      // Clear success message and close modal after 2 seconds
      setTimeout(() => {
        setFormSuccess(false);
        setShowFormModal(false);
        setEditingLogId(null);
      }, 2000);

    } catch (err) {
      console.error('Error submitting vessel log:', err);
      setFormError(editingLogId ? 'Failed to update log. Please try again.' : 'Failed to submit log. Please try again.');
    } finally {
      setFormLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="departure-log-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading departure logs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="departure-log-container">
      {/* Header Section */}
      <div className="departure-log-header">
        <div className="header-content">
          <h1>Vessel Arrival & Departure Log</h1>
          <p className="subtitle">View and manage all vessel arrival and departure records</p>
        </div>
        <button 
          className="btn-add-log"
          onClick={() => {
            setEditingLogId(null);
            setFormData({
              vesselName: '',
              grossTonnage: '',
              netTonnage: '',
              shippingCompany: '',
              captainName: '',
              numberOfCrew: '',
              lastPort: '',
              nextPort: '',
              ata: '',
              etd: '',
              numberOfPassengers: '',
              rollingCargo: '',
              cargoOnboard: '',
              clearingOfficerName: '',
              clearingOfficerContact: '',
              movementType: 'arrival'
            });
            setFormError('');
            setFormSuccess(false);
            setShowFormModal(true);
          }}
        >
          <i className="fas fa-plus"></i>
          Add New Log
        </button>
      </div>

      {/* Search and Filter Section */}
      <div className="filters-section">
        <div className="search-group" style={{ width: '100%', maxWidth: '500px' }}>
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search by vessel name, company, ports..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>

        <div className="date-filter-group">
          <label>Filter by Date:</label>
          <div className="date-inputs">
            <input
              type="date"
              value={dateFilter.startDate}
              onChange={(e) => setDateFilter(prev => ({ ...prev, startDate: e.target.value }))}
              placeholder="Start Date"
              className="date-input"
            />
            <span className="date-separator">to</span>
            <input
              type="date"
              value={dateFilter.endDate}
              onChange={(e) => setDateFilter(prev => ({ ...prev, endDate: e.target.value }))}
              placeholder="End Date"
              className="date-input"
            />
            {(dateFilter.startDate || dateFilter.endDate) && (
              <button
                className="clear-date-filter"
                onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                title="Clear date filter"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="table-container">
        {filteredLogs.length > 0 ? (
          <div className="table-wrapper">
            <table className="departure-log-table" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '140px' }}>Date & Time</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '180px' }}>Vessel Name</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '150px' }}>Shipping Company</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '120px' }}>Captain</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Last Port</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Next Port</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '160px', backgroundColor: '#e3f2fd', color: '#0d47a1' }}>
                    <i className="fas fa-arrow-down" style={{ marginRight: '6px' }}></i>ATA
                  </th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '160px', backgroundColor: '#fff3cd', color: '#856404' }}>
                    <i className="fas fa-arrow-up" style={{ marginRight: '6px' }}></i>ETD
                  </th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Passengers</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '80px' }}>Crew</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '120px' }}>Clearing Officer</th>
                  <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '120px', position: 'sticky', right: 0, background: 'linear-gradient(135deg, #0A2647, #2E8BC0)', zIndex: 11 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="date-cell" style={{ padding: '10px', whiteSpace: 'nowrap', fontSize: '12px' }}>
                      {formatDate(log.createdAt)}
                    </td>
                    <td className="vessel-name-cell" style={{ padding: '10px' }}>
                      <strong style={{ display: 'block', marginBottom: '4px', color: '#2c3e50' }}>{log.vesselName || 'N/A'}</strong>
                      {log.grossTonnage && (
                        <span className="tonnage-info" style={{ fontSize: '11px', color: '#6c757d' }}>
                          {log.grossTonnage} GT / {log.netTonnage || 'N/A'} NT
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{log.shippingCompany || 'N/A'}</td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{log.captainName || 'N/A'}</td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{log.lastPort || 'N/A'}</td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{log.nextPort || 'N/A'}</td>
                    <td 
                      className="ata-cell" 
                      style={{ 
                        padding: '10px', 
                        whiteSpace: 'nowrap', 
                        fontSize: '12px',
                        backgroundColor: '#e3f2fd',
                        fontWeight: '500',
                        color: '#0d47a1'
                      }}
                    >
                      {log.ata ? formatDate(log.ata) : 'N/A'}
                    </td>
                    <td 
                      className="etd-cell" 
                      style={{ 
                        padding: '10px', 
                        whiteSpace: 'nowrap', 
                        fontSize: '12px',
                        backgroundColor: '#fff3cd',
                        fontWeight: '500',
                        color: '#856404'
                      }}
                    >
                      {log.etd ? formatDate(log.etd) : 'N/A'}
                    </td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>
                      <span className={log.numberOfPassengers?.toLowerCase() === 'nil' ? 'nil-text' : ''}>
                        {log.numberOfPassengers || 'N/A'}
                      </span>
                    </td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{log.numberOfCrew || 'N/A'}</td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>
                      <div className="officer-info">
                        <div>{log.clearingOfficerName || 'N/A'}</div>
                        {log.clearingOfficerContact && (
                          <small style={{ fontSize: '11px', color: '#6c757d' }}>{log.clearingOfficerContact}</small>
                        )}
                      </div>
                    </td>
                    <td style={{ 
                      padding: '10px', 
                      position: 'sticky', 
                      right: 0, 
                      backgroundColor: 'white',
                      zIndex: 10,
                      boxShadow: '-2px 0 4px rgba(0, 0, 0, 0.1)'
                    }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'center' }}>
                        <button
                          className="btn-view-details"
                          title="View Details"
                          onClick={() => {
                            setSelectedLog(log);
                            setShowDetailModal(true);
                          }}
                          style={{
                            padding: '8px',
                            border: '1px solid #0A4D68',
                            borderRadius: '6px',
                            backgroundColor: '#0A4D68',
                            color: 'white',
                            cursor: 'pointer',
                            fontSize: '14px',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '36px',
                            height: '36px'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#088395';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                            e.currentTarget.style.boxShadow = '0 2px 4px rgba(10, 77, 104, 0.3)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#0A4D68';
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                        <button
                          className="btn-edit-details"
                          title="Edit Log"
                          onClick={() => handleEditClick(log)}
                          style={{
                            padding: '8px',
                            border: '1px solid #28a745',
                            borderRadius: '6px',
                            backgroundColor: '#28a745',
                            color: 'white',
                            cursor: 'pointer',
                            fontSize: '14px',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '36px',
                            height: '36px'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#218838';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                            e.currentTarget.style.boxShadow = '0 2px 4px rgba(40, 167, 69, 0.3)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#28a745';
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        >
                          <i className="fas fa-edit"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="no-logs">
            <i className="fas fa-clipboard-list"></i>
            <h3>No logs found</h3>
            <p>
              {(searchTerm || dateFilter.startDate || dateFilter.endDate)
                ? 'Try adjusting your search or date filter criteria'
                : 'No logs found. Use the "Add New Log" button to add your first vessel arrival or departure log.'}
            </p>
            {!searchTerm && !dateFilter.startDate && !dateFilter.endDate && (
              <button 
                className="btn-add-log"
                onClick={() => setShowFormModal(true)}
              >
                <i className="fas fa-plus"></i>
                Add New Log
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modal Form Section */}
      {showFormModal && (
        <div className="vessel-log-modal-container" onClick={(e) => {
          if (e.target.classList.contains('vessel-log-modal-container')) {
            if (!formLoading) setShowFormModal(false);
          }
        }}>
          <div className="vessel-log-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingLogId ? 'Edit Vessel Arrival & Departure Log' : 'Vessel Arrival & Departure Log'}</h2>
              <button className="close-btn" onClick={() => {
                if (!formLoading) {
                  setShowFormModal(false);
                  setFormError('');
                  setFormSuccess(false);
                  setEditingLogId(null);
                }
              }} disabled={formLoading}>
                <i className="fas fa-times"></i>
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="vessel-log-form">
              <div className="modal-content">
                {formError && (
                  <div className="error-message">
                    <i className="fas fa-exclamation-triangle"></i>
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div className="success-message">
                    <i className="fas fa-check-circle"></i>
                    Log submitted successfully!
                  </div>
                )}

                {/* Compact Table-Style Form */}
                <div className="form-table-container">
              <table className="form-table">
                <thead>
                  <tr>
                    <th colSpan="2">Vessel Arrival & Departure Log</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="form-label">
                      Name of Vessel <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="vesselName"
                        name="vesselName"
                        value={formData.vesselName}
                        onChange={handleFormChange}
                        placeholder="Enter vessel name"
                        required
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">GT/NT</td>
                    <td className="form-input">
                      <div className="tonnage-inputs">
                        <input
                          type="text"
                          id="grossTonnage"
                          name="grossTonnage"
                          value={formData.grossTonnage}
                          onChange={handleFormChange}
                          placeholder="GT (e.g., 5,000)"
                          disabled={formLoading}
                          className="tonnage-input"
                        />
                        <span className="tonnage-separator">/</span>
                        <input
                          type="text"
                          id="netTonnage"
                          name="netTonnage"
                          value={formData.netTonnage}
                          onChange={handleFormChange}
                          placeholder="NT (e.g., 3,000)"
                          disabled={formLoading}
                          className="tonnage-input"
                        />
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Shipping Company <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <select
                        id="shippingCompany"
                        name="shippingCompany"
                        value={formData.shippingCompany}
                        onChange={handleFormChange}
                        required
                        disabled={formLoading}
                        className="form-select"
                      >
                        <option value="">Select shipping company</option>
                        {shippingCompanies.map((company, index) => (
                          <option key={company.id || index} value={company.name}>
                            {company.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Last Port <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="lastPort"
                        name="lastPort"
                        value={formData.lastPort}
                        onChange={handleFormChange}
                        placeholder="Enter last port (for Arrival)"
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Next Port
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="nextPort"
                        name="nextPort"
                        value={formData.nextPort}
                        onChange={handleFormChange}
                        placeholder="Enter next port (for Departure)"
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      ATA <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="datetime-local"
                        id="ata"
                        name="ata"
                        value={formData.ata}
                        onChange={handleFormChange}
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      ETD
                    </td>
                    <td className="form-input">
                      <input
                        type="datetime-local"
                        id="etd"
                        name="etd"
                        value={formData.etd}
                        onChange={handleFormChange}
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Number of Passengers Onboard <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="numberOfPassengers"
                        name="numberOfPassengers"
                        value={formData.numberOfPassengers}
                        onChange={handleFormChange}
                        placeholder='Enter number or "Nil" if cargo-only'
                        required
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">Rolling Cargo Onboard</td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="rollingCargo"
                        name="rollingCargo"
                        value={formData.rollingCargo}
                        onChange={handleFormChange}
                        placeholder="e.g., 5 trucks, 2 cars"
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">Cargo Onboard</td>
                    <td className="form-input">
                      <textarea
                        id="cargoOnboard"
                        name="cargoOnboard"
                        value={formData.cargoOnboard}
                        onChange={handleFormChange}
                        placeholder="e.g., 64,000 sacks of cement"
                        rows="2"
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Captain's Name <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="captainName"
                        name="captainName"
                        value={formData.captainName}
                        onChange={handleFormChange}
                        placeholder="Enter captain's name"
                        required
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">Number of Crew</td>
                    <td className="form-input">
                      <input
                        type="number"
                        id="numberOfCrew"
                        name="numberOfCrew"
                        value={formData.numberOfCrew}
                        onChange={handleFormChange}
                        placeholder="e.g., 25"
                        min="0"
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Clearing Officer <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="text"
                        id="clearingOfficerName"
                        name="clearingOfficerName"
                        value={formData.clearingOfficerName}
                        onChange={handleFormChange}
                        placeholder="Enter clearing officer name"
                        required
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="form-label">
                      Contact Number <span className="required">*</span>
                    </td>
                    <td className="form-input">
                      <input
                        type="tel"
                        id="clearingOfficerContact"
                        name="clearingOfficerContact"
                        value={formData.clearingOfficerContact}
                        onChange={handleFormChange}
                        placeholder="Enter contact number"
                        required
                        disabled={formLoading}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
              </div>

              <div className="modal-actions">
                <button 
                  type="button"
                  className="btn-secondary" 
                  onClick={() => {
                    if (!formLoading) {
                      setShowFormModal(false);
                      setFormError('');
                      setFormSuccess(false);
                      setEditingLogId(null);
                    }
                  }}
                  disabled={formLoading}
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="btn-primary" 
                  disabled={formLoading}
                >
                  {formLoading ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      {editingLogId ? 'Updating...' : 'Submitting...'}
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save"></i>
                      {editingLogId ? 'Update Log' : 'Submit Log'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedLog && (
        <div 
          className="modal-overlay" 
          onClick={(e) => {
            if (e.target.classList.contains('modal-overlay')) {
              setShowDetailModal(false);
              setSelectedLog(null);
            }
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
        >
          <div 
            className="review-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              width: '95%',
              maxWidth: '900px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
            }}
          >
            <div className="modal-header" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '20px 30px',
              borderBottom: '1px solid #e9ecef',
              background: '#f8f9fa',
              borderRadius: '12px 12px 0 0'
            }}>
              <h2 style={{ margin: 0, color: '#2c3e50', fontSize: '24px' }}>
                Vessel Departure & Arrival Log Details
              </h2>
              <button 
                className="modal-close"
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedLog(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  color: '#6c757d',
                  cursor: 'pointer',
                  padding: '5px',
                  borderRadius: '50%',
                  transition: 'background 0.2s ease',
                  width: '36px',
                  height: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e9ecef';
                  e.currentTarget.style.color = '#2c3e50';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'none';
                  e.currentTarget.style.color = '#6c757d';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-content" style={{ padding: '30px' }}>
              {/* Vessel Header Card */}
              <div style={{
                background: 'linear-gradient(135deg, #0A4D68 0%, #088395 100%)',
                color: 'white',
                padding: '24px',
                borderRadius: '12px',
                marginBottom: '24px'
              }}>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '28px', fontWeight: '700' }}>
                  {selectedLog.vesselName || 'N/A'}
                </h3>
                {selectedLog.grossTonnage && (
                  <div style={{ fontSize: '16px', opacity: 0.9, marginBottom: '12px' }}>
                    {selectedLog.grossTonnage} GT / {selectedLog.netTonnage || 'N/A'} NT
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', opacity: 0.9 }}>
                  <i className="fas fa-calendar-alt"></i>
                  <span>Submitted: {formatDate(selectedLog.createdAt)}</span>
                </div>
              </div>

              {/* Details Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px',
                marginBottom: '24px'
              }}>
                {/* Left Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Shipping Company
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.shippingCompany || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Last Port
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.lastPort || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: '#e3f2fd',
                    border: '2px solid #0d47a1',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#0d47a1', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      <i className="fas fa-arrow-down" style={{ marginRight: '6px' }}></i>
                      ATA (Actual Time of Arrival)
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: '#0d47a1' }}>
                      {selectedLog.ata ? formatDate(selectedLog.ata) : 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Passengers
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.numberOfPassengers || 'N/A'}
                    </div>
                  </div>
                </div>

                {/* Right Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Captain
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.captainName || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Next Port
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.nextPort || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: '#fff3cd',
                    border: '2px solid #856404',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#856404', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      <i className="fas fa-arrow-up" style={{ marginRight: '6px' }}></i>
                      ETD (Estimated Time of Departure)
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: '#856404' }}>
                      {selectedLog.etd ? formatDate(selectedLog.etd) : 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Crew
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.numberOfCrew || 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Cargo Information */}
              {(selectedLog.rollingCargo || selectedLog.cargoOnboard) && (
                <div style={{
                  background: '#f8f9fa',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '20px',
                  marginBottom: '24px'
                }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '600', color: '#2c3e50' }}>
                    Cargo Information
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
                    {selectedLog.rollingCargo && (
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                          Rolling Cargo Onboard
                        </label>
                        <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                          {selectedLog.rollingCargo}
                        </div>
                      </div>
                    )}
                    {selectedLog.cargoOnboard && (
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                          Cargo Onboard
                        </label>
                        <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                          {selectedLog.cargoOnboard}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Clearing Officer & Submitted By */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px',
                marginBottom: '24px'
              }}>
                <div style={{
                  background: 'white',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                    Clearing Officer
                  </label>
                  <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50', marginBottom: '8px' }}>
                    {selectedLog.clearingOfficerName || 'N/A'}
                  </div>
                  {selectedLog.clearingOfficerContact && (
                    <div style={{ fontSize: '14px', color: '#6c757d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fas fa-phone"></i>
                      {selectedLog.clearingOfficerContact}
                    </div>
                  )}
                </div>

                <div style={{
                  background: 'white',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                    Submitted By
                  </label>
                  <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                    {selectedLog.userName || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Movement Type Badge */}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 16px',
                  borderRadius: '20px',
                  fontSize: '14px',
                  fontWeight: '600',
                  backgroundColor: selectedLog.movementType === 'departure' ? '#fff3cd' : '#d4edda',
                  color: selectedLog.movementType === 'departure' ? '#856404' : '#155724',
                  border: `2px solid ${selectedLog.movementType === 'departure' ? '#ffc107' : '#28a745'}`
                }}>
                  <i className={`fas fa-${selectedLog.movementType === 'departure' ? 'ship' : 'anchor'}`}></i>
                  {selectedLog.movementType === 'departure' ? 'Departure' : 'Arrival'}
                </span>
              </div>
            </div>

            <div style={{
              padding: '20px 30px',
              borderTop: '1px solid #e9ecef',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              background: '#f8f9fa',
              borderRadius: '0 0 12px 12px'
            }}>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedLog(null);
                }}
                style={{
                  padding: '10px 24px',
                  border: 'none',
                  borderRadius: '6px',
                  backgroundColor: '#0A4D68',
                  color: 'white',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#088395';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#0A4D68';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VesselDepartureLog;

