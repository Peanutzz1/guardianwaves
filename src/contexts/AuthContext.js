import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { auth, googleProvider } from '../firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, signOut, sendEmailVerification } from 'firebase/auth';
import { db } from '../config/firebase';
import { doc, setDoc, getDoc, collection, getDocs, updateDoc } from 'firebase/firestore';
import { customAuthService } from '../services/customAuthService';
import { otpService } from '../services/otpService';

const AuthContext = createContext();

// Helper function to get user role and account status from Firestore
const getUserRole = async (uid, email) => {
  try {
    if (!email) {
      console.warn('⚠️ getUserRole called without email');
      return null;
    }
    
    const normalizedEmail = email.toLowerCase().trim();
    
    // IMPORTANT: Check 'users' collection FIRST for admin accounts
    // This prevents admin accounts from being misidentified as super_admins
    // Admin accounts created via super admin management are in 'users' collection
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const adminUser = usersSnapshot.docs.find(doc => {
      const dataEmail = doc.data().email;
      return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
    });
    
    if (adminUser) {
      const adminData = adminUser.data();
      // Only return admin if role is explicitly 'admin' (not super_admin accidentally in users collection)
      if (adminData.role === 'admin' || !adminData.role) {
        return {
          role: 'admin',
          username: adminData.username || adminData.email,
          accountStatus: adminData.status || 'active' // Admin uses 'status' field
        };
      }
    }
    
    // Then check if user exists in 'super_admins' collection
    // Only check this if not found in users collection (prevents conflicts)
    const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
    const superAdminUser = superAdminsSnapshot.docs.find(doc => {
      const dataEmail = doc.data().email;
      return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
    });
    
    if (superAdminUser) {
      const superAdminData = superAdminUser.data();
      // If account exists in both collections, prioritize the one in 'users' (admin)
      // But if only in super_admins, return super_admin role
      if (!adminUser) {
        return {
          role: 'super_admin',
          username: superAdminData.username || superAdminData.email,
          accountStatus: superAdminData.status || 'active' // Super admin uses 'status' field
        };
      } else {
        // User exists in both - log warning but use the admin account (users collection)
        console.warn('⚠️ User exists in both super_admins and users collections. Using users collection (admin) entry.');
      }
    }
    
    // Then check if user exists in 'client' collection
    const clientsSnapshot = await getDocs(collection(db, 'client'));
    const clientUser = clientsSnapshot.docs.find(doc => {
      const dataEmail = doc.data().email;
      return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
    });
    
    if (clientUser) {
      const clientData = clientUser.data();
      return {
        role: 'client',
        username: clientData.username || clientData.email,
        accountStatus: clientData.accountStatus || 'active'
      };
    }
    
    console.warn('⚠️ getUserRole: No user found in any collection for email:', email);
    // Return null instead of default to distinguish between "not found" and "found with defaults"
    return null;
  } catch (error) {
    console.error('❌ Error getting user role:', error);
    // Return null on error so calling code can handle it appropriately
    return null;
  }
};

