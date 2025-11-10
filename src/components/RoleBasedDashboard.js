import React, { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

const RoleBasedDashboard = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      // Route to appropriate dashboard based on user role
      switch (user.role) {
        case 'super_admin':
          navigate('/super-admin-dashboard', { replace: true });
          break;
          
        case 'admin':
        case 'administrator':
          navigate('/admin-dashboard', { replace: true });
          break;
        
        case 'client':
        case 'user':
          navigate('/client-dashboard', { replace: true });
          break;
        
        case 'officer':
        case 'coast guard officer':
          // For now, officers get the admin dashboard
          navigate('/admin-dashboard', { replace: true });
          break;
        
        default:
          console.warn(`Unknown user role: ${user.role}, defaulting to client dashboard`);
          navigate('/client-dashboard', { replace: true });
          break;
      }
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  // Show loading while redirecting
  return (
    <div className="dashboard-container">
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Redirecting to your dashboard...</p>
      </div>
    </div>
  );
};

export default RoleBasedDashboard;
