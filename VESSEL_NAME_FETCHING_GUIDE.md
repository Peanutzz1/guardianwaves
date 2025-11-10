# Vessel Name Fetching Implementation Guide

## Overview

This guide explains how to fetch vessel names from registered vessels using document IDs in your GuardianWaves application. The implementation provides multiple ways to retrieve vessel information, from simple name fetching to complete vessel data retrieval.

## Key Components

### 1. VesselService (`src/services/vesselService.js`)
A comprehensive service class that handles all vessel-related database operations.

### 2. React Hooks (`src/hooks/useVessel.js`)
Custom React hooks that make vessel fetching easy to use in components.

### 3. Example Component (`src/components/VesselNameFetcher.js`)
A demonstration component showing various usage patterns.

## Quick Start

### Method 1: Using React Hooks (Recommended)

```javascript
import { useVesselNameById, useVesselById } from '../hooks/useVessel';

function MyComponent() {
  const vesselId = '9dMopZyjrtiQDj2UNFQU'; // Your document ID from Firebase
  
  // Fetch only vessel name
  const { vesselName, loading, error } = useVesselNameById(vesselId);
  
  // Or fetch complete vessel data
  const { vessel, vesselName, loading, error } = useVesselById(vesselId);
  
  if (loading) return <div>Loading vessel...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  return <div>Vessel Name: {vesselName}</div>;
}
```

### Method 2: Using Service Directly

```javascript
import vesselService from '../services/vesselService';

async function fetchVesselName(vesselId) {
  try {
    const vesselName = await vesselService.getVesselNameById(vesselId);
    console.log('Vessel name:', vesselName);
    return vesselName;
  } catch (error) {
    console.error('Error:', error);
    return null;
  }
}
```

## Available Methods

### VesselService Methods

#### `getVesselById(vesselId)`
Fetches complete vessel data by document ID.

**Parameters:**
- `vesselId` (string): The Firestore document ID

**Returns:** Promise<Object|null>
- Complete vessel object with all fields
- `null` if vessel not found

**Example:**
```javascript
const vessel = await vesselService.getVesselById('9dMopZyjrtiQDj2UNFQU');
if (vessel) {
  console.log('Vessel:', vessel.vesselName || vessel.name);
  console.log('IMO:', vessel.imoNumber);
  console.log('Type:', vessel.vesselType);
}
```

#### `getVesselNameById(vesselId)`
Fetches only the vessel name by document ID.

**Parameters:**
- `vesselId` (string): The Firestore document ID

**Returns:** Promise<string|null>
- Vessel name string
- `null` if vessel not found or no name field

**Example:**
```javascript
const vesselName = await vesselService.getVesselNameById('9dMopZyjrtiQDj2UNFQU');
console.log('Vessel name:', vesselName); // "VENI SILLARICO"
```

#### `getVesselsByIds(vesselIds)`
Fetches multiple vessels by their document IDs.

**Parameters:**
- `vesselIds` (string[]): Array of Firestore document IDs

**Returns:** Promise<Object[]>
- Array of vessel objects

**Example:**
```javascript
const vesselIds = ['9dMopZyjrtiQDj2UNFQU', 'cvGaPw2Xg7hq1gmINLpQ'];
const vessels = await vesselService.getVesselsByIds(vesselIds);
vessels.forEach(vessel => {
  console.log(`${vessel.id}: ${vessel.vesselName || vessel.name}`);
});
```

#### `searchVesselsByName(searchTerm, userId)`
Searches vessels by name (partial match).

**Parameters:**
- `searchTerm` (string): Search term for vessel name
- `userId` (string, optional): Filter by user's vessels

**Returns:** Promise<Object[]>
- Array of matching vessel objects

**Example:**
```javascript
const vessels = await vesselService.searchVesselsByName('VENI', userId);
console.log('Found vessels:', vessels.length);
```

#### `getUserVessels(userId)`
Fetches all vessels for a specific user.

**Parameters:**
- `userId` (string): User ID

