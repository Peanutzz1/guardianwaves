import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import '../style.css';
import '../styles/vessel-arrival-departure-modal.css';

const VesselArrivalDepartureModal = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  
  const [formData, setFormData] = useState({
    // Vessel Information
    vesselName: '',
    grossTonnage: '',
    netTonnage: '',
    shippingCompany: '',
    captainName: '',
    numberOfCrew: '',
    
    // Port Movement Details
    lastPort: '',
    nextPort: '',
    ata: '',
    etd: '',
    
    // Onboard Details
    numberOfPassengers: '',
    rollingCargo: '',
    cargoOnboard: '',
    
    // Clearing Officer
    clearingOfficerName: '',
    clearingOfficerContact: '',
    
    // Movement Type
    movementType: 'arrival' // 'arrival' or 'departure'
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Clear errors when user starts typing
    if (error) setError('');
  };

  const validateForm = () => {
    if (!formData.vesselName.trim()) {
      setError('Vessel Name is required');
      return false;
    }
    if (!formData.shippingCompany.trim()) {
      setError('Shipping Company is required');
      return false;
    }
    if (!formData.captainName.trim()) {
      setError("Captain's Name is required");
      return false;
    }
    if (!formData.lastPort.trim()) {
      setError('Last Port is required');
      return false;
    }
    if (!formData.nextPort.trim()) {
      setError('Next Port is required');
      return false;
    }
    if (!formData.ata.trim()) {
      setError('ATA (Actual Time of Arrival) is required');
      return false;
    }
    if (!formData.etd.trim()) {
      setError('ETD (Estimated Time of Departure) is required');
      return false;
    }
    if (!formData.numberOfPassengers.trim()) {
      setError('Number of Passengers Onboard is required (use "Nil" if cargo-only)');
      return false;
    }
    if (!formData.clearingOfficerName.trim()) {
      setError('Clearing Officer Name is required');
      return false;
    }
    if (!formData.clearingOfficerContact.trim()) {
      setError('Clearing Officer Contact Number is required');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const logData = {
        ...formData,
        userId: user?.uid,
        userName: user?.displayName || user?.email,
        createdAt: serverTimestamp(),
        movementType: formData.movementType
      };

      await addDoc(collection(db, 'vesselArrivalDepartureLogs'), logData);
      
      setSuccess(true);
      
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
        movementType: 'arrival'
      });

      // Close modal after 2 seconds
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 2000);

    } catch (err) {
      console.error('Error submitting vessel log:', err);
      setError('Failed to submit log. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setError('');
      setSuccess(false);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="vessel-log-modal-container">
      <div className="vessel-log-modal">
        <div className="modal-header">
          <h2>Vessel Arrival / Departure Log</h2>
          <button className="close-btn" onClick={handleClose} disabled={loading}>
            <i className="fas fa-times"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="vessel-log-form">
          <div className="modal-content">
            {error && (
              <div className="error-message">
                <i className="fas fa-exclamation-triangle"></i>
                {error}
              </div>
            )}

            {success && (
              <div className="success-message">
                <i className="fas fa-check-circle"></i>
                Log submitted successfully!
              </div>
            )}

            {/* Movement Type Selection */}
            <div className="form-section">
              <div className="movement-type-selector">
                <label className="movement-type-label">Movement Type:</label>
                <div className="movement-type-buttons">
                  <button
                    type="button"
                    className={`movement-btn ${formData.movementType === 'arrival' ? 'active' : ''}`}
                    onClick={() => setFormData(prev => ({ ...prev, movementType: 'arrival' }))}
                    disabled={loading}
                  >
                    <i className="fas fa-anchor"></i>
                    Arrival
                  </button>
                  <button
                    type="button"
                    className={`movement-btn ${formData.movementType === 'departure' ? 'active' : ''}`}
                    onClick={() => setFormData(prev => ({ ...prev, movementType: 'departure' }))}
                    disabled={loading}
                  >
                    <i className="fas fa-ship"></i>
                    Departure
                  </button>
                </div>
              </div>
            </div>

            {/* 1. Vessel Information */}
            <div className="form-section">
              <h3 className="section-title">
                <span className="section-number">1.</span>
                Vessel Information
              </h3>
              
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="vesselName">
                    Name of Vessel <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="vesselName"
                    name="vesselName"
                    value={formData.vesselName}
                    onChange={handleChange}
                    placeholder="Enter vessel name"
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="grossTonnage">Gross Tonnage (GT)</label>
                  <input
                    type="text"
                    id="grossTonnage"
                    name="grossTonnage"
                    value={formData.grossTonnage}
                    onChange={handleChange}
                    placeholder="e.g., 5,000 GT"
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="netTonnage">Net Tonnage (NT)</label>
                  <input
                    type="text"
                    id="netTonnage"
                    name="netTonnage"
                    value={formData.netTonnage}
                    onChange={handleChange}
                    placeholder="e.g., 3,000 NT"
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="shippingCompany">
                    Shipping Company <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="shippingCompany"
                    name="shippingCompany"
                    value={formData.shippingCompany}
                    onChange={handleChange}
                    placeholder="Enter shipping company name"
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="captainName">
                    Captain's Name <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="captainName"
                    name="captainName"
                    value={formData.captainName}
                    onChange={handleChange}
                    placeholder="Enter captain's name"
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="numberOfCrew">Number of Crew Onboard</label>
                  <input
                    type="number"
                    id="numberOfCrew"
                    name="numberOfCrew"
                    value={formData.numberOfCrew}
                    onChange={handleChange}
                    placeholder="e.g., 25"
                    min="0"
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            {/* 2. Port Movement Details */}
            <div className="form-section">
              <h3 className="section-title">
                <span className="section-number">2.</span>
                Port Movement Details
              </h3>
              
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="lastPort">
                    Last Port <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="lastPort"
                    name="lastPort"
                    value={formData.lastPort}
                    onChange={handleChange}
                    placeholder="Enter last port"
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="nextPort">
                    Next Port <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="nextPort"
                    name="nextPort"
                    value={formData.nextPort}
                    onChange={handleChange}
                    placeholder="Enter next port"
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="ata">
                    ATA (Actual Time of Arrival) <span className="required">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    id="ata"
                    name="ata"
                    value={formData.ata}
                    onChange={handleChange}
                    required
                    disabled={loading}
                  />
                  <small className="field-hint">Actual arrival time</small>
                </div>
                <div className="form-group">
                  <label htmlFor="etd">
                    ETD (Estimated Time of Departure) <span className="required">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    id="etd"
                    name="etd"
                    value={formData.etd}
                    onChange={handleChange}
                    required
                    disabled={loading}
                  />
                  <small className="field-hint">Planned departure time</small>
                </div>
              </div>
            </div>

            {/* 3. Onboard Details */}
            <div className="form-section">
              <h3 className="section-title">
                <span className="section-number">3.</span>
                Onboard Details
              </h3>
              
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="numberOfPassengers">
                    Number of Passengers Onboard <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="numberOfPassengers"
                    name="numberOfPassengers"
                    value={formData.numberOfPassengers}
                    onChange={handleChange}
                    placeholder='Enter number or "Nil" if cargo-only'
                    required
                    disabled={loading}
                  />
                  <small className="field-hint">Write "Nil" if cargo-only vessel</small>
                </div>
                <div className="form-group">
                  <label htmlFor="rollingCargo">Rolling Cargo Onboard</label>
                  <input
                    type="text"
                    id="rollingCargo"
                    name="rollingCargo"
                    value={formData.rollingCargo}
                    onChange={handleChange}
                    placeholder="e.g., 5 trucks, 2 cars"
                    disabled={loading}
                  />
                  <small className="field-hint">Trucks, cars, motorcycles, etc. (if applicable)</small>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group full-width">
                  <label htmlFor="cargoOnboard">Cargo Onboard</label>
                  <textarea
                    id="cargoOnboard"
                    name="cargoOnboard"
                    value={formData.cargoOnboard}
                    onChange={handleChange}
                    placeholder="e.g., 64,000 sacks of cement"
                    rows="3"
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            {/* 4. Clearing Officer */}
            <div className="form-section">
              <h3 className="section-title">
                <span className="section-number">4.</span>
                Clearing Officer
              </h3>
              
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="clearingOfficerName">
                    Name of Clearing Officer <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="clearingOfficerName"
                    name="clearingOfficerName"
                    value={formData.clearingOfficerName}
                    onChange={handleChange}
                    placeholder="Enter clearing officer name"
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="clearingOfficerContact">
                    Contact Number <span className="required">*</span>
                  </label>
                  <input
                    type="tel"
                    id="clearingOfficerContact"
                    name="clearingOfficerContact"
                    value={formData.clearingOfficerContact}
                    onChange={handleChange}
                    placeholder="Enter contact number"
                    required
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="modal-actions">
            <button 
              type="button"
              className="btn-secondary" 
              onClick={handleClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="btn-primary" 
              disabled={loading}
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  Submitting...
                </>
              ) : (
                <>
                  <i className="fas fa-save"></i>
                  Submit Log
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VesselArrivalDepartureModal;

