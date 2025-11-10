# Archive Records Fix - Certificate Display Issue

## Problem Description
When users deleted competency licenses or other certificates from their vessels, they received an "archived successfully" message, but the archived certificates were not appearing in the Client Archive Records screen.

## Root Cause
The `ClientArchiveRecords` component was only displaying archived items with `entityType === 'officersCrew'`, but certificates were being archived with `entityType === 'certificates'`. This caused a filter mismatch where certificates were successfully archived to the database but were not shown in the UI.

## Changes Made

### 1. **archiveService.js** (`guardianwaves/src/services/archiveService.js`)
   - **Method**: `getArchivedOfficersCrew()`
   - **Changes**:
     - Updated filter to include BOTH `officersCrew` and `certificates` entity types
     - Added certificate fields to search filter: `certificateType` and `certificateNumber`
     - Updated console logs to reflect that both types are being fetched

### 2. **ClientArchiveRecords.js** (`guardianwaves/src/components/ClientArchiveRecords.js`)
   - **Changes**:
     - Updated header and descriptions to mention both officers/crew and certificates
     - Updated empty state message
     - Added "Type" column to distinguish between officers/crew and certificates
     - Implemented conditional rendering in table rows based on `entityType`
     - Updated details modal to display certificate-specific fields when viewing a certificate
     - Added informational tooltip for certificates (they cannot be auto-restored like officers/crew)
     - Updated search placeholder to include certificate types

### 3. **client-archive-records.css** (`guardianwaves/src/styles/client-archive-records.css`)
   - **New CSS Classes**:
     - `.car-badge-certificate` - Blue badge for certificate entries
     - `.car-badge-officer` - Orange badge for officer/crew entries
     - `.car-restore-note` - Info icon styling for certificate restore tooltip

## How It Works Now

1. **When a certificate is deleted**:
   - It's archived with `entityType: 'certificates'` via `archiveService.archiveEmbeddedEntity()`
   - The archive record is created with certificate-specific fields (certificateType, certificateNumber, issuingAuthority, etc.)

2. **When viewing archive records**:
   - The `ClientArchiveRecords` component now fetches BOTH officers/crew and certificates
   - Each record displays with a visual badge indicating its type (👤 Officer or 📜 Cert)
   - Certificate rows show certificate-specific information (type, number, issuing authority)
   - Officer/crew rows show officer-specific information (name, position, rank)

3. **Viewing details**:
   - The details modal adapts based on the entity type
   - Shows certificate fields for certificates, officer fields for officers/crew

4. **Restoration**:
   - Officers/crew can still be restored using the "Restore" button
   - Certificates show an info icon (ℹ️) indicating they cannot be automatically restored
   - This is because certificates are embedded in vessel documents, not standalone documents

## Testing

To verify the fix works:

1. Navigate to a vessel with competency licenses or other certificates
2. Delete a certificate (will show "archived successfully")
3. Navigate to Archive Records (from client dashboard)
4. The deleted certificate should now appear in the list with a "📜 Cert" badge
5. Click "View" to see certificate details in the modal

## Future Considerations

- Consider implementing certificate restoration functionality if needed
- May want to add an entity type filter dropdown to allow users to filter by officers/crew vs certificates
- Consider adding a bulk restore feature for multiple items

