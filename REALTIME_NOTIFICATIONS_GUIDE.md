# Real-time Notification System Guide

## Overview

The GuardianWaves application now includes a comprehensive real-time notification system that provides instant updates for vessel status changes, certificate expirations, and other important events. The system uses Firestore listeners and automatic periodic refresh mechanisms to ensure users always have the latest information.

## Key Features

### ✅ Real-time Updates
- **Firestore Listeners**: Automatic updates when data changes in the database
- **No Refresh Button**: System automatically refreshes without user intervention
- **Instant Notifications**: New notifications appear immediately when created

### ✅ Periodic Refresh Mechanisms
- **Background Refresh**: Every 30 seconds when online
- **Visibility Refresh**: When user returns to the tab (focus event)
- **Connection Recovery**: Automatic reconnection when internet is restored

### ✅ Connection Monitoring
- **Online/Offline Detection**: Automatically detects network status
- **Retry Logic**: Smart retry mechanism for failed connections
- **Health Checks**: Regular connection health monitoring
- **Visual Status Indicator**: Shows connection status in the UI

### ✅ Error Handling
- **Graceful Degradation**: Continues working when offline
- **Automatic Recovery**: Self-healing connection issues
- **User Feedback**: Clear status indicators and error messages

## Architecture

### Core Components

#### 1. RealtimeNotificationService (`src/services/realtimeNotificationService.js`)
The main service that manages all real-time functionality:

```javascript
// Initialize the service
realtimeNotificationService.initialize(
  userId,
  onNotificationsUpdate,
  onError
);

// Get connection status
const status = realtimeNotificationService.getConnectionStatus();

// Cleanup
realtimeNotificationService.destroy();
```

**Key Methods:**
- `initialize()`: Start listening for notifications
- `startNotificationListener()`: Listen for notification changes
- `startVesselStatusListener()`: Listen for vessel status changes
- `startCertificateListener()`: Listen for certificate changes
- `performPeriodicRefresh()`: Manual refresh of all data
- `destroy()`: Cleanup all listeners

#### 2. ConnectionStatus Component (`src/components/ConnectionStatus.js`)
Visual indicator showing connection status:

```jsx
<ConnectionStatus className="dashboard-connection-status" />
```

**Features:**
- Real-time connection status
- Click to see detailed information
- Automatic updates every 5 seconds
- Responsive design for mobile

#### 3. Updated ClientDashboard
The main dashboard now includes real-time functionality:

- Automatic initialization of notification service
- Real-time notification updates
- Connection status display
- Error handling and recovery

## Usage

### Basic Integration

```javascript
import { realtimeNotificationService } from '../services/realtimeNotificationService';

// In your component
useEffect(() => {
  if (user) {
    realtimeNotificationService.initialize(
      user.uid,
      (notifications) => {
        // Handle notification updates
        setNotifications(notifications);
      },
      (error, listenerType) => {
        // Handle errors
        console.error('Notification error:', error);
      }
    );

    return () => {
      realtimeNotificationService.destroy();
    };
  }
}, [user]);
```

### Connection Status Display

```jsx
import ConnectionStatus from './ConnectionStatus';

// In your JSX
<div className="header-status">
  <ConnectionStatus className="dashboard-connection-status" />
</div>
```

## Configuration

### Refresh Intervals
- **Periodic Refresh**: 30 seconds (configurable)
- **Connection Health Check**: 30 seconds
- **Status Update**: 5 seconds
- **Retry Delay**: 5 seconds

### Retry Logic
- **Max Retry Attempts**: 3
- **Retry Delay**: 5 seconds
- **Exponential Backoff**: Not implemented (can be added)

### Listeners
The system listens to three main collections:
1. **notifications**: Direct notification updates
2. **vessels**: Vessel status changes
3. **certificates**: Certificate updates

## Testing

### Test Component
Use the `NotificationTestComponent` for development testing:

```jsx
import NotificationTestComponent from './NotificationTestComponent';

// Add to your development page
<NotificationTestComponent />
```

### Manual Testing
1. **Create Test Notifications**: Use the test component to create notifications
2. **Network Simulation**: Use browser dev tools to simulate offline/online
3. **Multiple Tabs**: Test behavior with multiple tabs open
4. **Connection Issues**: Test with unstable network connections

## Performance Considerations

### Optimizations
- **Limited Results**: Listeners use `limit(50)` to prevent large data transfers
- **Efficient Queries**: Optimized Firestore queries with proper indexing
- **Cleanup**: Proper cleanup of listeners and intervals
- **Error Boundaries**: Graceful error handling prevents crashes

### Monitoring
- **Connection Status**: Real-time monitoring of connection health
- **Retry Tracking**: Tracks retry attempts and success rates
- **Performance Metrics**: Logs performance data for optimization

## Troubleshooting

### Common Issues

#### 1. Listeners Not Starting
**Symptoms**: No real-time updates, connection status shows "disconnected"

**Solutions**:
- Check internet connection
- Verify Firestore security rules
- Check browser console for errors
- Restart the notification service

#### 2. Frequent Reconnections
**Symptoms**: Connection status flickering, frequent retry attempts

**Solutions**:
- Check network stability
- Verify Firestore quotas
- Check for multiple tabs (Firestore persistence limitation)

#### 3. Notifications Not Appearing
**Symptoms**: Real-time updates work but notifications don't show

**Solutions**:
- Check notification permissions
- Verify user authentication
- Check notification data structure
- Review notification utilities

### Debug Mode
Enable debug logging by checking browser console for:
- `🔔` - Notification service events
- `📬` - Real-time updates received
- `🔄` - Periodic refresh events
- `❌` - Error conditions
- `🧹` - Cleanup events

## Security Considerations

### Firestore Rules
Ensure proper Firestore security rules:

```javascript
// Example rules for notifications
match /notifications/{notificationId} {
  allow read, write: if request.auth != null && 
    resource.data.userId == request.auth.uid;
}
```

### Data Validation
- All notifications include user ID validation
- Timestamp validation for proper sorting
- Type validation for notification categories

## Future Enhancements

### Planned Features
1. **Push Notifications**: Browser push notifications for important events
2. **Notification Preferences**: User-configurable notification settings
3. **Batch Updates**: Group multiple updates to reduce API calls
4. **Offline Queue**: Queue notifications when offline
5. **Advanced Retry Logic**: Exponential backoff and circuit breaker patterns

### Performance Improvements
1. **Connection Pooling**: Optimize Firestore connections
2. **Data Compression**: Compress large notification payloads
3. **Caching**: Implement smart caching strategies
4. **Lazy Loading**: Load notifications on demand

## Support

For issues or questions about the real-time notification system:

1. Check the browser console for error messages
2. Verify network connectivity
3. Test with the NotificationTestComponent
4. Review Firestore security rules
5. Check user authentication status

## Conclusion

The real-time notification system provides a robust, user-friendly way to keep users informed of important changes in their maritime compliance data. With automatic refresh mechanisms, connection monitoring, and graceful error handling, users can rely on always having the most up-to-date information without manual intervention.
