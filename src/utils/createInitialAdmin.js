import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

export const createInitialAdmin = async () => {
  try {
    console.log('👤 Creating initial admin account...');
    
    const adminData = {
      email: 'admin@guardianwaves.com',
      password: 'Admin123!', // Change this to your preferred password
      username: 'System Administrator',
      role: 'admin',
      createdAt: new Date().toISOString(),
      isActive: true,
      isInitialAdmin: true
    };
    
    await setDoc(doc(db, 'users', 'initial_admin'), adminData);
    
    console.log('✅ Initial admin account created successfully');
    console.log('📧 Email: admin@guardianwaves.com');
    console.log('🔑 Password: Admin123!');
    console.log('⚠️  Please change the password after first login');
    
    return { success: true };
  } catch (error) {
    console.error('❌ Error creating admin account:', error);
    return { success: false, error: error.message };
  }
};

// Alternative function to create admin with custom credentials
export const createCustomAdmin = async (email, password, username = 'Administrator') => {
  try {
    console.log('👤 Creating custom admin account:', email);
    
    const adminData = {
      email: email,
      password: password,
      username: username,
      role: 'admin',
      createdAt: new Date().toISOString(),
      isActive: true,
      isInitialAdmin: false
    };
    
    const adminId = `admin_${Date.now()}`;
    await setDoc(doc(db, 'users', adminId), adminData);
    
    console.log('✅ Custom admin account created successfully');
    console.log('📧 Email:', email);
    console.log('🔑 Password:', password);
    
    return { success: true, adminId };
  } catch (error) {
    console.error('❌ Error creating custom admin account:', error);
    return { success: false, error: error.message };
  }
};
