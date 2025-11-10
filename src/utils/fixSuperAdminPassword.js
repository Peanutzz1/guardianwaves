import { db } from '../config/firebase';
import { doc, updateDoc } from 'firebase/firestore';

/**
 * Fix Super Admin Password
 * Updates the password to the correct value
 */
const fixSuperAdminPassword = async () => {
  try {
    console.log('🔧 Fixing Super Admin password...');
    
    const superAdminId = 'super_admin_start';
    const superAdminRef = doc(db, 'super_admins', superAdminId);
    
    await updateDoc(superAdminRef, {
      password: 'SuperAdmin123!'
    });

    console.log('✅ Super Admin password fixed successfully!');
    return { success: true };
  } catch (error) {
    console.error('❌ Error fixing Super Admin password:', error);
    return { success: false, error: error.message };
  }
};

// Export for use
export { fixSuperAdminPassword };
