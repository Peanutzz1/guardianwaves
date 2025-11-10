import { db } from '../config/firebase';
import { collection, getDocs, doc, setDoc, updateDoc } from 'firebase/firestore';

export const customAuthService = {
  async login(email, password) {
    try {
      console.log('🔍 Attempting custom auth for:', email);
      
      // First check Super Admin accounts in 'super_admins' collection
      console.log('🔍 Checking super_admins collection...');
      const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
      console.log('📋 Found super_admins docs:', superAdminsSnapshot.docs.length);
      
      const superAdminUser = superAdminsSnapshot.docs.find(doc => {
        const data = doc.data();
        console.log('🔍 Checking document:', doc.id);
        console.log('📧 Email:', data.email, '(matches:', data.email === email, ')');
        console.log('🔑 Password matches:', data.password === password);
        console.log('📊 Status:', data.status, '(active:', data.status === 'active', ')');
        return data.email === email && data.password === password && data.status === 'active';
      });
      
      if (superAdminUser) {
        console.log('✅ Super Admin login successful');
        // Try to update last login (don't fail if it doesn't work)
        try {
          await updateDoc(doc(db, 'super_admins', superAdminUser.id), {
            lastLogin: new Date().toISOString(),
            loginAttempts: 0
          });
        } catch (updateError) {
          console.log('⚠️ Could not update last login (non-critical):', updateError.message);
        }
        
        return {
          success: true,
          user: {
            uid: superAdminUser.id,
            email: superAdminUser.data().email,
            role: 'super_admin',
            username: superAdminUser.data().username || superAdminUser.data().email,
            fullName: superAdminUser.data().fullName,
            permissions: superAdminUser.data().permissions,
            emailVerified: true
          }
        };
      }
      
      // Then check admin accounts in 'users' collection
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const adminUser = usersSnapshot.docs.find(doc => {
        const data = doc.data();
        // Check if it's an admin account (either has role='admin' or is in users collection without role='client')
        const isAdmin = data.role === 'admin' || (!data.role && !data.accountStatus);
        // Verify account status is active (admin uses 'status' field)
        const isActive = data.status === 'active';
        return data.email === email && data.password === password && isAdmin && isActive;
      });
      
      if (adminUser) {
        console.log('✅ Admin login successful');
        // Try to update last login (don't fail if it doesn't work)
        try {
          await updateDoc(doc(db, 'users', adminUser.id), {
            lastLogin: new Date().toISOString(),
            loginAttempts: 0
          });
        } catch (updateError) {
          console.log('⚠️ Could not update last login (non-critical):', updateError.message);
        }
        
        return {
          success: true,
          user: {
            uid: adminUser.id,
            email: adminUser.data().email,
            role: adminUser.data().role || 'admin', // Default to admin if role is missing
            username: adminUser.data().username || adminUser.data().email,
            fullName: adminUser.data().fullName,
            permissions: adminUser.data().permissions,
            emailVerified: true
          }
        };
      }
      
      // Then check client accounts in 'client' collection
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      const matchingClient = clientsSnapshot.docs.find(doc => {
        const data = doc.data();
        // Allow login if accountStatus is 'active' OR 'pending-verification' (for OTP flow)
        // Block only inactive/suspended accounts
        const isValidStatus = data.accountStatus === 'active' || 
                             data.accountStatus === 'pending-verification' ||
                             !data.accountStatus; // Default to allowing if status is missing (backwards compatibility)
        return data.email === email && data.password === password && isValidStatus;
      });
      
      if (matchingClient) {
        const clientData = matchingClient.data();
        
        // Check if account is suspended or inactive
        if (clientData.accountStatus === 'suspended') {
          console.log('❌ Login failed: Account is suspended');
          return { success: false, error: 'Your account has been suspended. Please contact an administrator.' };
        }
        
        if (clientData.accountStatus === 'inactive') {
          console.log('❌ Login failed: Account is inactive');
          return { success: false, error: 'Your account has been deactivated. Please contact an administrator.' };
        }
        
        console.log('✅ Client login successful');
        console.log('📋 Client data:', {
          accountStatus: clientData.accountStatus,
          otpVerified: clientData.otpVerified,
          emailVerified: clientData.emailVerified
        });
        
        return {
          success: true,
          user: {
            uid: matchingClient.id,
            email: clientData.email,
            role: 'client',
            username: clientData.username,
            emailVerified: clientData.emailVerified !== false, // Default to true if not explicitly false
            displayName: clientData.username || clientData.email,
            // IMPORTANT: Include OTP verification status and account status
            accountStatus: clientData.accountStatus || 'active', // Default to 'active' if missing
            otpVerified: clientData.otpVerified !== false && clientData.otpVerified !== undefined 
              ? clientData.otpVerified 
              : (clientData.accountStatus === 'active' ? true : undefined) // Default based on accountStatus
          }
        };
      }
      
      console.log('❌ Login failed: Invalid credentials');
      return { success: false, error: 'Invalid email or password' };
    } catch (error) {
      console.error('❌ Login error:', error);
      return { success: false, error: 'Login failed. Please try again.' };
    }
  }
};