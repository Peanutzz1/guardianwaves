import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';

/**
 * SuperAdminRoute - Protects routes that require super_admin role
 * Users must be authenticated AND have super_admin role
 */
function SuperAdminRoute({ children }) {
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

  // Check if user's account status is active
  if (user.accountStatus && user.accountStatus !== 'active') {
    console.log('🚫 SuperAdminRoute - account is not active:', user.accountStatus);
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

  // Check email verification for Firebase Auth users
  if (user.uid && !user.emailVerified && user.uid.length > 20) {
    return <Navigate to="/verify-email" replace />;
  }

  // Check if user has super_admin role
  if (user.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default SuperAdminRoute;