**Returns:** Promise<Object[]>
- Array of user's vessel objects

**Example:**
```javascript
const userVessels = await vesselService.getUserVessels(user.uid);
console.log('User has', userVessels.length, 'vessels');
```

### React Hooks

#### `useVesselById(vesselId, options)`
Hook for fetching complete vessel data.

**Parameters:**
- `vesselId` (string): The Firestore document ID
- `options` (object, optional):
  - `enabled` (boolean): Whether to enable fetching (default: true)
  - `refetchOnMount` (boolean): Whether to fetch on mount (default: true)

**Returns:**
- `vessel` (Object|null): Complete vessel data
- `vesselName` (string|null): Vessel name
- `loading` (boolean): Loading state
- `error` (Error|null): Error state
- `refetch` (function): Function to refetch data

#### `useVesselNameById(vesselId, options)`
Hook for fetching only vessel name.

**Parameters:**
- `vesselId` (string): The Firestore document ID
- `options` (object, optional): Same as useVesselById

**Returns:**
- `vesselName` (string|null): Vessel name
- `loading` (boolean): Loading state
- `error` (Error|null): Error state
- `refetch` (function): Function to refetch data

#### `useVesselsByIds(vesselIds, options)`
Hook for fetching multiple vessels.

**Parameters:**
- `vesselIds` (string[]): Array of document IDs
- `options` (object, optional): Same as useVesselById

**Returns:**
- `vessels` (Object[]): Array of vessel objects
- `vesselNames` (Object): Mapping of vessel ID to vessel name
- `loading` (boolean): Loading state
- `error` (Error|null): Error state
- `refetch` (function): Function to refetch data

## Real-World Usage Examples

### 1. Certificate Form with Vessel Name Display

```javascript
import { useVesselNameById } from '../hooks/useVessel';

function CertificateForm({ vesselId }) {
  const { vesselName, loading, error } = useVesselNameById(vesselId);
  
  return (
    <form>
      <div className="form-group">
        <label>Vessel:</label>
        {loading ? (
          <span>Loading vessel...</span>
        ) : error ? (
          <span style={{ color: 'red' }}>Error loading vessel</span>
        ) : (
          <span>{vesselName || 'Unknown Vessel'}</span>
        )}
      </div>
      {/* Other form fields */}
    </form>
  );
}
```

### 2. Certificate List with Vessel Names

```javascript
import { useVesselsByIds } from '../hooks/useVessel';

function CertificateList({ certificates }) {
  const vesselIds = certificates.map(cert => cert.vesselId);
  const { vesselNames, loading } = useVesselsByIds(vesselIds);
  
  return (
    <div>
      {certificates.map(cert => (
        <div key={cert.id} className="certificate-item">
          <h3>{cert.certificateType}</h3>
          <p>
            Vessel: {loading ? 'Loading...' : vesselNames[cert.vesselId] || 'Unknown'}
          </p>
          <p>Expiry: {cert.expiryDate}</p>
        </div>
      ))}
    </div>
  );
}
```

### 3. Vessel Search Component

```javascript
import { useVesselSearch } from '../hooks/useVessel';

function VesselSearch({ userId }) {
  const [searchTerm, setSearchTerm] = useState('');
  const { vessels, loading, error } = useVesselSearch(searchTerm, userId);
  
  return (
    <div>
      <input
        type="text"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder="Search vessels by name..."
      />
      
      {loading && <p>Searching...</p>}
      {error && <p style={{ color: 'red' }}>Error: {error.message}</p>}
      
      <div className="search-results">
        {vessels.map(vessel => (
          <div key={vessel.id} className="vessel-item">
            <h4>{vessel.vesselName || vessel.name}</h4>
            <p>IMO: {vessel.imoNumber}</p>
            <p>Type: {vessel.vesselType}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

### 4. Dashboard with Vessel Statistics

```javascript
import { useUserVessels } from '../hooks/useVessel';

