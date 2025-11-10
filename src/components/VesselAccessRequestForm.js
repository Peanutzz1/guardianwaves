import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import vesselAccessRequestService from '../services/vesselAccessRequestService';
import vesselValidationService from '../services/vesselValidationService';
import { toast } from 'react-toastify';
import '../styles/vessel-access-request.css';

const VesselAccessRequestForm = ({ onSuccess, onCancel }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [formData, setFormData] = useState({
    vesselName: '',
    position: '',
    additionalInfo: '',
    requestType: 'crew_access'
  });
  const [errors, setErrors] = useState({});
  const [vesselSearchResults, setVesselSearchResults] = useState([]);
  const [selectedVessel, setSelectedVessel] = useState(null);
  const [showVesselSearch, setShowVesselSearch] = useState(false);

  // Vessel positions
  const vesselPositions = [
    'Master',
    'Chief Officer',
    'Chief Engineer',
    '2nd Officer',
    '3rd Officer',
    'Engineer',
    'Deck Rating',
    'Engine Rating',
    'Cook',
    'Steward',
    'Other'
  ];

  // Search for vessels by name
  const searchVessels = async (vesselName) => {
    if (!vesselName || vesselName.trim().length < 3) {
      setVesselSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const result = await vesselValidationService.checkVesselNameExists(vesselName);
      
      if (result.exists && result.vessel) {
        setVesselSearchResults([result.vessel]);
        setSelectedVessel(result.vessel);
      } else {
        setVesselSearchResults([]);
        setSelectedVessel(null);
      }
    } catch (error) {
      console.error('Error searching vessels:', error);
      setVesselSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  // Handle vessel name input
  const handleVesselNameChange = (e) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, vesselName: value }));
    setErrors(prev => ({ ...prev, vesselName: '' }));
    
    // Search for vessels as user types
    if (value.trim().length >= 3) {
      searchVessels(value);
    } else {
      setVesselSearchResults([]);
      setSelectedVessel(null);
    }
  };

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    if (!formData.vesselName.trim()) {
      newErrors.vesselName = 'Vessel name is required';
    } else if (!selectedVessel) {
      newErrors.vesselName = 'Please select a valid vessel from the search results';
    }

    if (!formData.position.trim()) {
      newErrors.position = 'Your position is required';
    }

    if (!formData.additionalInfo.trim()) {
      newErrors.additionalInfo = 'Please provide additional information about your request';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      const requestData = {
        vesselId: selectedVessel.id,
        vesselName: selectedVessel.vesselName,
        requesterId: user.uid,
        requesterEmail: user.email,
        requesterName: user.username || user.email,
        position: formData.position,
        requestType: formData.requestType,
        additionalInfo: formData.additionalInfo,
        accessLevel: 'crew'
      };

      const result = await vesselAccessRequestService.createAccessRequest(requestData);

      if (result.success) {
        toast.success('Access request submitted successfully! Admin will review your request.');
        if (onSuccess) {
          onSuccess(result.requestId);
        }
      } else {
        toast.error(result.error || 'Failed to submit access request');
      }
    } catch (error) {
      console.error('Error submitting access request:', error);
      toast.error('Failed to submit access request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vessel-access-request-form">
      <div className="form-header">
        <h2>Request Vessel Access</h2>
        <p>Request access to an existing vessel if you are a crew member</p>
      </div>

      <form onSubmit={handleSubmit} className="access-request-form">
        {/* Vessel Name Search */}
        <div className="form-group">
          <label htmlFor="vesselName">
            Vessel Name <span className="required">*</span>
          </label>
          <div className="vessel-search-container">
            <input
              type="text"
              id="vesselName"
              name="vesselName"
              value={formData.vesselName}
              onChange={handleVesselNameChange}
              placeholder="Type vessel name to search..."
              className={`form-input ${errors.vesselName ? 'error' : ''}`}
              disabled={loading}
            />
            {searching && (
              <div className="search-indicator">
                <i className="fas fa-spinner fa-spin"></i>
              </div>
            )}
          </div>
          {errors.vesselName && (
            <span className="error-text">{errors.vesselName}</span>
          )}
          
          {/* Vessel Search Results */}
          {vesselSearchResults.length > 0 && (
            <div className="vessel-search-results">
              {vesselSearchResults.map((vessel) => (
                <div 
                  key={vessel.id}
                  className={`vessel-result ${selectedVessel?.id === vessel.id ? 'selected' : ''}`}
                  onClick={() => setSelectedVessel(vessel)}
                >
                  <div className="vessel-info">
                    <h4>{vessel.vesselName}</h4>
                    <p><strong>Type:</strong> {vessel.vesselType}</p>
                    <p><strong>IMO:</strong> {vessel.imoNumber}</p>
                    <p><strong>Company:</strong> {vessel.companyOwner}</p>
                    <p><strong>Status:</strong> 
                      <span className={`status-badge ${vessel.submissionStatus}`}>
                        {vessel.submissionStatus || 'Pending'}
                      </span>
                    </p>
                  </div>
                  <div className="vessel-actions">
                    <button
                      type="button"
                      className="select-vessel-btn"
                      onClick={() => setSelectedVessel(vessel)}
                    >
                      Select
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Position */}
        <div className="form-group">
          <label htmlFor="position">
            Your Position <span className="required">*</span>
          </label>
          <select
            id="position"
            name="position"
            value={formData.position}
            onChange={handleInputChange}
            className={`form-input ${errors.position ? 'error' : ''}`}
            disabled={loading}
          >
            <option value="">Select your position</option>
            {vesselPositions.map((position) => (
              <option key={position} value={position}>
                {position}
              </option>
            ))}
          </select>
          {errors.position && (
            <span className="error-text">{errors.position}</span>
          )}
        </div>

        {/* Request Type */}
        <div className="form-group">
          <label htmlFor="requestType">
            Request Type
          </label>
          <select
            id="requestType"
            name="requestType"
            value={formData.requestType}
            onChange={handleInputChange}
            className="form-input"
            disabled={loading}
          >
            <option value="crew_access">Crew Access</option>
            <option value="crew_change">Crew Change</option>
            <option value="temporary_access">Temporary Access</option>
          </select>
        </div>

        {/* Additional Information */}
        <div className="form-group">
          <label htmlFor="additionalInfo">
            Additional Information <span className="required">*</span>
          </label>
          <textarea
            id="additionalInfo"
            name="additionalInfo"
            value={formData.additionalInfo}
            onChange={handleInputChange}
            placeholder="Please explain why you need access to this vessel, your role, and any other relevant information..."
            className={`form-input ${errors.additionalInfo ? 'error' : ''}`}
            rows={4}
            disabled={loading}
          />
          {errors.additionalInfo && (
            <span className="error-text">{errors.additionalInfo}</span>
          )}
        </div>

        {/* Selected Vessel Summary */}
        {selectedVessel && (
          <div className="selected-vessel-summary">
            <h4>Selected Vessel</h4>
            <div className="vessel-summary-card">
              <div className="vessel-details">
                <p><strong>Name:</strong> {selectedVessel.vesselName}</p>
                <p><strong>Type:</strong> {selectedVessel.vesselType}</p>
                <p><strong>Company:</strong> {selectedVessel.companyOwner}</p>
                <p><strong>Status:</strong> 
                  <span className={`status-badge ${selectedVessel.submissionStatus}`}>
                    {selectedVessel.submissionStatus || 'Pending'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Form Actions */}
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !selectedVessel}
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                Submitting...
              </>
            ) : (
              <>
                <i className="fas fa-paper-plane"></i>
                Submit Request
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default VesselAccessRequestForm;
