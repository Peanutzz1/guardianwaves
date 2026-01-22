import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import '../../styles/admin-menu.css';

const ADMIN_NAV_ITEMS = [
  { path: '/admin-dashboard', icon: 'fas fa-home', label: 'Dashboard' },
  { path: '/admin/review', icon: 'fas fa-users-cog', label: 'Admin Review' },
  { path: '/vessels', icon: 'fas fa-ship', label: 'Vessel Information' },
  { path: '/vessel-accounts', icon: 'fas fa-users', label: 'Client Accounts' },
  { path: '/admin/shipping-companies', icon: 'fas fa-building', label: 'Shipping Company' },
  { path: '/admin/vessel-access', icon: 'fas fa-hand-paper', label: 'Vessel Access' },
  { path: '/admin/departure-log', icon: 'fas fa-anchor', label: 'Departure Log' },
  { path: '/system-logs', icon: 'fas fa-history', label: 'System Logs' },
  { path: '/audit-logs', icon: 'fas fa-clipboard-list', label: 'Audit Logs' },
  { path: '/admin/analytics', icon: 'fas fa-chart-bar', label: 'Analytics' }
];

const AdminMenu = ({ variant = 'default' }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [hoverTimeout, setHoverTimeout] = useState(null);

  const toggleMenu = () => {
    setMenuOpen(prev => !prev);
  };

  const handleMenuHover = () => {
    if (window.innerWidth > 768) {
      setMenuOpen(true);
    }
  };

  const handleSidebarHover = () => {
    if (window.innerWidth > 768) {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
        setHoverTimeout(null);
      }
      setMenuOpen(true);
    }
  };

  const handleSidebarLeave = () => {
    if (window.innerWidth > 768) {
      const timeout = setTimeout(() => {
        setMenuOpen(false);
      }, 300);
      setHoverTimeout(timeout);
    }
  };

  const closeMenu = () => {
    setMenuOpen(false);
  };

  const handleNavClick = (path) => {
    navigate(path);
    closeMenu();
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!menuOpen) return;

      const sidebar = document.querySelector('.admin-sidebar');
      const toggleBtn = document.querySelector('.admin-menu-toggle-btn');

      if (sidebar && toggleBtn && !sidebar.contains(event.target) && !toggleBtn.contains(event.target)) {
        closeMenu();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
      }
    };
  }, [hoverTimeout]);

  useEffect(() => {
    closeMenu();
  }, [location.pathname]);

  const isActive = (path) => location.pathname === path;

  const toggleBarClasses = [
    'admin-menu-toggle-bar',
    variant === 'inline' ? 'admin-menu-toggle-bar--inline' : ''
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      {menuOpen && <div className="admin-sidebar-overlay" onClick={closeMenu} />}

      <aside
        className={`admin-sidebar ${menuOpen ? 'open' : ''}`}
        onMouseEnter={handleSidebarHover}
        onMouseLeave={handleSidebarLeave}
      >
        <div className="admin-sidebar-header">
          <img src="/waveslogo.png" alt="Guardian Waves Logo" className="admin-sidebar-logo" />
          <h3>Guardian Waves</h3>
          <button className="admin-sidebar-close-btn" onClick={toggleMenu} aria-label="Close menu">
            <i className="fas fa-times" />
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          <ul>
            {ADMIN_NAV_ITEMS.map(item => (
              <li
                key={item.path}
                className={`admin-nav-item ${isActive(item.path) ? 'active' : ''}`}
                onClick={() => handleNavClick(item.path)}
                style={{ cursor: 'pointer' }}
              >
                <i className={item.icon} />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className={toggleBarClasses}>
        <button
          className="admin-menu-toggle-btn"
          onClick={toggleMenu}
          onMouseEnter={handleMenuHover}
          aria-label={menuOpen ? 'Close admin menu' : 'Open admin menu'}
        >
          <i className={`fas ${menuOpen ? 'fa-times' : 'fa-bars'}`} />
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </div>
    </>
  );
};

export default AdminMenu;


