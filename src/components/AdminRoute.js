import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import ProtectedRoute from './ProtectedRoute';

/**
 * AdminRoute - Protects routes that require admin role
 * Users must be authenticated AND have admin role
 */
function AdminRoute({ children }) {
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
  console.log('🔍 AdminRoute - User role:', user.role, 'Email:', user.email);

  // Check if user's account status is active
  if (user.accountStatus && user.accountStatus !== 'active') {
    console.log('🚫 AdminRoute - account is not active:', user.accountStatus);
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

  // Check if user has admin or super_admin role
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    console.log('🚫 AdminRoute - unauthorized role:', user.role);
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default AdminRoute;



