import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  console.log('🔍 ProtectedRoute - user:', user, 'loading:', loading);

  if (loading) {
    console.log('🔍 ProtectedRoute - showing loading screen');
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    console.log('🔍 ProtectedRoute - no user, redirecting to login');
    return <Navigate to="/login" replace />;
  }

  // Check if user's account status is active (but allow pending-verification for OTP flow)
  if (user.accountStatus && user.accountStatus !== 'active' && user.accountStatus !== 'pending-verification') {
    console.log('🚫 ProtectedRoute - account is not active:', user.accountStatus);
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
    console.log('🔍 ProtectedRoute - OTP verification required for manual sign-up, redirecting to verify-otp');
    return <Navigate to="/verify-otp" replace />;
  }

  // Check if user's email is verified (only for Firebase Auth users, not custom auth users)
  // Skip email verification check if OTP is already verified (OTP serves as email verification)
  // Only check this if OTP is NOT verified to avoid conflicts
  if (user.uid && 
      !user.emailVerified && 
      user.uid.length > 20 && 
      user.otpVerified !== true && // Only require email verification if OTP is NOT verified
      user.accountStatus !== 'pending-verification') {
    console.log('🔍 ProtectedRoute - user email not verified, redirecting to verify-email');
    return <Navigate to="/verify-email" replace />;
  }

  console.log('🔍 ProtectedRoute - user authenticated, rendering children');
  return children;
}

export default ProtectedRoute; 