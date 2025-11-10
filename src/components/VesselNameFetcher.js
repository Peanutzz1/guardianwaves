import React, { useState } from 'react';
import { useVesselById, useVesselNameById, useVesselsByIds } from '../hooks/useVessel';
import vesselService from '../services/vesselService';

/**
 * Example component demonstrating how to fetch vessel names by document ID
 * This component shows different ways to use the vessel fetching functionality
 */
const VesselNameFetcher = () => {
  const [vesselId, setVesselId] = useState('');
  const [multipleVesselIds, setMultipleVesselIds] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Example 1: Fetch complete vessel data by ID
  const { vessel, vesselName, loading: vesselLoading, error: vesselError } = useVesselById(vesselId);

  // Example 2: Fetch only vessel name by ID
  const { vesselName: nameOnly, loading: nameLoading, error: nameError } = useVesselNameById(vesselId);

  // Example 3: Fetch multiple vessels by IDs
  const vesselIdsArray = multipleVesselIds.split(',').map(id => id.trim()).filter(id => id);
  const { vessels, vesselNames, loading: multipleLoading, error: multipleError } = useVesselsByIds(vesselIdsArray);

  // Example 4: Manual fetching (for custom scenarios)
  const handleManualFetch = async () => {
    try {
      const vessel = await vesselService.getVesselById(vesselId);
      if (vessel) {
        const displayName = vesselService.getVesselDisplayName(vessel);
        alert(`Vessel found: ${displayName}`);
      } else {
        alert('Vessel not found');
      }
    } catch (error) {
      alert(`Error: ${error.message}`);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <h2>Vessel Name Fetcher Examples</h2>
      
      {/* Example 1: Single Vessel ID Input */}
      <div style={{ marginBottom: '30px', padding: '20px', border: '1px solid #ddd', borderRadius: '8px' }}>
        <h3>1. Fetch Vessel by Document ID</h3>
        <p>Enter a vessel document ID (like: 9dMopZyjrtiQDj2UNFQU)</p>
        
        <input
          type="text"
          value={vesselId}
          onChange={(e) => setVesselId(e.target.value)}
          placeholder="Enter vessel document ID"
          style={{ width: '300px', padding: '8px', marginRight: '10px' }}
        />
        
        <button onClick={handleManualFetch} style={{ padding: '8px 16px' }}>
          Manual Fetch
        </button>

        {/* Complete vessel data */}
        {vesselLoading && <p>Loading vessel data...</p>}
        {vesselError && <p style={{ color: 'red' }}>Error: {vesselError.message}</p>}
        {vessel && (
          <div style={{ marginTop: '10px', padding: '10px', backgroundColor: '#f5f5f5', borderRadius: '4px' }}>
            <h4>Complete Vessel Data:</h4>
            <p><strong>ID:</strong> {vessel.id}</p>
            <p><strong>Name:</strong> {vesselName}</p>
            <p><strong>Type:</strong> {vessel.vesselType || 'N/A'}</p>
            <p><strong>IMO:</strong> {vessel.imoNumber || 'N/A'}</p>
            <p><strong>Call Sign:</strong> {vessel.callSign || 'N/A'}</p>
            <p><strong>Status:</strong> {vessel.status || 'N/A'}</p>
          </div>
        )}

        {/* Vessel name only */}
        {nameLoading && <p>Loading vessel name...</p>}
        {nameError && <p style={{ color: 'red' }}>Error: {nameError.message}</p>}
        {nameOnly && (
          <div style={{ marginTop: '10px', padding: '10px', backgroundColor: '#e8f5e8', borderRadius: '4px' }}>
            <h4>Vessel Name Only:</h4>
            <p><strong>Name:</strong> {nameOnly}</p>
          </div>
        )}
      </div>

      {/* Example 2: Multiple Vessel IDs */}
      <div style={{ marginBottom: '30px', padding: '20px', border: '1px solid #ddd', borderRadius: '8px' }}>
        <h3>2. Fetch Multiple Vessels by IDs</h3>
        <p>Enter multiple vessel document IDs separated by commas</p>
        
        <input
          type="text"
          value={multipleVesselIds}
          onChange={(e) => setMultipleVesselIds(e.target.value)}
          placeholder="Enter vessel IDs separated by commas"
          style={{ width: '400px', padding: '8px' }}
        />

        {multipleLoading && <p>Loading multiple vessels...</p>}
        {multipleError && <p style={{ color: 'red' }}>Error: {multipleError.message}</p>}
        {vessels.length > 0 && (
          <div style={{ marginTop: '10px' }}>
            <h4>Found {vessels.length} vessels:</h4>
            {vessels.map(vessel => (
              <div key={vessel.id} style={{ padding: '8px', margin: '5px 0', backgroundColor: '#f0f8ff', borderRadius: '4px' }}>
                <p><strong>ID:</strong> {vessel.id}</p>
                <p><strong>Name:</strong> {vesselNames[vessel.id]}</p>
                <p><strong>Type:</strong> {vessel.vesselType || 'N/A'}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Example 3: Usage Instructions */}
      <div style={{ marginBottom: '30px', padding: '20px', border: '1px solid #ddd', borderRadius: '8px', backgroundColor: '#f9f9f9' }}>
        <h3>3. How to Use in Your Components</h3>
        
        <h4>Method 1: Using the Hook (Recommended)</h4>
        <pre style={{ backgroundColor: '#f0f0f0', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
{`import { useVesselById, useVesselNameById } from '../hooks/useVessel';

function MyComponent() {
  const vesselId = '9dMopZyjrtiQDj2UNFQU'; // Your document ID
  
  // Fetch complete vessel data
  const { vessel, vesselName, loading, error } = useVesselById(vesselId);
  
  // Or fetch only the name
  const { vesselName, loading, error } = useVesselNameById(vesselId);
  
  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  return <div>Vessel Name: {vesselName}</div>;
}`}
        </pre>

        <h4>Method 2: Using the Service Directly</h4>
        <pre style={{ backgroundColor: '#f0f0f0', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
{`import vesselService from '../services/vesselService';

async function fetchVesselName(vesselId) {
  try {
    const vesselName = await vesselService.getVesselNameById(vesselId);
    console.log('Vessel name:', vesselName);
    return vesselName;
  } catch (error) {
    console.error('Error:', error);
    return null;
  }
}`}
        </pre>

        <h4>Method 3: Fetch Complete Vessel Data</h4>
        <pre style={{ backgroundColor: '#f0f0f0', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
{`import vesselService from '../services/vesselService';

async function fetchVesselData(vesselId) {
  try {
    const vessel = await vesselService.getVesselById(vesselId);
    if (vessel) {
      const vesselName = vesselService.getVesselDisplayName(vessel);
      console.log('Vessel:', vessel);
      console.log('Display Name:', vesselName);
      return vessel;
    }
    return null;
  } catch (error) {
    console.error('Error:', error);
    return null;
  }
}`}
        </pre>
      </div>

      {/* Example 4: Real-world Usage Scenarios */}
      <div style={{ padding: '20px', border: '1px solid #ddd', borderRadius: '8px', backgroundColor: '#fff8e1' }}>
        <h3>4. Real-world Usage Scenarios</h3>
        
        <h4>Certificate Forms</h4>
        <p>When creating or editing certificates, you can fetch the vessel name to display in the form:</p>
        <pre style={{ backgroundColor: '#f0f0f0', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
{`function CertificateForm({ vesselId }) {
  const { vesselName, loading } = useVesselNameById(vesselId);
  
  return (
    <form>
      <div>
        <label>Vessel:</label>
        {loading ? 'Loading...' : vesselName || 'Unknown Vessel'}
      </div>
      {/* Other form fields */}
    </form>
  );
}`}
        </pre>

        <h4>Certificate Lists</h4>
        <p>When displaying lists of certificates, you can fetch vessel names for each certificate:</p>
        <pre style={{ backgroundColor: '#f0f0f0', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
{`function CertificateList({ certificates }) {
  const vesselIds = certificates.map(cert => cert.vesselId);
  const { vesselNames, loading } = useVesselsByIds(vesselIds);
  
  return (
    <div>
      {certificates.map(cert => (
        <div key={cert.id}>
          <h3>{cert.certificateType}</h3>
          <p>Vessel: {loading ? 'Loading...' : vesselNames[cert.vesselId] || 'Unknown'}</p>
        </div>
      ))}
    </div>
  );
}`}
        </pre>
      </div>
    </div>
  );
};

export default VesselNameFetcher;
