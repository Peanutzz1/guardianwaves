import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import '../styles/client-layout.css';

const ClientLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hoverTimeout, setHoverTimeout] = useState(null);

  const isActive = (path) => {
    return location.pathname === path;
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const handleNavClick = (item) => {
    if (item.path) {
      navigate(item.path);
    }
    // Close sidebar after navigation for cleaner UX
    setSidebarOpen(false);
  };

  // Handle menu button hover - open sidebar on hover
  const handleMenuHover = () => {
    // Only enable hover on larger screens (not mobile)
    if (window.innerWidth > 768) {
      setSidebarOpen(true);
    }
  };

  // Handle sidebar hover - keep it open while hovering
  const handleSidebarHover = () => {
    if (window.innerWidth > 768) {
      // Clear any pending close timeout
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
      }
      setSidebarOpen(true);
    }
  };

  // Handle leaving sidebar area - close after delay
  const handleSidebarLeave = () => {
    if (window.innerWidth > 768) {
      // Set a timeout to close the sidebar
      const timeout = setTimeout(() => {
        setSidebarOpen(false);
      }, 300); // 300ms delay before closing
      setHoverTimeout(timeout);
    }
  };

  // Close sidebar when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (sidebarOpen) {
        const sidebar = document.querySelector('.client-sidebar');
        const menuButton = document.querySelector('.menu-toggle-btn');
        if (sidebar && !sidebar.contains(event.target) && menuButton && !menuButton.contains(event.target)) {
          setSidebarOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [sidebarOpen]);

  // Cleanup hover timeout on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
      }
    };
  }, [hoverTimeout]);

  const navItems = [
    {
      path: '/client-dashboard',
      icon: 'fas fa-home',
      label: 'Dashboard'
    },
    {
      path: '/my-vessel',
      icon: 'fas fa-ship',
      label: 'My Vessel'
    },
    {
      path: '/request-vessel-access',
      icon: 'fas fa-hand-paper',
      label: 'Request Vessel Access'
    },
    {
      path: '/audit-logs',
      icon: 'fas fa-history',
      label: 'Activity Log'
    },
    {
      path: '/departure-log',
      icon: 'fas fa-clipboard-list',
      label: 'Departure Log'
    },
    {
      path: '/arrival-log',
      icon: 'fas fa-anchor',
      label: 'Arrival Log'
    },
    {
      path: '/client-archive-records',
      icon: 'fas fa-trash',
      label: 'Trash'
    }
  ];

  return (
    <div className="client-layout">
      {/* Overlay for mobile */}
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>}

      {/* Sidebar */}
      <div 
        className={`client-sidebar ${sidebarOpen ? 'open' : ''}`}
        onMouseEnter={handleSidebarHover}
        onMouseLeave={handleSidebarLeave}
      >
        <div className="client-sidebar-header">
          <img src="/cgssnagalogo.jpg" alt="CGSS NAGA Logo" className="client-sidebar-logo" />
          <h3>CGSS NAGA</h3>
        </div>
        
        <nav className="client-sidebar-nav">
          <ul>
            {navItems.map((item, index) => (
              <li
                key={item.path || item.label || index}
                className={`client-nav-item ${item.path && isActive(item.path) ? 'active' : ''}`}
                onClick={() => handleNavClick(item)}
                style={{ cursor: 'pointer' }}
              >
                <i className={item.icon}></i>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </nav>
        
        {/* Sidebar Footer with Logout */}
        <div className="client-sidebar-footer">
          <button className="client-logout-btn" onClick={handleLogout}>
            <i className="fas fa-sign-out-alt"></i>
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className={`client-main-content ${sidebarOpen ? 'sidebar-open' : ''}`}>
        {/* Menu Toggle Button */}
        <div className="menu-toggle-bar">
          <button 
            className="menu-toggle-btn" 
            onMouseEnter={handleMenuHover}
          >
            <i className="fas fa-bars"></i>
            <span>Menu</span>
          </button>
        </div>
        
        {children}
      </div>
    </div>
  );
};

export default ClientLayout;

