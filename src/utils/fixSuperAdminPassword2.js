import { db } from '../config/firebase';
import { doc, updateDoc } from 'firebase/firestore';

/**
 * Fix Super Admin Password to Gwapoko123
 * Updates the password to the correct value
 */
const fixSuperAdminPassword2 = async () => {
  try {
    console.log('🔧 Fixing Super Admin password to Gwapoko123...');
    
    const superAdminId = 'super_admin_start';
    const superAdminRef = doc(db, 'super_admins', superAdminId);
    
    await updateDoc(superAdminRef, {
      password: 'Gwapoko123'
    });

    console.log('✅ Super Admin password fixed successfully to Gwapoko123!');
    return { success: true };
  } catch (error) {
    console.error('❌ Error fixing Super Admin password:', error);
    return { success: false, error: error.message };
  }
};

// Export for use
export { fixSuperAdminPassword2 };
