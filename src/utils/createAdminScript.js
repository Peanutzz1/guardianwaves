// Admin Account Creation Script
// Run this in your browser console after the app is loaded to create an initial admin account

import { createInitialAdmin, createCustomAdmin } from './utils/createInitialAdmin.js';

// Method 1: Create default admin account
const createDefaultAdmin = async () => {
  console.log('🔧 Creating default admin account...');
  const result = await createInitialAdmin();
  
  if (result.success) {
    console.log('✅ Default admin account created successfully!');
    console.log('📧 Email: admin@guardianwaves.com');
    console.log('🔑 Password: Admin123!');
    console.log('⚠️  Please change the password after first login');
  } else {
    console.error('❌ Failed to create admin account:', result.error);
  }
};

// Method 2: Create custom admin account
const createCustomAdminAccount = async (email, password, username) => {
  console.log('🔧 Creating custom admin account...');
  const result = await createCustomAdmin(email, password, username);
  
  if (result.success) {
    console.log('✅ Custom admin account created successfully!');
    console.log('📧 Email:', email);
    console.log('🔑 Password:', password);
    console.log('👤 Username:', username);
  } else {
    console.error('❌ Failed to create admin account:', result.error);
  }
};

// Usage examples:
// createDefaultAdmin();
// createCustomAdminAccount('your-email@example.com', 'YourPassword123!', 'Your Name');

export { createDefaultAdmin, createCustomAdminAccount };