function UserDashboard({ user }) {
  const { vessels, loading, error } = useUserVessels(user.uid);
  
  if (loading) return <div>Loading dashboard...</div>;
  if (error) return <div>Error loading vessels</div>;
  
  return (
    <div className="dashboard">
      <h2>Your Vessels ({vessels.length})</h2>
      <div className="vessels-grid">
        {vessels.map(vessel => (
          <div key={vessel.id} className="vessel-card">
            <h3>{vessel.vesselName || vessel.name}</h3>
            <p>IMO: {vessel.imoNumber}</p>
            <p>Type: {vessel.vesselType}</p>
            <p>Status: {vessel.status}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

## Error Handling

The implementation includes comprehensive error handling:

### Service Level Errors
```javascript
try {
  const vessel = await vesselService.getVesselById(vesselId);
  if (!vessel) {
    console.log('Vessel not found');
    return;
  }
  // Use vessel data
} catch (error) {
  console.error('Database error:', error);
  // Handle error appropriately
}
```

### Hook Level Errors
```javascript
const { vesselName, loading, error } = useVesselNameById(vesselId);

if (error) {
  return (
    <div className="error-message">
      <p>Failed to load vessel information</p>
      <p>Error: {error.message}</p>
      <button onClick={() => refetch()}>Retry</button>
    </div>
  );
}
```

## Performance Considerations

### 1. Batch Fetching
Use `getVesselsByIds()` or `useVesselsByIds()` when fetching multiple vessels to reduce database calls.

### 2. Conditional Fetching
Use the `enabled` option to prevent unnecessary fetches:

```javascript
const { vesselName } = useVesselNameById(vesselId, {
  enabled: !!vesselId && !isEditing
});
```

### 3. Caching
The hooks automatically handle caching and prevent duplicate requests for the same vessel ID.

## Field Name Handling

The service handles different possible field names for vessel names:
- `vesselName` (preferred)
- `name`
- `vessel_name`

The `getVesselDisplayName()` method provides fallback options:
- Primary: vessel name
- Fallback 1: IMO number
- Fallback 2: Call sign
- Fallback 3: "Unnamed Vessel"

## Testing

To test the vessel name fetching functionality:

1. **Use the Example Component:**
   ```javascript
   import VesselNameFetcher from '../components/VesselNameFetcher';
   
   // Add to your routes or render directly
   <VesselNameFetcher />
   ```

2. **Test with Real Document IDs:**
   - Use document IDs from your Firebase console
   - Example: `9dMopZyjrtiQDj2UNFQU` (from your screenshot)

3. **Test Error Scenarios:**
   - Invalid document IDs
   - Network errors
   - Missing vessel data

## Integration with Existing Components

The vessel name fetching has been integrated into:
- `CertificateUpload.js` - Shows vessel information when uploading certificates
- CSS styles added to `certificate-upload.css`

You can integrate it into other components by:
1. Importing the hook: `import { useVesselNameById } from '../hooks/useVessel';`
2. Using the hook: `const { vesselName, loading, error } = useVesselNameById(vesselId);`
3. Displaying the data with proper loading and error states

## Troubleshooting

### Common Issues

1. **Vessel not found:**
   - Verify the document ID is correct
   - Check if the vessel exists in Firestore
   - Ensure proper permissions

2. **Field name mismatch:**
   - The service handles multiple field names automatically
   - Check your Firestore data structure

3. **Loading states not working:**
   - Ensure you're handling the `loading` state from hooks
   - Check if the `enabled` option is set correctly

4. **Error handling:**
   - Always check for errors in the returned object
   - Provide user-friendly error messages
   - Implement retry functionality where appropriate

## Conclusion

This implementation provides a robust, flexible way to fetch vessel names and data from your Firestore database. The service layer handles all database operations, while the React hooks make it easy to use in components with proper loading and error states.

The system is designed to be:
- **Efficient**: Batch fetching and caching
- **Reliable**: Comprehensive error handling
- **Flexible**: Multiple usage patterns
- **User-friendly**: Loading states and fallbacks
