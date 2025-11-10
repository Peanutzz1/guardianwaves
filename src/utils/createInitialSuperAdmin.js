import { db } from '../config/firebase';
import { doc, setDoc } from 'firebase/firestore';

/**
 * Create Initial Super Admin Account
 * Run this script to create the first Super Admin account
 */

const createInitialSuperAdmin = async () => {
  try {
    console.log('🔐 Creating initial Super Admin account...');
    
    // Super Admin account data
    const superAdminData = {
      email: 'superadmin@guardianwaves.com',
      password: 'SuperAdmin123!', // Change this password after first login
      username: 'superadmin',
      fullName: 'System Super Administrator',
      role: 'super_admin',
      permissions: {
        canCreateAdmin: true,
        canModifySystemSettings: true,
        canAccessAuditLogs: true,
        canManageRoles: true,
        canCreateSuperAdmin: true,
        canDeleteAccounts: true,
        canModifySecuritySettings: true
      },
      status: 'active',
      createdAt: new Date().toISOString(),
      createdBy: 'system',
      lastLogin: null,
      loginAttempts: 0,
      isEmailVerified: true
    };

    // Create Super Admin document in super_admins collection
    const superAdminId = `super_admin_${Date.now()}`;
    await setDoc(doc(db, 'super_admins', superAdminId), superAdminData);

    console.log('✅ Initial Super Admin account created successfully!');
    console.log('📧 Email: superadmin@guardianwaves.com');
    console.log('🔑 Password: SuperAdmin123!');
    console.log('⚠️  IMPORTANT: Change the password after first login!');
    console.log('🆔 Super Admin ID:', superAdminId);
    
    return { success: true, superAdminId };
  } catch (error) {
    console.error('❌ Error creating initial Super Admin account:', error);
    return { success: false, error: error.message };
  }
};

// Export for use in other files
export { createInitialSuperAdmin };

// If running this file directly, execute the function
if (typeof window !== 'undefined') {
  // Browser environment - make it available globally
  window.createInitialSuperAdmin = createInitialSuperAdmin;
}
