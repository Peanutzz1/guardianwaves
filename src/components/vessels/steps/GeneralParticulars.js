import React from 'react';

const GeneralParticulars = ({ form, handleChange, handleNumericInput, validation, loading }) => {
  return (
    <div className="form-section">
      <h3 className="form-section-title">GENERAL PARTICULARS</h3>

      <div className="form-content">
        {/* Type of Ship - Single field row */}
        <div className="form-field-group single-field">
          <div className="form-field">
            <label>TYPE OF SHIP</label>
            <div className="input-container">
              <input
                type="text"
                name="typeOfShip"
                value={form.typeOfShip}
                onChange={handleChange}
                placeholder="Enter ship type"
                className={validation.typeOfShip ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.typeOfShip && <span className="error-text">{validation.typeOfShip}</span>}
          </div>
        </div>

        {/* Tonnage Group - Two fields row */}
        <div className="form-field-group two-fields">
          <div className="form-field">
            <label>GROSS TONNAGE</label>
            <div className="input-container">
              <input
                type="text"
                name="grossTonnage"
                value={form.grossTonnage}
                onChange={(e) => {
                  const { name, value } = e.target;
                  const finalValue = handleNumericInput(value);
                  handleChange({ target: { name, value: finalValue } });
                }}
                placeholder="Enter gross tonnage"
                className={validation.grossTonnage ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.grossTonnage && <span className="error-text">{validation.grossTonnage}</span>}
          </div>
          <div className="form-field">
            <label>NET TONNAGE</label>
            <div className="input-container">
              <input
                type="text"
                name="netTonnage"
                value={form.netTonnage}
                onChange={(e) => {
                  const { name, value } = e.target;
                  const finalValue = handleNumericInput(value);
                  handleChange({ target: { name, value: finalValue } });
                }}
                placeholder="Enter net tonnage"
                className={validation.netTonnage ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.netTonnage && <span className="error-text">{validation.netTonnage}</span>}
          </div>
        </div>

        {/* Built Info Group - Three fields row */}
        <div className="form-field-group three-fields">
          <div className="form-field">
            <label>PLACE BUILT</label>
            <div className="input-container">
              <input
                type="text"
                name="placeBuilt"
                value={form.placeBuilt}
                onChange={handleChange}
                placeholder="Enter place built"
                className={validation.placeBuilt ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.placeBuilt && <span className="error-text">{validation.placeBuilt}</span>}
          </div>
          <div className="form-field">
            <label>YEAR BUILT</label>
            <div className="input-container">
              <input
                type="date"
                name="yearBuilt"
                value={form.yearBuilt ? `${form.yearBuilt}-01-01` : ''}
                onChange={(e) => {
                  const { name, value } = e.target;
                  if (value) {
                    const year = new Date(value).getFullYear();
                    handleChange({ target: { name, value: year.toString() } });
                  } else {
                    handleChange({ target: { name, value: '' } });
                  }
                }}
                placeholder="dd/mm/yyyy"
                className={validation.yearBuilt ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.yearBuilt && <span className="error-text">{validation.yearBuilt}</span>}
          </div>
          <div className="form-field">
            <label>BUILDER</label>
            <div className="input-container">
              <input
                type="text"
                name="builder"
                value={form.builder}
                onChange={handleChange}
                placeholder="Enter builder"
                className={validation.builder ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.builder && <span className="error-text">{validation.builder}</span>}
          </div>
        </div>

        {/* Dimensions Group - Three fields row */}
        <div className="form-field-group three-fields-2">
          <div className="form-field">
            <label>LENGTH</label>
            <div className="input-container">
              <input
                type="text"
                name="length"
                value={form.length}
                onChange={handleChange}
                placeholder="Enter length"
                className={validation.length ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.length && <span className="error-text">{validation.length}</span>}
          </div>
          <div className="form-field">
            <label>HOMEPORT</label>
            <div className="input-container">
              <input
                type="text"
                name="homeport"
                value={form.homeport}
                onChange={handleChange}
                placeholder="Enter homeport"
                className={validation.homeport ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.homeport && <span className="error-text">{validation.homeport}</span>}
          </div>
          <div className="form-field">
            <label>HULL MATERIAL</label>
            <div className="input-container">
              <input
                type="text"
                name="hullMaterial"
                value={form.hullMaterial}
                onChange={handleChange}
                placeholder="Enter hull material"
                className={validation.hullMaterial ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.hullMaterial && <span className="error-text">{validation.hullMaterial}</span>}
          </div>
        </div>

        {/* Engine Group - Two fields row */}
        <div className="form-field-group two-fields-2">
          <div className="form-field">
            <label>NUMBER OF ENGINE</label>
            <div className="input-container">
              <input
                type="text"
                name="numberOfEngine"
                value={form.numberOfEngine}
                onChange={handleChange}
                placeholder="Enter number of engines"
                className={validation.numberOfEngine ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.numberOfEngine && <span className="error-text">{validation.numberOfEngine}</span>}
          </div>
          <div className="form-field">
            <label>KILOWATT</label>
            <div className="input-container">
              <input
                type="text"
                name="kilowatt"
                value={form.kilowatt}
                onChange={handleChange}
                placeholder="Enter kilowatt"
                className={validation.kilowatt ? 'error' : ''}
                disabled={loading}
              />
            </div>
            {validation.kilowatt && <span className="error-text">{validation.kilowatt}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GeneralParticulars;