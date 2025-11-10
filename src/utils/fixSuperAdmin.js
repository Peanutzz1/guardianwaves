import { db } from '../config/firebase';
import { doc, updateDoc } from 'firebase/firestore';

/**
 * Fix Super Admin Document
 * Adds missing fields to the Super Admin document
 */
const fixSuperAdminDocument = async () => {
  try {
    console.log('🔧 Fixing Super Admin document...');
    
    const superAdminId = 'super_admin_start';
    const superAdminRef = doc(db, 'super_admins', superAdminId);
    
    await updateDoc(superAdminRef, {
      status: 'active',
      createdAt: '2024-01-01T00:00:00.000Z',
      createdBy: 'system',
      lastLogin: null,
      loginAttempts: 0,
      isEmailVerified: true,
      permissions: {
        canCreateAdmin: true,
        canModifySystemSettings: true,
        canAccessAuditLogs: true,
        canManageRoles: true,
        canCreateSuperAdmin: true,
        canDeleteAccounts: true,
        canModifySecuritySettings: true
      }
    });

    console.log('✅ Super Admin document fixed successfully!');
    return { success: true };
  } catch (error) {
    console.error('❌ Error fixing Super Admin document:', error);
    return { success: false, error: error.message };
  }
};

// Export for use
export { fixSuperAdminDocument };

// If running this file directly
if (typeof window !== 'undefined') {
  window.fixSuperAdminDocument = fixSuperAdminDocument;
}
