import React from 'react';
import { VESSEL_TYPES } from '../../../models/VesselTypes';

const VesselInformation = ({ form, handleChange, validation, loading, onNext, onCancel }) => {
  return (
    <div className="form-section">
      <h3 className="form-section-title">VESSEL INFORMATION</h3>

      <div className="form-content">
        {/* First row */}
        <div className="form-field-group">
          <div className="form-field">
            <label>TYPE OF VESSEL</label>
            <div className="input-container">
              <select
                name="vesselType"
                value={form.vesselType}
                onChange={handleChange}
                className={validation.vesselType ? 'error' : ''}
                disabled={loading}
              >
                <option value="">Select Vessel Type</option>
                {VESSEL_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            {validation.vesselType && <div className="error-message">{validation.vesselType}</div>}
          </div>
          <div className="form-field">
            <label>VESSEL NAME</label>
            <div className="input-container">
              <input
                type="text"
                name="vesselName"
                value={form.vesselName}
                onChange={handleChange}
                placeholder="Enter vessel name"
                className={validation.vesselName ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.vesselName && <div className="error-message">{validation.vesselName}</div>}
          </div>
        </div>

        {/* Second row */}
        <div className="form-field-group">
          <div className="form-field">
            <label>OFFICIAL NUMBER</label>
            <div className="input-container">
              <input
                type="text"
                name="imoNumber"
                value={form.imoNumber}
                onChange={handleChange}
                placeholder="Enter official number (numbers and hyphens allowed)"
                className={validation.imoNumber ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.imoNumber && <div className="error-message">{validation.imoNumber}</div>}
          </div>
          <div className="form-field">
            <label>COMPANY/OWNER</label>
            <div className="input-container">
              <input
                type="text"
                name="companyOwner"
                value={form.companyOwner}
                onChange={handleChange}
                placeholder="Enter company or owner name"
                className={validation.companyOwner ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.companyOwner && <div className="error-message">{validation.companyOwner}</div>}
          </div>
        </div>

        {/* Third row */}
        <div className="form-field-group">
          <div className="form-field">
            <label>SHIPPING CODE</label>
            <div className="input-container">
              <input
                type="text"
                name="shippingCode"
                value={form.shippingCode}
                onChange={handleChange}
                placeholder="Enter shipping code"
                className={validation.shippingCode ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.shippingCode && <div className="error-message">{validation.shippingCode}</div>}
          </div>
          <div className="form-field">
            <label>CONTACT NUMBER</label>
            <div className="input-container">
              <input
                type="tel"
                name="contactNumber"
                value={form.contactNumber}
                onChange={handleChange}
                placeholder="+63 XXX XXX XXXX"
                className={validation.contactNumber ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.contactNumber && <div className="error-message">{validation.contactNumber}</div>}
          </div>
        </div>

        {/* Fourth row */}
        <div className="form-field-group">
          <div className="form-field">
            <label>MASTER</label>
            <div className="input-container">
              <input
                type="text"
                name="master"
                value={form.master}
                onChange={handleChange}
                placeholder="Enter master's name"
                className={validation.master ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.master && <div className="error-message">{validation.master}</div>}
          </div>
          <div className="form-field">
            <label>CHIEF ENGINEER</label>
            <div className="input-container">
              <input
                type="text"
                name="chiefEngineer"
                value={form.chiefEngineer}
                onChange={handleChange}
                placeholder="Enter chief engineer's name"
                className={validation.chiefEngineer ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.chiefEngineer && <div className="error-message">{validation.chiefEngineer}</div>}
          </div>
        </div>

        <div className="button-container">
          <button
            type="button"
            className="cancel-button"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="next-button"
            onClick={onNext}
            disabled={loading}
          >
            {loading ? 'Processing...' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default VesselInformation;