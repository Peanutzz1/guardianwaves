# Client Vessel Information Feature

## Overview
This feature provides a dedicated vessel information page for clients that shows only their registered vessel, implementing the "one vessel per account" policy.

## Key Features

### 1. Client-Specific Vessel Information Page
- **Route**: `/my-vessel`
- **Component**: `ClientVesselInfo.js`
- **Purpose**: Shows only the vessel registered by the current client user

### 2. Vessel Filtering Logic
- Queries vessels collection with `userId` filter
- Shows only the first vessel found (enforcing one vessel per account)
- Displays appropriate messages for no vessel, error states, and different vessel statuses

### 3. Certificate Status Tracking
- **Expired Certificates**: Shows certificates that have already expired
- **Expiring Soon**: Shows certificates expiring within 30 days
- **Interactive Cards**: Clickable cards to view different certificate statuses
- **Detailed Tables**: Comprehensive tables showing certificate details, expiry dates, and days remaining/expired

### 4. Search and Filter Functionality
- **Vessel Search**: Search through vessel details and information
- **Date Filtering**: Filter by vessel registration date
- **Certificate Search**: Search through expired and expiring certificates by name or type
- **Advanced Type Filtering**: Filter certificates by specific categories:
  - All Types
  - With Expiry Certificates
  - Competency Certificates
  - Competency Licenses
- **Real-time Filtering**: Instant search and filter results
- **Active Filter Display**: Shows current search and filter criteria with proper names

### 5. Navigation Updates
- Updated client dashboard "View My Vessel" button to navigate to `/my-vessel`
- Updated sidebar "My Vessel" navigation item
- Updated "My Submissions" table "View" and "View All" buttons

### 6. User Experience Features
- **Vessel Summary Card**: Beautiful gradient card showing vessel overview
- **Status Indicators**: Clear visual indicators for approved, pending, and declined statuses
- **Certificate Status Cards**: Interactive cards showing expired and expiring certificate counts
- **Smooth Scroll Animation**: Auto-scroll to relevant tables when clicking status cards
- **Visual Highlight Effects**: Temporary highlight animation when scrolling to tables
- **Action Buttons**: View details and edit vessel functionality
- **Responsive Design**: Mobile-friendly layout
- **Error Handling**: Graceful handling of no vessel, errors, and loading states

## Implementation Details

### Database Query
```javascript
const vesselsQuery = query(collection(db, 'vessels'), where('userId', '==', user.uid));
```

### Status Badges
- **Approved**: Green with checkmark icon
- **Pending**: Orange with clock icon  
- **Declined**: Red with X icon
- **Expired**: Red with X icon for expired certificates
- **Expiring Soon**: Orange with warning triangle for certificates expiring within 30 days

### Navigation Flow
1. Client Dashboard → "View My Vessel" button → `/my-vessel`
2. Sidebar → "My Vessel" → `/my-vessel`
3. My Submissions → "View" button → `/my-vessel`

## Files Modified
- `src/components/vessels/ClientVesselInfo.js` (new)
- `src/App.js` (added route)
- `src/components/ClientDashboard.js` (updated navigation)
- `src/styles/vessel-list.css` (added client-specific styles)

## Benefits
1. **Enforces One Vessel Policy**: Clients can only see their own vessel
2. **Improved UX**: Dedicated page for vessel information
3. **Clear Status Display**: Easy to understand vessel status
4. **Certificate Tracking**: Proactive monitoring of certificate expiry status
5. **Advanced Search & Filter**: Easy to find specific certificates and information
6. **Smooth Navigation**: Auto-scroll to relevant sections for better user flow
7. **Consistent Navigation**: All vessel-related actions lead to the same page
8. **Mobile Responsive**: Works well on all device sizes
9. **Compliance Management**: Helps clients stay compliant with maritime regulations

## Testing
- Test with client account that has no vessel
- Test with client account that has one approved vessel
- Test with client account that has one pending vessel
- Test with client account that has one declined vessel
- Test certificate status tracking with expired certificates
- Test certificate status tracking with expiring certificates
- Test interactive certificate status cards
- Test search functionality for vessel details
- Test search functionality for expired certificates
- Test search functionality for expiring certificates
- Test filter by certificate type (All Types, With Expiry Certificates, Competency Certificates, Competency Licenses)
- Test filter by registration date
- Test scroll animation when clicking certificate status cards
- Test visual highlight effects when scrolling to tables
- Test navigation from dashboard and sidebar
- Test responsive design on mobile devices
