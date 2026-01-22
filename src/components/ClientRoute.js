import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';

/**
 * ClientRoute - Protects routes that require client role
 * Users must be authenticated AND have client role
 * Admins and super admins are NOT allowed to access client-specific routes
 */
function ClientRoute({ children }) {
  const { user, loading } = useAuth();

  // First check authentication
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Debug logging for role validation
  console.log('🔍 ClientRoute - User role:', user.role, 'Email:', user.email);

  // Check if user's account status is active (but allow pending-verification for OTP flow)
  if (user.accountStatus && user.accountStatus !== 'active' && user.accountStatus !== 'pending-verification') {
    console.log('🚫 ClientRoute - account is not active:', user.accountStatus);
    // Sign out the user
    signOut(auth).then(() => {
      localStorage.removeItem('guardianwaves_custom_user');
      console.log('🚫 User signed out due to inactive/suspended account');
    });
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Your account has been {user.accountStatus}. Redirecting to login...</p>
      </div>
    );
  }

  // PRIORITY: Check if OTP verification is required FIRST (only for manual sign-up users)
  // CRITICAL: Google sign-in users never need OTP verification
  // This must come before email verification check to prevent redirect to verify-email
  const isGoogleSignIn = user.createdBy === 'google-signin';
  if (user.role === 'client' && !isGoogleSignIn && (user.accountStatus === 'pending-verification' || user.otpVerified === false || user.otpVerified === undefined)) {
    console.log('🔍 ClientRoute - OTP verification required for manual sign-up, redirecting to verify-otp');
    return <Navigate to="/verify-otp" replace />;
  }

  // Check email verification for Firebase Auth users (only if OTP is already verified)
  if (user.uid && !user.emailVerified && user.uid.length > 20 && user.otpVerified !== false && user.accountStatus !== 'pending-verification') {
    return <Navigate to="/verify-email" replace />;
  }

  // Check if user has client role (NOT admin or super_admin)
  if (user.role !== 'client' && user.role !== 'user') {
    console.log('🚫 ClientRoute - unauthorized role:', user.role, '- redirecting to appropriate dashboard');
    // Redirect admin to admin dashboard, super admin to super admin dashboard
    if (user.role === 'admin' || user.role === 'administrator') {
      return <Navigate to="/admin-dashboard" replace />;
    } else if (user.role === 'super_admin') {
      return <Navigate to="/super-admin-dashboard" replace />;
    } else {
      // Unknown role, go to general dashboard
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
}

export default ClientRoute;

