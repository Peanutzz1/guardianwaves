# Archive Service Timestamp Fix

## Issue Description

When trying to restore archived officers/crew or certificates from the Archive Records page, users encountered the following error:

```
TypeError: _data$restoredAt4.toDate is not a function
```

This error occurred in `archiveService.js` at multiple locations where the code was attempting to call `.toDate()` on Firestore timestamp fields.

## Root Cause

The code was calling `.toDate()` on timestamp fields without properly checking if they were actually Firestore Timestamp objects. These fields could be:
- Firestore Timestamp objects (which have `.toDate()` method)
- JavaScript Date objects (already converted)
- String representations of dates
- `null` or `undefined` values

While the code used optional chaining (`?.`), this only handles `null` and `undefined`. If a field was a non-Timestamp object (like a Date or string), the `.toDate()` call would still fail.

## Solution

### 1. Created a Safe Timestamp Conversion Method

Added a reusable `safeToDate()` method to the `ArchiveService` class:

```javascript
/**
 * Helper function to safely convert Firestore timestamps to JavaScript Date objects
 * Handles Firestore Timestamps, Date objects, strings, and null/undefined values
 */
safeToDate(timestamp) {
  if (!timestamp) return null;
  if (timestamp instanceof Date) return timestamp;
  if (typeof timestamp.toDate === 'function') return timestamp.toDate();
  if (typeof timestamp === 'string') return new Date(timestamp);
  return null;
}
```

### 2. Replaced All Unsafe `.toDate()` Calls

Updated all timestamp conversions in the following methods:
- `getArchivedVessels()` - Lines 132, 143-147
- `getArchivedVessel()` - Lines 177-179
- `getArchivedEntities()` - Lines 506, 517-520
- `getArchivedOfficersCrew()` - Lines 812, 823-826

### 3. Fields Fixed

The following timestamp fields are now safely converted:
- `archivedAt`
- `deletedAt`
- `restoreUntil`
- `restoredAt`
- `permanentlyDeletedAt`

## Testing

After applying this fix:

1. ✅ Navigate to Archive Records page
2. ✅ View archived officers/crew
3. ✅ View archived certificates
4. ✅ Attempt to restore an archived item
5. ✅ No more "toDate is not a function" errors

## Benefits

- **Robust Error Handling**: Handles multiple timestamp formats
- **Maintainable**: Single source of truth for timestamp conversion
- **Future-Proof**: Works regardless of how timestamps are stored in Firestore
- **No Breaking Changes**: Existing functionality remains intact

## Files Modified

- `guardianwaves/src/services/archiveService.js`

## Date Fixed

October 22, 2025