// Helper function for custom authentication (for existing users)
const loginCustomAuth = async (email, password) => {
  try {
    console.log('🔍 Attempting custom auth for:', email);
    
    // First check admin accounts in 'users' collection
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const adminUser = usersSnapshot.docs.find(doc => {
      const data = doc.data();
      // Check if it's an admin account (either has role='admin' or is in users collection without role='client')
      const isAdmin = data.role === 'admin' || (!data.role && !data.accountStatus);
      return data.email === email && data.password === password && isAdmin;
    });
    
    if (adminUser) {
      const adminData = adminUser.data();
      console.log('✅ Admin login successful via custom auth');
      return {
        success: true,
        user: {
          uid: adminUser.id,
          email: adminData.email,
          role: adminData.role || 'admin', // Default to admin if role is missing
          username: adminData.username || adminData.email,
          emailVerified: true, // Assume existing users are verified
          displayName: adminData.username || adminData.email,
          photoURL: adminData.photoURL || adminData.photoUrl || null
        }
      };
    }
    
    // Then check client accounts in 'client' collection
    const clientsSnapshot = await getDocs(collection(db, 'client'));
    const clientUser = clientsSnapshot.docs.find(doc => {
      const data = doc.data();
      // Allow login if accountStatus is 'active' OR 'pending-verification' (for OTP flow)
      // Block only inactive/suspended accounts
      const isValidStatus = data.accountStatus === 'active' || 
                           data.accountStatus === 'pending-verification' ||
                           !data.accountStatus; // Default to allowing if status is missing (backwards compatibility)
      return data.email === email && data.password === password && isValidStatus;
    });
    
    if (clientUser) {
      const clientData = clientUser.data();
      console.log('✅ Client login successful via custom auth');
      console.log('📋 Client data:', {
        accountStatus: clientData.accountStatus,
        otpVerified: clientData.otpVerified,
        emailVerified: clientData.emailVerified
      });
      
      return {
        success: true,
        user: {
          uid: clientUser.id,
          email: clientData.email,
          role: 'client',
          username: clientData.username || clientData.email,
          emailVerified: clientData.emailVerified !== false, // Default to true if not explicitly false
          displayName: clientData.username || clientData.email,
          // IMPORTANT: Include OTP verification status and account status
          accountStatus: clientData.accountStatus || 'active', // Default to 'active' if missing
          otpVerified: clientData.otpVerified !== false && clientData.otpVerified !== undefined 
            ? clientData.otpVerified 
            : (clientData.accountStatus === 'active' ? true : undefined), // Default based on accountStatus
          photoURL: clientData.photoUrl || clientData.photoURL || null
        }
      };
    }
    
    console.log('❌ Custom auth failed: Invalid credentials');
    return { success: false, error: 'Invalid email or password' };
  } catch (error) {
    console.error('❌ Custom auth error:', error);
    return { success: false, error: 'Authentication failed. Please try again.' };
  }
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Function to check and validate account status
  const checkAccountStatus = useCallback(async (currentUser) => {
    if (!currentUser || !currentUser.email) {
      console.log('⚠️ checkAccountStatus: No user or email provided');
      return true; // Don't sign out if user data is missing
    }
    
    try {
      console.log('🔍 Checking account status for:', currentUser.email);
      const roleData = await getUserRole(currentUser.uid, currentUser.email);
      
      // If getUserRole returns invalid data, don't log out (could be network issue)
      if (!roleData) {
        console.warn('⚠️ getUserRole returned null/undefined - skipping logout to prevent false positive');
        console.log('📋 This might indicate the user was not found in Firestore. For custom auth users, this could be a timing issue.');
        return true; // Keep user logged in if we can't verify status
      }
      
      // Default to 'active' if accountStatus is missing (backwards compatibility)
      const accountStatus = roleData.accountStatus || 'active';
      
      console.log('📊 Account status check result:', {
        email: currentUser.email,
        role: roleData.role,
        accountStatus: accountStatus
      });
      
      // Only sign out if account status is explicitly suspended/inactive
      // Allow 'pending-verification' status for users in OTP verification flow
      if (accountStatus !== 'active' && accountStatus !== 'pending-verification') {
        console.log('❌ Account status check failed:', accountStatus);
        console.log('🚫 Signing out user due to account suspension/deactivation');
        
        // Check if user has Firebase Auth session (custom auth users don't)
        const firebaseUser = auth.currentUser;
        if (firebaseUser) {
          // Only call signOut if there's an actual Firebase Auth session
          await signOut(auth);
        } else {
          // For custom auth users, just clear localStorage without calling signOut
          console.log('📋 User is custom auth (no Firebase Auth session), clearing localStorage only');
        }
        
        localStorage.removeItem('guardianwaves_custom_user');
        setUser(null);
        
        // Don't use window.location.href - it causes full page reload
        // React Router will handle navigation naturally through ProtectedRoute
        // This prevents page refresh which was causing issues
        return false;
      }
      
      // Allow pending-verification status (users in OTP flow)
      if (accountStatus === 'pending-verification') {
        console.log('✅ Account is pending verification (OTP flow) - allowing access');
        return true;
      }
      
      return true;
    } catch (error) {
      console.error('❌ Error checking account status:', error);
      // Don't sign out on error - could be network issue or temporary Firestore problem
      console.log('⚠️ Not logging out user due to error - assuming account is still active');
      return true;
    }
  }, []);

  // Periodic check for account status (every 30 seconds)
  useEffect(() => {
    if (!user) return;
    
    const interval = setInterval(async () => {
      console.log('🔄 Periodic account status check...');
      await checkAccountStatus(user);
    }, 15000); // Check every 15 seconds to quickly catch suspensions
    
    return () => clearInterval(interval);
  }, [user, checkAccountStatus]);

  // Check account status when window/tab gains focus
  useEffect(() => {
    if (!user) return;
    
    const handleFocus = async () => {
      console.log('🔄 Window focus - checking account status...');
      await checkAccountStatus(user);
    };
    
    window.addEventListener('focus', handleFocus);
    
    return () => window.removeEventListener('focus', handleFocus);
  }, [user, checkAccountStatus]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      console.log('🔄 Firebase Auth state changed:', firebaseUser ? firebaseUser.email : 'No user');
      
      if (firebaseUser) {
        try {
          console.log('🔍 Getting user role for:', firebaseUser.email);
          // Get user role and account status from Firestore
          const roleData = await getUserRole(firebaseUser.uid, firebaseUser.email);
          console.log('🔍 Retrieved role data:', roleData);
          
          // If getUserRole fails or returns invalid data, default to safe values
          if (!roleData) {
            console.warn('⚠️ getUserRole returned null/undefined - using safe defaults');
            // Don't log out, just use current user state if available
            const existingUser = localStorage.getItem('guardianwaves_custom_user');
            if (existingUser) {
              const parsedUser = JSON.parse(existingUser);
              if (parsedUser.email === firebaseUser.email) {
                setUser(parsedUser);
                return;
              }
            }
            // If no existing user, create a minimal user object (won't grant access but won't cause logout)
            console.log('⚠️ No existing user found, keeping Firebase auth state');
            return;
          }
          
          // Fetch account status and OTP verification from Firestore for client users
          let accountStatus = roleData.accountStatus || 'active';
          let otpVerified = false; // Default to false (must be explicitly verified)
          let createdBy = null; // Track how user was created
          
          if (roleData.role === 'client') {
            try {
              const clientRef = doc(db, 'client', firebaseUser.uid);
              const clientDoc = await getDoc(clientRef);
              if (clientDoc.exists()) {
                const clientData = clientDoc.data();
                createdBy = clientData.createdBy; // Fetch createdBy from Firestore
                accountStatus = clientData.accountStatus || accountStatus;
                
                // CRITICAL: Google sign-in users never need OTP verification
                // If user was created via Google sign-in, skip OTP check
                if (createdBy === 'google-signin') {
                  console.log('✅ Google sign-in user detected in onAuthStateChanged - skipping OTP');
                  otpVerified = true; // Google sign-in users are auto-verified
                  accountStatus = 'active'; // Ensure active status
                } else {
                  // Manual sign-up users - check OTP status normally
                  otpVerified = clientData.otpVerified === true; // Only true if explicitly set to true
                }
              }
            } catch (error) {
              console.warn('⚠️ Could not fetch client document for OTP status:', error);
            }
          }
          
          // Check if account is suspended/inactive (but allow pending-verification for OTP flow)
          if (accountStatus === 'suspended' || accountStatus === 'inactive') {
            console.log('❌ Account is not active:', accountStatus);
            console.log('🚫 Signing out suspended/inactive user');
            // Sign out the user if account is suspended/inactive
            await signOut(auth);
            localStorage.removeItem('guardianwaves_custom_user');
            setUser(null);
            return;
          }
          
          // For client users, check Firestore for emailVerified (set by OTP verification)
          let emailVerified = firebaseUser.emailVerified; // Default to Firebase Auth value
          let photoURL = null;
          
          if (roleData.role === 'client' && firebaseUser.uid) {
            try {
              const clientRef = doc(db, 'client', firebaseUser.uid);
              const clientDoc = await getDoc(clientRef);
              if (clientDoc.exists()) {
                const clientData = clientDoc.data();
                // OTP verification sets emailVerified in Firestore, so use that if available
                if (clientData.emailVerified !== undefined) {
                  emailVerified = clientData.emailVerified;
                }
                // Load photoURL from Firestore (client uses photoUrl - camelCase)
                photoURL = clientData.photoUrl || clientData.photoURL || null;
              }
            } catch (error) {
              console.warn('⚠️ Could not fetch client document for emailVerified:', error);
            }
          } else if (roleData.role !== 'client' && firebaseUser.uid) {
            // For admin/other users, load photoURL from 'users' collection
            try {
              const userRef = doc(db, 'users', firebaseUser.uid);
              const userDoc = await getDoc(userRef);
              if (userDoc.exists()) {
                const userData = userDoc.data();
                photoURL = userData.photoURL || userData.photoUrl || null;
              }
            } catch (error) {
              console.warn('⚠️ Could not fetch user document for photoURL:', error);
            }
          }
          
          const userData = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            emailVerified: emailVerified, // Use Firestore value if available (from OTP verification)
            role: roleData.role,
            username: roleData.username,
            accountStatus: accountStatus,
            otpVerified: otpVerified,
            createdBy: createdBy, // Include createdBy to identify Google sign-in users
            displayName: firebaseUser.displayName,
            photoURL: photoURL // Include photoURL from Firestore
          };
          
          console.log('🔍 Setting user data via onAuthStateChanged:', userData);
          setUser(userData);
          console.log('✅ User state updated successfully via onAuthStateChanged');
        } catch (error) {
          console.error('❌ Error getting user role in onAuthStateChanged:', error);
          // Don't log out on error - try to preserve existing session
          console.log('⚠️ Error in onAuthStateChanged - preserving existing session if available');
          const existingUser = localStorage.getItem('guardianwaves_custom_user');
          if (existingUser) {
            try {
              const parsedUser = JSON.parse(existingUser);
              if (parsedUser.email === firebaseUser?.email) {
                console.log('🔄 Restoring user from localStorage after error');
                setUser(parsedUser);
                return;
              }
            } catch (parseError) {
              console.error('❌ Error parsing stored user:', parseError);
            }
          }
          // Only set user to null if we absolutely can't recover
          setUser(null);
        }
      } else {
        // No Firebase Auth user - check if there's a custom auth user in localStorage
        const storedUser = localStorage.getItem('guardianwaves_custom_user');
        if (storedUser) {
          try {
            const customUser = JSON.parse(storedUser);
            console.log('🔄 Restoring custom auth user (no Firebase Auth session):', customUser.email);
            
            // Verify account is still active in the database and get current role
            const roleData = await getUserRole(customUser.uid, customUser.email);
            
            // If getUserRole fails or returns invalid data, assume account is active (prevent false logout)
            // This is especially important for accounts created by super admin that might take time to sync
            if (!roleData) {
              console.warn('⚠️ Could not verify account status - assuming active to prevent false logout');
              console.log('📋 This might happen for newly created accounts or network issues. Keeping user logged in.');
              // Keep the user logged in with stored data
              setUser(customUser);
              return;
            }
            
            // Default to 'active' if accountStatus is missing
            const accountStatus = roleData.accountStatus || 'active';
            
            if (accountStatus !== 'active') {
              console.log('❌ Stored user account is not active:', accountStatus);
              localStorage.removeItem('guardianwaves_custom_user');
              setUser(null);
              return;
            }
            
            // SECURITY FIX: Always use the role from database, not localStorage
            // This prevents users from tampering with localStorage to elevate privileges
            const userWithValidatedRole = {
              ...customUser,
              role: roleData.role,
              accountStatus: roleData.accountStatus || accountStatus,
              username: roleData.username || customUser.username
            };
            
            // Update localStorage with validated data to keep it in sync
            localStorage.setItem('guardianwaves_custom_user', JSON.stringify(userWithValidatedRole));
            setUser(userWithValidatedRole);
            console.log('✅ Custom auth user restored and validated successfully');
          } catch (error) {
            console.error('❌ Error parsing stored custom user:', error);
            // Don't clear localStorage on parse error - might be recoverable
            // Only clear if it's a critical error
            try {
              const customUser = JSON.parse(storedUser);
              setUser(customUser); // Try to restore anyway
              console.log('⚠️ Restored user despite parse error - will verify on next check');
            } catch (parseError) {
              console.error('❌ Critical error - clearing stored user');
              localStorage.removeItem('guardianwaves_custom_user');
              setUser(null);
            }
          }
        } else {
          setUser(null);
          console.log('🔄 User signed out');
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email, password) => {
    try {
      setLoading(true);
      console.log('🔍 Attempting login for:', email);
      
      // First try custom auth for super admin
      console.log('🔍 Attempting custom auth first...');
      const customAuthResult = await customAuthService.login(email, password);
      console.log('📋 Custom auth result:', customAuthResult);
      
      if (customAuthResult.success) {
        console.log('✅ Custom Auth login successful');
        // Store custom auth user in localStorage for session persistence
        localStorage.setItem('guardianwaves_custom_user', JSON.stringify(customAuthResult.user));
        // Set the user state immediately for custom auth users
        setUser(customAuthResult.user);
        setLoading(false); // Make sure loading is false
        console.log('🔍 Custom auth user state set:', customAuthResult.user);
        return customAuthResult;
      }

      // If custom auth fails, try Firebase Auth
      try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        console.log('✅ Firebase Auth login successful');
        
        // Get user role and account status from Firestore
        const roleData = await getUserRole(userCredential.user.uid, userCredential.user.email);
        
        // Check if account is suspended or inactive BEFORE allowing login
        if (roleData.accountStatus && roleData.accountStatus !== 'active') {
          console.log('❌ Firebase Auth login blocked: Account is not active:', roleData.accountStatus);
          // Sign out the user immediately
          await signOut(auth);
          
          let errorMessage = 'Invalid email or password';
          if (roleData.accountStatus === 'suspended') {
            errorMessage = 'Your account has been suspended. Please contact an administrator.';
          } else if (roleData.accountStatus === 'inactive') {
            errorMessage = 'Your account has been deactivated. Please contact an administrator.';
          }
          
          return { success: false, error: errorMessage };
        }
        
        const userData = {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
          emailVerified: userCredential.user.emailVerified,
          role: roleData.role,
          username: roleData.username,
          accountStatus: roleData.accountStatus,
          displayName: userCredential.user.displayName
        };
        
        console.log('✅ Firebase Auth login successful:', userData.email);
        return { success: true, user: userData };
      } catch (firebaseError) {
        // If both fail, return Firebase error
        throw firebaseError;
      }
    } catch (error) {
      console.error('❌ Login error:', error);
      let errorMessage = 'Login failed. Please try again.';
      
      if (error.code === 'auth/user-not-found') {
        errorMessage = 'No account found with this email address.';
      } else if (error.code === 'auth/wrong-password') {
        errorMessage = 'Incorrect password.';
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Invalid email address.';
      } else if (error.code === 'auth/user-disabled') {
        errorMessage = 'This account has been disabled.';
      } else if (error.code === 'auth/too-many-requests') {
        errorMessage = 'Too many failed attempts. Please try again later.';
      }
      
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  };

  const register = async (email, password, username, idNumber = '') => {
    try {
      setLoading(true);
      
      // Check if email already exists in Firestore collections BEFORE creating Firebase Auth account
      console.log('🔍 Checking if email already exists:', email);
      const normalizedEmail = email.toLowerCase().trim();
      
      // Check in 'users' collection (admin accounts)
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const existingAdmin = usersSnapshot.docs.find(doc => {
        const dataEmail = doc.data().email;
        return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'client' collection
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      const existingClient = clientsSnapshot.docs.find(doc => {
        const dataEmail = doc.data().email;
        return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'super_admins' collection
      const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
      const existingSuperAdmin = superAdminsSnapshot.docs.find(doc => {
        const dataEmail = doc.data().email;
        return dataEmail && dataEmail.toLowerCase().trim() === normalizedEmail;
      });
      
      if (existingAdmin || existingClient || existingSuperAdmin) {
        console.log('❌ Registration failed: Email already exists in Firestore');
        return { 
          success: false, 
          error: 'This email address is already registered. Please use a different email or try logging in.' 
        };
      }
      
      console.log('✅ Email is available, proceeding with registration');
      
      // Create Firebase Auth user
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      
      console.log('🔍 Creating new client account (OTP verification required)...');
      
      // Create user document in Firestore 'client' collection with pending verification status
      const clientDoc = {
        username: username,
        email: email,
        role: 'client',
        idNumber: idNumber,
        accountStatus: 'pending-verification', // Require OTP verification before activation
        emailVerified: false, // OTP verification will set this to true
        otpVerified: false, // OTP verification required for new sign-up users
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
        createdBy: 'self-registration',
        firebaseUid: userCredential.user.uid
      };
      
      await setDoc(doc(db, 'client', userCredential.user.uid), clientDoc);
      console.log('✅ New client account created (OTP verification pending)');
      
      // Generate and send OTP code via email
      console.log('📧 Generating OTP for new sign-up user...');
      const otpResult = await otpService.generateAndStoreOTP(email.toLowerCase());
      
      if (!otpResult.success) {
        console.error('⚠️ OTP generation failed:', otpResult.error);
        // Continue anyway - OTP can be resent from verify-otp page
        // In dev mode, OTP might still be available
      } else {
        console.log('✅ OTP generated and stored successfully');
        if (process.env.NODE_ENV === 'development' && otpResult.otp) {
          console.log('🔐 DEV MODE: OTP code for testing:', otpResult.otp);
        }
      }
      
      const userData = {
        uid: userCredential.user.uid,
        email: userCredential.user.email,
        emailVerified: false, // Will be true after OTP verification
        otpVerified: false, // OTP verification required
        role: 'client',
        username: username,
        displayName: userCredential.user.displayName,
        accountStatus: 'pending-verification'
      };
      
      console.log('✅ Registration successful (OTP verification required):', userData.email);
      return { success: true, user: userData, requiresOTP: true };
    } catch (error) {
      console.error('❌ Registration error:', error);
      let errorMessage = 'Registration failed. Please try again.';
      
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = 'An account with this email already exists.';
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Invalid email address.';
      } else if (error.code === 'auth/weak-password') {
        errorMessage = 'Password is too weak. Please use a stronger password with uppercase, lowercase, numbers, and special characters.';
      }
      
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  };

  const googleLogin = async () => {
    try {
      setLoading(true);
      console.log('🔍 Starting Google login...');
      
      const result = await signInWithPopup(auth, googleProvider);
      console.log('🔍 Google popup successful, user:', result.user.email);
      
      // Get user role and account status from Firestore
      const roleData = await getUserRole(result.user.uid, result.user.email);
      console.log('🔍 Role data:', roleData);
      
      // Check if this is a new user (not found in Firestore)
      const isNewUser = roleData === null;
      
      if (isNewUser) {
        // New user - create account without OTP verification (Google already verifies email)
        console.log('🔍 Creating new client account for Google user (NO OTP verification required)...');
        const clientDoc = {
          username: result.user.displayName || result.user.email,
          email: result.user.email,
          role: 'client',
          accountStatus: 'active', // Google sign-in users don't need OTP - activate immediately
          emailVerified: true, // Google accounts are pre-verified
          otpVerified: true, // Skip OTP for Google sign-in users
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString(),
          createdBy: 'google-signin',
          firebaseUid: result.user.uid
        };
        
        await setDoc(doc(db, 'client', result.user.uid), clientDoc);
        console.log('✅ New client account created for Google user (activated immediately, NO OTP)');
        
        // Set user data with active status (no OTP required)
        const userData = {
          uid: result.user.uid,
          email: result.user.email,
          emailVerified: result.user.emailVerified,
          role: 'client',
          username: clientDoc.username,
          accountStatus: 'active',
          otpVerified: true,
          createdBy: 'google-signin', // Include createdBy in user object
          displayName: result.user.displayName,
          requiresOTP: false // Google sign-in users never need OTP
        };
        
        setUser(userData);
        setLoading(false);
        console.log('✅ Google login - user activated immediately (NO OTP required)');
        
        return { success: true, user: userData, requiresOTP: false };
      }
      
      // Existing user - check account status
      if (roleData.accountStatus && roleData.accountStatus !== 'active') {
        console.log('❌ Google login blocked: Account is not active:', roleData.accountStatus);
        // Sign out the user immediately
        await signOut(auth);
        
        let errorMessage = 'Your account is not active.';
        if (roleData.accountStatus === 'suspended') {
          errorMessage = 'Your account has been suspended. Please contact an administrator.';
        } else if (roleData.accountStatus === 'inactive') {
          errorMessage = 'Your account has been deactivated. Please contact an administrator.';
        }
        
        return { success: false, error: errorMessage };
      }
      
      // Fetch client data to get createdBy and determine if OTP is needed
      const clientSnapshot = await getDocs(collection(db, 'client'));
      const existingClient = clientSnapshot.docs.find(doc => 
        doc.data().email === result.user.email
      );
      
      let createdBy = null;
      let otpVerified = true; // Default to true for existing verified users
      let accountStatus = roleData.accountStatus || 'active';
      
      if (existingClient) {
        const clientData = existingClient.data();
        createdBy = clientData.createdBy;
        
        // CRITICAL: Google sign-in users never need OTP verification
        // Skip OTP check entirely if user was created via Google sign-in
        if (createdBy === 'google-signin') {
          console.log('✅ Existing Google sign-in user detected - skipping OTP verification');
          otpVerified = true;
          accountStatus = 'active'; // Ensure active status for Google users
          
          // Update Firestore to ensure correct status if needed
          if (clientData.accountStatus !== 'active' || clientData.otpVerified !== true) {
            console.log('🔄 Updating Google sign-in user status to active (no OTP required)');
            await updateDoc(doc(db, 'client', existingClient.id), {
              accountStatus: 'active',
              otpVerified: true,
              lastUpdated: new Date().toISOString()
            });
          }
        } else {
          // Manual sign-up users - check OTP status normally
          otpVerified = clientData.otpVerified !== false; // Only false if explicitly set to false
          
          // If user is pending verification, require OTP (only for manual sign-up)
          if (clientData.accountStatus === 'pending-verification' || clientData.otpVerified === false) {
            otpVerified = false;
            accountStatus = clientData.accountStatus || 'pending-verification';
          }
        }
      }
      
      // Handle admin users
      if (roleData.role === 'admin') {
        console.log('🔍 Google user is an admin, updating with Firebase UID...');
        // Update existing admin user with Firebase UID for future compatibility
        const adminUser = await getDocs(collection(db, 'users'));
        const adminDoc = adminUser.docs.find(doc => doc.data().email === result.user.email);
        if (adminDoc) {
          await setDoc(doc(db, 'users', adminDoc.id), {
            ...adminDoc.data(),
            firebaseUid: result.user.uid,
            lastUpdated: new Date().toISOString()
          }, { merge: true });
        }
      }
      
      const userData = {
        uid: result.user.uid,
        email: result.user.email,
        emailVerified: result.user.emailVerified,
        role: roleData.role,
        username: roleData.username,
        accountStatus: accountStatus,
        otpVerified: otpVerified,
        createdBy: createdBy, // Include createdBy in user object
        displayName: result.user.displayName
      };
      
      console.log('✅ Google login successful:', userData.email, 'Role:', userData.role, 'CreatedBy:', createdBy, 'OTP Verified:', otpVerified);
      
      // Set the user state
      setUser(userData);
      setLoading(false);
      console.log('🔍 Google login user state set:', userData);
      
      // CRITICAL: Google sign-in users never need OTP - return requiresOTP: false
      const requiresOTP = createdBy === 'google-signin' ? false : !otpVerified;
      
      return { 
        success: true, 
        user: userData, 
        requiresOTP: requiresOTP
      };
    } catch (error) {
      console.error('❌ Google login error:', error);
      let errorMessage = 'Google login failed. Please try again.';
      
      if (error.code === 'auth/popup-closed-by-user') {
        errorMessage = 'Login cancelled by user.';
      } else if (error.code === 'auth/popup-blocked') {
        errorMessage = 'Popup blocked by browser. Please allow popups and try again.';
      } else if (error.code === 'auth/cancelled-popup-request') {
        errorMessage = 'Login cancelled.';
      }
      
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      console.log('👋 Logging out user:', user?.email);
      
      // Clear custom auth user from localStorage
      localStorage.removeItem('guardianwaves_custom_user');
      
      // Sign out from Firebase Auth (this will trigger onAuthStateChanged)
      await signOut(auth);
      
      // Clear user state
      setUser(null);
    } catch (error) {
      console.error('❌ Logout error:', error);
      // Even if Firebase logout fails, clear the user state
      setUser(null);
    }
  };

  const refreshUser = async () => {
    // Try to refresh from Firebase Auth first
    if (auth.currentUser) {
      try {
        await auth.currentUser.reload();
        const firebaseUser = auth.currentUser;
        
        if (firebaseUser) {
          const roleData = await getUserRole(firebaseUser.uid, firebaseUser.email);
          
          if (!roleData) {
            console.warn('⚠️ Could not get role data during refresh');
            return;
          }
          
          // Fetch additional fields from Firestore for client users
          let otpVerified = false; // Default to false (must be explicitly verified)
          let accountStatus = roleData.accountStatus || 'active';
          let emailVerified = firebaseUser.emailVerified; // Default to Firebase Auth value
          let createdBy = null; // Track how user was created
          
          let photoURL = null;
          
          if (roleData.role === 'client') {
            try {
              const clientRef = doc(db, 'client', firebaseUser.uid);
              const clientDoc = await getDoc(clientRef);
              
              if (clientDoc.exists()) {
                const clientData = clientDoc.data();
                createdBy = clientData.createdBy; // Fetch createdBy from Firestore
                
                // CRITICAL: Google sign-in users never need OTP verification
                // If user was created via Google sign-in, skip OTP check
                if (createdBy === 'google-signin') {
                  console.log('✅ Google sign-in user detected in refreshUser - skipping OTP');
                  otpVerified = true; // Google sign-in users are auto-verified
                  accountStatus = 'active'; // Ensure active status
                } else {
                  // Manual sign-up users - check OTP status normally
                  otpVerified = clientData.otpVerified === true; // Only true if explicitly set to true
                }
                
                accountStatus = clientData.accountStatus || accountStatus;
                // OTP verification sets emailVerified in Firestore, so use that if available
                if (clientData.emailVerified !== undefined) {
                  emailVerified = clientData.emailVerified;
                }
                // Load photoURL from Firestore (client uses photoUrl - camelCase)
                photoURL = clientData.photoUrl || clientData.photoURL || null;
                
                console.log('🔍 Refresh - Client data from Firestore:', {
                  createdBy: createdBy,
                  otpVerified: clientData.otpVerified,
                  accountStatus: clientData.accountStatus,
                  emailVerified: clientData.emailVerified,
                  photoURL: photoURL
                });
              } else {
                console.warn('⚠️ Client document does not exist during refresh');
              }
            } catch (error) {
              console.warn('⚠️ Could not fetch client document:', error);
            }
          } else if (roleData.role !== 'client') {
            // For admin/other users, load photoURL from 'users' collection
            try {
              const userRef = doc(db, 'users', firebaseUser.uid);
              const userDoc = await getDoc(userRef);
              if (userDoc.exists()) {
                const userDocData = userDoc.data();
                photoURL = userDocData.photoURL || userDocData.photoUrl || null;
              }
            } catch (error) {
              console.warn('⚠️ Could not fetch user document for photoURL:', error);
            }
          }
          
          const userData = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            emailVerified: emailVerified, // Use Firestore value if available (from OTP verification)
            role: roleData.role,
            username: roleData.username,
            accountStatus: accountStatus,
            otpVerified: otpVerified,
            createdBy: createdBy, // Include createdBy to identify Google sign-in users
            displayName: firebaseUser.displayName,
            photoURL: photoURL // Include photoURL from Firestore
          };
          
          console.log('🔄 refreshUser - Setting new user state:', {
            email: userData.email,
            accountStatus: userData.accountStatus,
            otpVerified: userData.otpVerified,
            createdBy: userData.createdBy,
            emailVerified: userData.emailVerified,
            role: userData.role
          });
          
          setUser(userData);
          // Store in localStorage for persistence
          localStorage.setItem('guardianwaves_custom_user', JSON.stringify(userData));
          console.log('✅ User state refreshed and stored:', {
            email: userData.email,
            accountStatus: userData.accountStatus,
            otpVerified: userData.otpVerified,
            emailVerified: userData.emailVerified
          });
        }
      } catch (error) {
        console.error('❌ Error refreshing user:', error);
      }
    } else {
      // If no Firebase Auth user, try to refresh from localStorage and Firestore
      const storedUser = localStorage.getItem('guardianwaves_custom_user');
      if (storedUser) {
        try {
          const customUser = JSON.parse(storedUser);
          const roleData = await getUserRole(customUser.uid, customUser.email);
          
          if (roleData) {
            let otpVerified = false; // Default to false (must be explicitly verified)
            let accountStatus = roleData.accountStatus || 'active';
            let createdBy = null; // Track how user was created
            
            let photoURL = null;
            
            if (roleData.role === 'client') {
              try {
                const clientRef = doc(db, 'client', customUser.uid);
                const clientDoc = await getDoc(clientRef);
                
                if (clientDoc.exists()) {
                  const clientData = clientDoc.data();
                  createdBy = clientData.createdBy; // Fetch createdBy from Firestore
                  
                  // CRITICAL: Google sign-in users never need OTP verification
                  // If user was created via Google sign-in, skip OTP check
                  if (createdBy === 'google-signin') {
                    console.log('✅ Google sign-in user detected in refreshUser (localStorage) - skipping OTP');
                    otpVerified = true; // Google sign-in users are auto-verified
                    accountStatus = 'active'; // Ensure active status
                  } else {
                    // Manual sign-up users - check OTP status normally
                    otpVerified = clientData.otpVerified === true; // Only true if explicitly set to true
                  }
                  
                  accountStatus = clientData.accountStatus || accountStatus;
                  // Load photoURL from Firestore (client uses photoUrl - camelCase)
                  photoURL = clientData.photoUrl || clientData.photoURL || null;
                  
                  console.log('🔍 Refresh (localStorage) - Client data from Firestore:', {
                    createdBy: createdBy,
                    otpVerified: clientData.otpVerified,
                    accountStatus: clientData.accountStatus,
                    photoURL: photoURL
                  });
                }
              } catch (error) {
                console.warn('⚠️ Could not fetch client document during refresh:', error);
              }
            } else if (roleData.role !== 'client') {
              // For admin/other users, load photoURL from 'users' collection
              try {
                const userRef = doc(db, 'users', customUser.uid);
                const userDoc = await getDoc(userRef);
                if (userDoc.exists()) {
                  const userDocData = userDoc.data();
                  photoURL = userDocData.photoURL || userDocData.photoUrl || null;
                }
              } catch (error) {
                console.warn('⚠️ Could not fetch user document for photoURL:', error);
              }
            }
            
            const userData = {
              ...customUser,
              role: roleData.role,
              accountStatus: accountStatus,
              otpVerified: otpVerified,
              createdBy: createdBy, // Include createdBy to identify Google sign-in users
              photoURL: photoURL || customUser.photoURL || null
            };
            
            setUser(userData);
            localStorage.setItem('guardianwaves_custom_user', JSON.stringify(userData));
            console.log('✅ User state refreshed from Firestore:', {
              email: userData.email,
              accountStatus: userData.accountStatus,
              otpVerified: userData.otpVerified,
              createdBy: userData.createdBy
            });
          }
        } catch (error) {
          console.error('❌ Error refreshing user from localStorage:', error);
        }
      }
    }
  };

  const forgotPassword = async (email) => {
    try {
      setLoading(true);
      console.log('🔍 Requesting password reset code for:', email);
      
      const { passwordResetService } = await import('../services/passwordResetService');
      const result = await passwordResetService.generateAndSendResetCode(email);
      
      if (result.success) {
        console.log('✅ Password reset code sent successfully');
        // In development, log the code for testing
        if (process.env.NODE_ENV === 'development' && result.code) {
          console.log('🔐 DEV MODE: Password reset code:', result.code);
        }
      }
      
      return result;
    } catch (error) {
      console.error('❌ Forgot password error:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to send password reset code. Please try again.' 
      };
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email, code, newPassword) => {
    try {
      setLoading(true);
      console.log('🔍 Resetting password with code');
      
      const { passwordResetService } = await import('../services/passwordResetService');
      const result = await passwordResetService.resetPassword(email, code, newPassword);
      
      if (result.success) {
        console.log('✅ Password reset successful');
      }
      
      return result;
    } catch (error) {
      console.error('❌ Reset password error:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to reset password. Please try again.' 
      };
    } finally {
      setLoading(false);
    }
  };

  const value = {
    user,
    login,
    register,
    googleLogin,
    logout,
    refreshUser,
    forgotPassword,
    resetPassword,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
