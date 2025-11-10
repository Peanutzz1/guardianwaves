import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

/**
 * Navigate to the appropriate dashboard based on user role
 * @param {Function} navigate - React Router navigate function
 * @param {Object} user - Firebase user object (optional, will fetch if not provided)
 */
export const navigateToUserDashboard = async (navigate, user = null) => {
  try {
    let currentUser = user;
    
    // If no user provided, get current user from auth
    if (!currentUser) {
      currentUser = auth.currentUser;
    }
    
    if (!currentUser) {
      console.warn('No user found, redirecting to login');
      navigate('/login');
      return;
    }

    // Fetch user role from Firestore
    const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
    
    if (userDoc.exists()) {
      const userData = userDoc.data();
      const userRole = (userData.role || 'client').toLowerCase();
      
      // Navigate based on role
      switch (userRole) {
        case 'admin':
        case 'administrator':
          navigate('/admin-dashboard');
          break;
        
        case 'client':
        case 'user':
          navigate('/client-dashboard');
          break;
        
        case 'officer':
        case 'coast guard officer':
          navigate('/admin-dashboard');
          break;
        
        default:
          console.warn(`Unknown user role: ${userRole}, defaulting to client dashboard`);
          navigate('/client-dashboard');
          break;
      }
    } else {
      console.warn('User document not found, defaulting to client dashboard');
      navigate('/client-dashboard');
    }
  } catch (error) {
    console.error('Error navigating to dashboard:', error);
    // Fallback to client dashboard on error
    navigate('/client-dashboard');
  }
};

/**
 * Get the appropriate dashboard route for a user
 * @param {Object} user - Firebase user object
 * @returns {Promise<string>} - The dashboard route
 */
export const getUserDashboardRoute = async (user = null) => {
  try {
    let currentUser = user;
    
    if (!currentUser) {
      currentUser = auth.currentUser;
    }
    
    if (!currentUser) {
      return '/login';
    }

    const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
    
    if (userDoc.exists()) {
      const userData = userDoc.data();
      const userRole = (userData.role || 'client').toLowerCase();
      
      switch (userRole) {
        case 'admin':
        case 'administrator':
          return '/admin-dashboard';
        
        case 'client':
        case 'user':
          return '/client-dashboard';
        
        case 'officer':
        case 'coast guard officer':
          return '/admin-dashboard';
        
        default:
          return '/client-dashboard';
      }
    } else {
      return '/client-dashboard';
    }
  } catch (error) {
    console.error('Error getting user dashboard route:', error);
    return '/client-dashboard';
  }
};
