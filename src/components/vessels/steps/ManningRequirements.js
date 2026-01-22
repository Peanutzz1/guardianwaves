import React, { useState } from 'react';

const ManningRequirements = ({ form, setForm, validation, loading }) => {
  const [newDeckEntry, setNewDeckEntry] = useState({ position: '', license: '', number: '' });
  const [newEngineEntry, setNewEngineEntry] = useState({ position: '', license: '', number: '' });

  const handleDeckAdd = () => {
    if (!newDeckEntry.position || !newDeckEntry.license || !newDeckEntry.number) return;

    setForm(prev => ({
      ...prev,
      deckDepartment: [...prev.deckDepartment, { ...newDeckEntry, id: Date.now() }]
    }));
    setNewDeckEntry({ position: '', license: '', number: '' });
  };

  const handleEngineAdd = () => {
    if (!newEngineEntry.position || !newEngineEntry.license || !newEngineEntry.number) return;

    setForm(prev => ({
      ...prev,
      engineDepartment: [...prev.engineDepartment, { ...newEngineEntry, id: Date.now() }]
    }));
    setNewEngineEntry({ position: '', license: '', number: '' });
  };

  const handleDeckDelete = (id) => {
    setForm(prev => ({
      ...prev,
      deckDepartment: prev.deckDepartment.filter(entry => entry.id !== id)
    }));
  };

  const handleEngineDelete = (id) => {
    setForm(prev => ({
      ...prev,
      engineDepartment: prev.engineDepartment.filter(entry => entry.id !== id)
    }));
  };

  const handleDeckEdit = (id, field, value) => {
    setForm(prev => ({
      ...prev,
      deckDepartment: prev.deckDepartment.map(entry =>
        entry.id === id ? { ...entry, [field]: value } : entry
      )
    }));
  };

  const handleEngineEdit = (id, field, value) => {
    setForm(prev => ({
      ...prev,
      engineDepartment: prev.engineDepartment.map(entry =>
        entry.id === id ? { ...entry, [field]: value } : entry
      )
    }));
  };

  return (
    <div className="form-section">
      <h3 className="form-section-title">MANNING REQUIREMENTS</h3>

      {/* Deck Department */}
      <div className="manning-section">
        <h4 className="manning-subtitle">Deck Department</h4>
        
        <div className="manning-table">
          <div className="manning-header">
            <div>Position</div>
            <div>License</div>
            <div>Number</div>
            <div>Actions</div>
          </div>

          {form.deckDepartment.map(entry => (
            <div key={entry.id} className="manning-row">
              <select
                value={entry.position}
                onChange={(e) => handleDeckEdit(entry.id, 'position', e.target.value)}
                disabled={loading}
                className="position-select"
              >
                <option value="">Select Position</option>
                <option value="MASTER">MASTER</option>
                <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                <option value="2ND OFFICER">2ND OFFICER</option>
                <option value="3RD OFFICER">3RD OFFICER</option>
                <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                <option value="OILER">OILER</option>
                <option value="BOSUN">BOSUN</option>
                <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                <option value="DECK CADET">DECK CADET</option>
                <option value="ENGINE CADET">ENGINE CADET</option>
                <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                <option value="CHIEF COOK">CHIEF COOK</option>
              </select>
              <select
                value={entry.license}
                onChange={(e) => handleDeckEdit(entry.id, 'license', e.target.value)}
                disabled={loading}
                className="license-select"
              >
                <option value="">Select License</option>
                <option value="2ND MATE">2ND MATE</option>
                <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                <option value="3RD MATE">3RD MATE</option>
                <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                <option value="BOAT CAPTAIN 3">BOAT CAPTAIN 3</option>
                <option value="BOAT CAPTAIN 2">BOAT CAPTAIN 2</option>
                <option value="BOAT CAPTAIN 1">BOAT CAPTAIN 1</option>
                <option value="CHIEF MATE">CHIEF MATE</option>
                <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                <option value="MAJOR PATRON">MAJOR PATRON</option>
                <option value="MINOR PATRON">MINOR PATRON</option>
                <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
                <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
                <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
                <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
                <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
                <option value="MOTORMAN">MOTORMAN</option>
                <option value="MASTER MARINER">MASTER MARINER</option>
              </select>
              <input
                type="number"
                value={entry.number}
                onChange={(e) => handleDeckEdit(entry.id, 'number', e.target.value)}
                min="1"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => handleDeckDelete(entry.id)}
                className="delete-btn"
                disabled={loading}
              >
                Delete
              </button>
            </div>
          ))}

          <div className="manning-row">
            <select
              value={newDeckEntry.position}
              onChange={(e) => setNewDeckEntry(prev => ({ ...prev, position: e.target.value }))}
              disabled={loading}
              className="position-select"
            >
              <option value="">Select Position</option>
              <option value="MASTER">MASTER</option>
              <option value="CHIEF OFFICER">CHIEF OFFICER</option>
              <option value="2ND OFFICER">2ND OFFICER</option>
              <option value="3RD OFFICER">3RD OFFICER</option>
              <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
              <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
              <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
              <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
              <option value="ABLE SEAMAN">ABLE SEAMAN</option>
              <option value="OILER">OILER</option>
              <option value="BOSUN">BOSUN</option>
              <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
              <option value="RADIO OPERATOR">RADIO OPERATOR</option>
              <option value="CRANE OPERATOR">CRANE OPERATOR</option>
              <option value="DECK CADET">DECK CADET</option>
              <option value="ENGINE CADET">ENGINE CADET</option>
              <option value="APPRENTICE MATE">APPRENTICE MATE</option>
              <option value="CHIEF COOK">CHIEF COOK</option>
            </select>
            <select
              value={newDeckEntry.license}
              onChange={(e) => setNewDeckEntry(prev => ({ ...prev, license: e.target.value }))}
              disabled={loading}
              className="license-select"
            >
              <option value="">Select License</option>
              <option value="2ND MATE">2ND MATE</option>
              <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
              <option value="3RD MATE">3RD MATE</option>
              <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
              <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
              <option value="BOAT CAPTAIN 3">BOAT CAPTAIN 3</option>
              <option value="BOAT CAPTAIN 2">BOAT CAPTAIN 2</option>
              <option value="BOAT CAPTAIN 1">BOAT CAPTAIN 1</option>
              <option value="CHIEF MATE">CHIEF MATE</option>
              <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
              <option value="MAJOR PATRON">MAJOR PATRON</option>
              <option value="MINOR PATRON">MINOR PATRON</option>
              <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
              <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
              <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
              <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
              <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
              <option value="MOTORMAN">MOTORMAN</option>
              <option value="MASTER MARINER">MASTER MARINER</option>
            </select>
            <input
              type="number"
              value={newDeckEntry.number}
              onChange={(e) => setNewDeckEntry(prev => ({ ...prev, number: e.target.value }))}
              placeholder="Number"
              min="1"
              disabled={loading}
            />
            <button
              type="button"
              onClick={handleDeckAdd}
              className="add-btn"
              disabled={loading}
            >
              Add
            </button>
          </div>
        </div>

        {validation.deckDepartment && (
          <span className="error-text">{validation.deckDepartment}</span>
        )}
      </div>

      {/* Engine Department */}
      <div className="manning-section">
        <h4 className="manning-subtitle">Engine Department</h4>
        
        <div className="manning-table">
          <div className="manning-header">
            <div>Position</div>
            <div>License</div>
            <div>Number</div>
            <div>Actions</div>
          </div>

          {form.engineDepartment.map(entry => (
            <div key={entry.id} className="manning-row">
              <select
                value={entry.position}
                onChange={(e) => handleEngineEdit(entry.id, 'position', e.target.value)}
                disabled={loading}
                className="position-select"
              >
                <option value="">Select Position</option>
                <option value="MASTER">MASTER</option>
                <option value="CHIEF OFFICER">CHIEF OFFICER</option>
                <option value="2ND OFFICER">2ND OFFICER</option>
                <option value="3RD OFFICER">3RD OFFICER</option>
                <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                <option value="ABLE SEAMAN">ABLE SEAMAN</option>
                <option value="OILER">OILER</option>
                <option value="BOSUN">BOSUN</option>
                <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
                <option value="RADIO OPERATOR">RADIO OPERATOR</option>
                <option value="CRANE OPERATOR">CRANE OPERATOR</option>
                <option value="DECK CADET">DECK CADET</option>
                <option value="ENGINE CADET">ENGINE CADET</option>
                <option value="APPRENTICE MATE">APPRENTICE MATE</option>
                <option value="CHIEF COOK">CHIEF COOK</option>
              </select>
              <select
                value={entry.license}
                onChange={(e) => handleEngineEdit(entry.id, 'license', e.target.value)}
                disabled={loading}
                className="license-select"
              >
                <option value="">Select License</option>
                <option value="2ND MATE">2ND MATE</option>
                <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
                <option value="3RD MATE">3RD MATE</option>
                <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
                <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
                <option value="BOAT CAPTAIN 3">BOAT CAPTAIN 3</option>
                <option value="BOAT CAPTAIN 2">BOAT CAPTAIN 2</option>
                <option value="BOAT CAPTAIN 1">BOAT CAPTAIN 1</option>
                <option value="CHIEF MATE">CHIEF MATE</option>
                <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
                <option value="MAJOR PATRON">MAJOR PATRON</option>
                <option value="MINOR PATRON">MINOR PATRON</option>
                <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
                <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
                <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
                <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
                <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
                <option value="MOTORMAN">MOTORMAN</option>
                <option value="MASTER MARINER">MASTER MARINER</option>
              </select>
              <input
                type="number"
                value={entry.number}
                onChange={(e) => handleEngineEdit(entry.id, 'number', e.target.value)}
                min="1"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => handleEngineDelete(entry.id)}
                className="delete-btn"
                disabled={loading}
              >
                Delete
              </button>
            </div>
          ))}

          <div className="manning-row">
            <select
              value={newEngineEntry.position}
              onChange={(e) => setNewEngineEntry(prev => ({ ...prev, position: e.target.value }))}
              disabled={loading}
              className="position-select"
            >
              <option value="">Select Position</option>
              <option value="MASTER">MASTER</option>
              <option value="CHIEF OFFICER">CHIEF OFFICER</option>
              <option value="2ND OFFICER">2ND OFFICER</option>
              <option value="3RD OFFICER">3RD OFFICER</option>
              <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
              <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
              <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
              <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
              <option value="ABLE SEAMAN">ABLE SEAMAN</option>
              <option value="OILER">OILER</option>
              <option value="BOSUN">BOSUN</option>
              <option value="ORDINARY SEAMAN">ORDINARY SEAMAN</option>
              <option value="RADIO OPERATOR">RADIO OPERATOR</option>
              <option value="CRANE OPERATOR">CRANE OPERATOR</option>
              <option value="DECK CADET">DECK CADET</option>
              <option value="ENGINE CADET">ENGINE CADET</option>
              <option value="APPRENTICE MATE">APPRENTICE MATE</option>
              <option value="CHIEF COOK">CHIEF COOK</option>
            </select>
            <select
              value={newEngineEntry.license}
              onChange={(e) => setNewEngineEntry(prev => ({ ...prev, license: e.target.value }))}
              disabled={loading}
              className="license-select"
            >
              <option value="">Select License</option>
              <option value="2ND MATE">2ND MATE</option>
              <option value="2ND MARINE ENGINEER">2ND MARINE ENGINEER</option>
              <option value="3RD MATE">3RD MATE</option>
              <option value="3RD MARINE ENGINEER">3RD MARINE ENGINEER</option>
              <option value="4TH MARINE ENGINEER">4TH MARINE ENGINEER</option>
              <option value="BOAT CAPTAIN 3">BOAT CAPTAIN 3</option>
              <option value="BOAT CAPTAIN 2">BOAT CAPTAIN 2</option>
              <option value="BOAT CAPTAIN 1">BOAT CAPTAIN 1</option>
              <option value="CHIEF MATE">CHIEF MATE</option>
              <option value="CHIEF ENGINEER">CHIEF ENGINEER</option>
              <option value="MAJOR PATRON">MAJOR PATRON</option>
              <option value="MINOR PATRON">MINOR PATRON</option>
              <option value="MARINE DIESEL MECHANIC 2">MARINE DIESEL MECHANIC 2</option>
              <option value="MARINE DIESEL MECHANIC 1">MARINE DIESEL MECHANIC 1</option>
              <option value="MARINE ENGINE MECHANIC 3">MARINE ENGINE MECHANIC 3</option>
              <option value="MARINE ENGINE MECHANIC 2">MARINE ENGINE MECHANIC 2</option>
              <option value="MARINE ENGINE MECHANIC 1">MARINE ENGINE MECHANIC 1</option>
              <option value="MOTORMAN">MOTORMAN</option>
              <option value="MASTER MARINER">MASTER MARINER</option>
            </select>
            <input
              type="number"
              value={newEngineEntry.number}
              onChange={(e) => setNewEngineEntry(prev => ({ ...prev, number: e.target.value }))}
              placeholder="Number"
              min="1"
              disabled={loading}
            />
            <button
              type="button"
              onClick={handleEngineAdd}
              className="add-btn"
              disabled={loading}
            >
              Add
            </button>
          </div>
        </div>

        {validation.engineDepartment && (
          <span className="error-text">{validation.engineDepartment}</span>
        )}
      </div>
    </div>
  );
};

export default ManningRequirements;
