# Admin Notification System - Quick Reference

## 🚀 Quick Start

### Testing Notifications
1. **Submit vessel as client** → Admin receives notification instantly
2. **Check admin dashboard** → Red badge appears on bell
3. **Click notification** → Navigate to vessel details
4. **Mark as read** → Badge count decreases

### Troubleshooting
```bash
# Check admin role
Firestore: users/{adminUID}/role = "admin"

# Check Firestore rules
Allow read: if request.auth.uid == resource.data.userId

# Check console logs
🔔 Creating admin notifications for new vessel: [name]
✅ Created X admin notification(s) for "[vessel]"
```

## 🔧 Key Files

| File | Purpose | Key Functions |
|------|---------|---------------|
| `NotificationDropdown.js` | Main notification UI | Real-time listener, display logic |
| `VesselForm.js` | Notification creation | `createAdminNotification()` |
| `AdminDashboard.js` | Admin dashboard integration | NotificationDropdown component |
| `AdminReview.js` | Admin review integration | NotificationDropdown component |

## 📊 Notification Types

| Type | Trigger | Recipients | Priority |
|------|---------|------------|----------|
| New Submission | Client submits vessel | All admins | Normal |
| Resubmission | Client resubmits vessel | All admins | Normal |
| Status Change | Admin approves/declines | Vessel owner | High |
| Certificate Expiry | Certificate expires soon | Vessel owner | Critical/High |

## 🎯 Performance Metrics

- **Real-time updates**: < 1 second
- **Notification creation**: < 2 seconds
- **Memory usage**: Minimal (proper cleanup)
- **Firestore reads**: Optimized (user-specific queries)

## 🔍 Debug Commands

```javascript
// Check notification listener
console.log('🔔 Setting up notification listener for user:', userId);

// Check admin notifications
console.log('🔔 Creating admin notifications for vessel:', vesselName);

// Check real-time updates
console.log('🔔 Notifications updated:', count, 'total,', unread, 'unread');
```

## 📝 Maintenance Checklist

- [ ] Monitor Firestore read/write counts
- [ ] Clean up old notifications periodically
- [ ] Verify admin user roles
- [ ] Test notification flow monthly
- [ ] Update documentation as needed

---

**Last Updated**: October 17, 2025  
**Status**: ✅ Production Ready
