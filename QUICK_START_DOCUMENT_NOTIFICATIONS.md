# 🚀 Quick Start - Document Notifications

## 1️⃣ What You Got

✅ **Document approval/rejection notifications for users**  
✅ **Real-time updates via notification bell**  
✅ **Automatic logging and error handling**  
✅ **Ready-to-use service and UI components**

---

## 2️⃣ Integration in 3 Steps

### **STEP 1:** Add to AdminReview.js

```javascript
// At the top
import documentReviewService from '../services/documentReviewService';
import { useAuth } from '../contexts/AuthContext';
```

### **STEP 2:** Approve/Reject Documents

```javascript
const { user } = useAuth();

// ✅ Approve
await documentReviewService.approveDocument(
  document, 
  vessel, 
  { uid: user.uid, displayName: user.displayName, email: user.email },
  'Approved - looks good!'
);

// ❌ Reject
await documentReviewService.rejectDocument(
  document, 
  vessel, 
  { uid: user.uid, displayName: user.displayName, email: user.email },
  'Please upload a clearer image'
);
```

### **STEP 3:** Done! 🎉

Users automatically receive notifications. They'll see:
- 🔔 Badge on notification bell
- 📄 Notification with document name
- 💬 Your approval/rejection message
- 🔗 Click to navigate to document

---

## 3️⃣ What Users See

### When Approved:
```
┌─────────────────────────────────────┐
│ ✅ Document Approved                │
│                                     │
│ Your document "Safety Cert.pdf"     │
│ has been approved for MV Guardian   │
│                                     │
│ 🕐 2 minutes ago                    │
└─────────────────────────────────────┘
```

### When Rejected:
```
┌─────────────────────────────────────┐
│ ⚠️ Document Rejected - Action Required │
│                                     │
│ Your document "Safety Cert.pdf"     │
│ was rejected for MV Guardian        │
│ Reason: Document has expired        │
│                                     │
│ 🕐 Just now                         │
└─────────────────────────────────────┘
```

---

## 4️⃣ Document Object Format

```javascript
const document = {
  id: 'doc_123',
  userId: 'user_abc',
  vesselId: 'vessel_xyz',
  vesselName: 'MV Guardian',
  name: 'Safety Certificate.pdf',
  documentType: 'Safety Certificate',
  certificateUrl: 'https://...',
  // ... other fields
};

const vessel = {
  id: 'vessel_xyz',
  userId: 'user_abc',
  vesselName: 'MV Guardian',
  // ... other fields
};
```

---

## 5️⃣ Full Example (Copy-Paste Ready)

```javascript
// In your AdminReview.js component

const handleDocumentApproval = async (cert, vessel) => {
  const { user } = useAuth();
  
  const document = {
    id: cert.id || `cert_${Date.now()}`,
    userId: vessel.userId,
    vesselId: vessel.id,
    vesselName: vessel.vesselName,
    name: cert.name || cert.certificateType,
    documentType: cert.certificateType,
    ...cert
  };
  
  const result = await documentReviewService.approveDocument(
    document,
    vessel,
    {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email
    },
    'Document verified and approved'
  );
  
  if (result.success) {
    alert('✅ Approved! User notified.');
    fetchSubmissions(); // Refresh your list
  }
};

const handleDocumentRejection = async (cert, vessel, reason) => {
  const { user } = useAuth();
  
  if (!reason.trim()) {
    alert('Please provide a reason');
    return;
  }
  
  const document = {
    id: cert.id || `cert_${Date.now()}`,
    userId: vessel.userId,
    vesselId: vessel.id,
    vesselName: vessel.vesselName,
    name: cert.name || cert.certificateType,
    documentType: cert.certificateType,
    ...cert
  };
  
  const result = await documentReviewService.rejectDocument(
    document,
    vessel,
    {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email
    },
    reason
  );
  
  if (result.success) {
    alert('📩 Rejected. User notified with reason.');
    fetchSubmissions(); // Refresh your list
  }
};
```

---

## 6️⃣ Add UI Buttons

```jsx
{/* In your vessel details view */}
<div className="document-actions">
  <button onClick={() => handleDocumentApproval(cert, vessel)}>
    ✅ Approve
  </button>
  
  <button onClick={() => {
    const reason = prompt('Rejection reason:');
    if (reason) handleDocumentRejection(cert, vessel, reason);
  }}>
    ❌ Reject
  </button>
</div>
```

---

## 7️⃣ Testing

1. **Approve a document** → User sees green notification
2. **Reject a document** → User sees red notification with reason
3. **Click notification** → Navigates to document
4. **Check bell badge** → Shows unread count

---

## 8️⃣ Firestore Rules (Important!)

Add to your Firestore security rules:

```javascript
match /notifications/{notificationId} {
  allow read: if request.auth.uid == resource.data.userId;
  allow create: if request.auth.token.role == 'admin';
  allow update: if request.auth.uid == resource.data.userId;
}
```

---

## 9️⃣ That's It! 🎉

**Everything else works automatically:**
- ✅ Notification delivery
- ✅ Real-time updates
- ✅ Navigation on click
- ✅ Unread count badge
- ✅ Logging
- ✅ Error handling

---

## 📚 Need More Details?

- **Complete Guide**: `DOCUMENT_NOTIFICATION_IMPLEMENTATION_GUIDE.md`
- **UI Examples**: `ADMIN_REVIEW_INTEGRATION_EXAMPLE.js`
- **Summary**: `DOCUMENT_NOTIFICATIONS_SUMMARY.md`
- **Service Code**: `src/services/documentReviewService.js`

---

## 🆘 Quick Troubleshooting

**No notifications showing?**
```javascript
// Check console for these logs:
// 🔔 Creating document status notification...
// ✅ Document status notification created with ID: ...
```

**Permission errors?**
- Update Firestore rules (see step 8)

**Navigation not working?**
- Check vesselId and documentId are present

---

**Status:** ✅ Ready to Use  
**Time to Integrate:** 5-10 minutes  
**Difficulty:** Easy ⭐

