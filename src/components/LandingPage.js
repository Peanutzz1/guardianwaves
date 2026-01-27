import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "../style.css";
import "../styles/features.css";

const LandingPage = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navigate = useNavigate();

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  return (
    <div className="app-wrapper">
      {/* Modern Header with Responsive Navigation */}
      <header>
        <nav className="navbar">
          <a href="#" className="nav-logo">
            <img src="/pcg-logo.png.jpg" alt="Philippine Coast Guard" className="pcg-header-logo" onError={(e) => {
              // Fallback if logo doesn't exist - try alternative names
              if (e.target.src.includes('.png.jpg')) {
                e.target.src = '/pcg-logo.jpg';
              } else {
                e.target.style.display = 'none';
              }
            }} />
            <h2 className="logo-text">CGSS Naga Vessel Information System</h2>
          </a>
          <ul className={`nav-menu ${isMenuOpen ? 'active' : ''}`}>
            <li className="nav-item">
              <a href="#home" className="nav-link" onClick={() => setIsMenuOpen(false)}>
                <i className="fas fa-home"></i>
                Home
              </a>
            </li>
            <li className="nav-item">
              <a href="#about" className="nav-link" onClick={() => setIsMenuOpen(false)}>
                <i className="fas fa-info-circle"></i>
                About
              </a>
            </li>
            <li className="nav-item">
              <a href="#features" className="nav-link" onClick={() => setIsMenuOpen(false)}>
                <i className="fas fa-star"></i>
                Features
              </a>
            </li>
            <li className="nav-item">
              <a href="#gallery" className="nav-link" onClick={() => setIsMenuOpen(false)}>
                <i className="fas fa-images"></i>
                Gallery
              </a>
            </li>
            <li className="nav-item">
              <a href="#contact" className="nav-link" onClick={() => setIsMenuOpen(false)}>
                <i className="fas fa-envelope"></i>
                Contact
              </a>
            </li>
          </ul>
          <button 
            className={`menu-toggle ${isMenuOpen ? 'active' : ''}`} 
            onClick={toggleMenu}
            aria-label="Toggle menu"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="main-wrapper">
        {/* Home/Hero Section */}
        <section id="home" className="home-section">
          <div className="centered-hero">
            <h1 className="main-title">Secure Maritime File Management</h1>
            <p className="main-tagline">Exclusive access for Philippine Naga Coast Guard personnel</p>
            
            <div className="feature-blocks">
              <div className="feature-block">
                <i className="fas fa-shield-alt"></i>
                <span>Secure Document Storage</span>
              </div>
              <div className="feature-block">
                <i className="fas fa-ship"></i>
                <span>Vessel Management</span>
              </div>
              <div className="feature-block">
                <i className="fas fa-certificate"></i>
                <span>Certificate Tracking</span>
              </div>
            </div>

            <div className="auth-buttons">
              <button 
                className="auth-btn sign-in-btn" 
                onClick={() => navigate('/login')}
              >
                Sign In
              </button>
              <button 
                className="auth-btn sign-up-btn" 
                onClick={() => navigate('/register')}
              >
                Sign Up
              </button>
            </div>

            <div className="access-footer">
              <i className="fas fa-lock"></i>
              <span>Authorized Personnel Only</span>
            </div>
          </div>
        </section>

        {/* About section with modern layout */}
        <section id="about" className="about-section">
          <div className="section-content">
            <div className="about-image-wrapper">
              <img src="/cgssnagalogo.jpg" alt="CGSS Naga" className="about-image" onError={(e) => {
                e.target.style.display = 'none';
              }} />
            </div>
            <div className="about-details">
              <h2 className="section-title">About Us</h2>
              <p className="text">
                CGSS Naga Vessel Information System is a cutting-edge mobile and web-based file management system 
                designed to modernize the documentation process of maritime operations for the 
                Philippine Coast Guard and beyond. Our platform combines security, efficiency, 
                and ease of use to streamline maritime documentation.
              </p>
              <div className="social-link-list">
                <a href="#" className="social-link" aria-label="Facebook">
                  <i className="fa-brands fa-facebook"></i>
                </a>
                <a href="#" className="social-link" aria-label="Instagram">
                  <i className="fa-brands fa-instagram"></i>
                </a>
                <a href="#" className="social-link" aria-label="Twitter">
                  <i className="fa-brands fa-x-twitter"></i>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Features section with cards */}
        <section id="features" className="features-section">
          <div className="section-content">
            <h2 className="section-title">Our Features</h2>
            <div className="features-grid">
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/uploadlogo1.png" alt="Document Upload" className="feature-image" />
                </div>
                <h3 className="feature-title">Smart Document Upload</h3>
                <p className="feature-text">
                  Securely upload and store important maritime documents with advanced encryption
                  and automated organization.
                </p>
              </div>
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/uploadlogo.png" alt="Document Management" className="feature-image" />
                </div>
                <h3 className="feature-title">Intelligent Management</h3>
                <p className="feature-text">
                  Powerful search, smart categorization, and automated workflows for efficient
                  document handling.
                </p>
              </div>
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/cgssnagalogo.jpg" alt="CGSS NAGA" className="feature-image" />
                </div>
                <h3 className="feature-title">Instant Access</h3>
                <p className="feature-text">
                  Access your documents instantly from anywhere with our secure cloud infrastructure
                  and mobile optimization.
                </p>
              </div>
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/waveslogo2.jpg" alt="Collaboration" className="feature-image" />
                </div>
                <h3 className="feature-title">Seamless Collaboration</h3>
                <p className="feature-text">
                  Work together efficiently with role-based access control and real-time
                  collaboration tools.
                </p>
              </div>
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/waveslogo3.png" alt="Analytics" className="feature-image" />
                </div>
                <h3 className="feature-title">Smart Analytics</h3>
                <p className="feature-text">
                  Gain valuable insights with advanced analytics and comprehensive reporting
                  features.
                </p>
              </div>
              <div className="feature-item">
                <div className="feature-icon">
                  <img src="/waveslogo4.png" alt="Security" className="feature-image" />
                </div>
                <h3 className="feature-title">Military-Grade Security</h3>
                <p className="feature-text">
                  Enterprise-level security with encryption and compliance with maritime
                  security standards.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Gallery section with modern grid */}
        <section id="gallery" className="gallery-section">
          <div className="section-content">
            <h2 className="section-title">Gallery</h2>
            <div className="gallery-grid">
              <div className="gallery-item">
                <img src="/waveslogo2.jpg" alt="Maritime Operations" className="gallery-image" />
                <div className="gallery-item-content">
                  <h3 className="gallery-item-title">Maritime Operations</h3>
                  <p className="gallery-item-description">Streamlined documentation for efficient maritime operations</p>
                </div>
              </div>
              <div className="gallery-item">
                <img src="/waveslogo3.png" alt="Document Management" className="gallery-image" />
                <div className="gallery-item-content">
                  <h3 className="gallery-item-title">Smart Document Management</h3>
                  <p className="gallery-item-description">Intelligent organization and quick retrieval systems</p>
                </div>
              </div>
              <div className="gallery-item">
                <img src="/waveslogo4.png" alt="Security Features" className="gallery-image" />
                <div className="gallery-item-content">
                  <h3 className="gallery-item-title">Advanced Security</h3>
                  <p className="gallery-item-description">Military-grade protection for sensitive maritime data</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contact section with modern form */}
        <section id="contact" className="contact-section">
          <div className="section-content">
            <h2 className="section-title">Get in Touch</h2>
            <div className="contact-container">
              <div className="contact-info">
                <div className="info-item">
                  <i className="fa-solid fa-location-crosshairs"></i>
                  <p>Philippine Coast Guard Headquarters</p>
                </div>
                <div className="info-item">
                  <i className="fa-regular fa-envelope"></i>
                  <p>info@cgssnaga.ph</p>
                </div>
                <div className="info-item">
                  <i className="fa-solid fa-phone"></i>
                  <p>(+63) 123-4567</p>
                </div>
                <div className="info-item">
                  <i className="fa-regular fa-clock"></i>
                  <p>Monday - Friday: 8:00 AM - 5:00 PM</p>
                </div>
              </div>
              <form className="contact-form">
                <input 
                  type="text" 
                  placeholder="Your name" 
                  className="form-input" 
                  required 
                  aria-label="Your name"
                />
                <input 
                  type="email" 
                  placeholder="Your email" 
                  className="form-input" 
                  required 
                  aria-label="Your email"
                />
                <textarea 
                  placeholder="Your message" 
                  className="form-input" 
                  required 
                  aria-label="Your message"
                ></textarea>
                <button type="submit" className="submit-button">Send Message</button>
              </form>
            </div>
          </div>
        </section>

        {/* Modern Footer */}
        <footer className="footer">
          <div className="footer-content">
            <p className="copyright">© 2024 CGSS Naga Vessel Information System. All rights reserved.</p>
            <div className="social-links">
              <a href="#" className="social-link" aria-label="Facebook">
                <i className="fa-brands fa-facebook"></i>
              </a>
              <a href="#" className="social-link" aria-label="Instagram">
                <i className="fa-brands fa-instagram"></i>
              </a>
              <a href="#" className="social-link" aria-label="Twitter">
                <i className="fa-brands fa-x-twitter"></i>
              </a>
            </div>
            <div className="footer-links">
              <a href="#" className="footer-link">Privacy Policy</a>
              <span className="separator">•</span>
              <a href="#" className="footer-link">Terms of Service</a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default LandingPage; 