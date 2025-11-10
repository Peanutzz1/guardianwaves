import React, { useState } from 'react';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

function Navbar({ user }) {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <nav className="main-nav">
      <div className="nav-content">
        <div className="nav-left">
          <a href="/" className="nav-logo">
            <h2 className="logo-text">Guardian Waves</h2>
          </a>
        </div>

        <div className="nav-right">
          {user ? (
            <div className="profile-dropdown">
              <button 
                className="profile-trigger"
                onClick={() => setShowProfileMenu(!showProfileMenu)}
              >
                {user.photoURL ? (
                  <img 
                    src={user.photoURL} 
                    alt="Profile" 
                    className="profile-photo"
                  />
                ) : (
                  <div className="profile-initial">
                    {user.displayName?.charAt(0) || user.email?.charAt(0)}
                  </div>
                )}
                <span className="profile-name">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
                <i className={`fas fa-chevron-${showProfileMenu ? 'up' : 'down'}`}></i>
              </button>

              {showProfileMenu && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">
                    <div className="user-info">
                      <h3>{user.displayName || user.email?.split('@')[0]}</h3>
                      <p className="user-email">{user.email}</p>
                      <span className="user-role">Client</span>
                    </div>
                  </div>
                  <div className="dropdown-items">
                    <a href="/profile" className="dropdown-item">
                      <i className="fas fa-user"></i>
                      Edit Profile
                    </a>
                    <button onClick={handleSignOut} className="dropdown-item">
                      <i className="fas fa-sign-out-alt"></i>
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-buttons">
              <a href="/login" className="nav-button">Sign In</a>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar; 