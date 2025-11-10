import React, { useState, useEffect } from 'react';
import { useAuth } from './contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';

// Global error state that persists across component remounts
let globalErrorMessage = '';
let globalErrorListeners = [];

const setGlobalError = (message) => {
  globalErrorMessage = message;
  globalErrorListeners.forEach(listener => listener(message));
};

const addErrorListener = (listener) => {
  globalErrorListeners.push(listener);
  return () => {
    globalErrorListeners = globalErrorListeners.filter(l => l !== listener);
  };
};

function LoginForm({ onRegisterClick = null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState(globalErrorMessage);
  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();

  // Listen to global error changes
  useEffect(() => {
    const removeListener = addErrorListener(setErrorMessage);
    return removeListener;
  }, []);

  const handleSubmit = async (e) => {
    console.log('🚫 Form submission prevented');
    
    // Always prevent default form submission behavior
    if (e && e.preventDefault) {
      e.preventDefault();
    }
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    
    // Prevent any form submission
    if (e && e.type === 'submit') {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
    
    // Clear any existing errors only when starting a new attempt
    setGlobalError('');
    
    // Basic validation
    if (!email.trim()) {
      setGlobalError('Email address is required');
      return false;
    }
    
    if (!password.trim()) {
      setGlobalError('Password is required');
      return false;
    }
    
    if (!/\S+@\S+\.\S+/.test(email)) {
      setGlobalError('Please enter a valid email address');
      return false;
    }
    
    console.log('✅ Validation passed, starting login...');
    setLoading(true);
    
    try {
      const result = await login(email, password);
      console.log('📋 Login result:', result);
      
      if (result.success) {
        console.log('✅ Login successful, navigating to dashboard');
        console.log('🔍 User data from login:', result.user);
        setGlobalError('');
        toast.success('Login successful!');
        
        // Wait a bit for the user state to be properly set
        setTimeout(() => {
          console.log('🔍 Navigating to dashboard after delay');
          navigate('/dashboard');
        }, 500);
        return true;
      } else {
        console.log('❌ Login failed, setting error message');
        const errorMsg = result.error || 'Login failed. Please try again.';
        setGlobalError(errorMsg);
        console.log('🔴 Error message set:', errorMsg);
        toast.error(errorMsg);
        return false;
      }
    } catch (error) {
      console.error('💥 Login error:', error);
      const errorMsg = 'An unexpected error occurred. Please try again.';
      setGlobalError(errorMsg);
      toast.error(errorMsg);
      return false;
    } finally {
      setLoading(false);
      console.log('🏁 Login process completed');
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setGlobalError('');
      
      const result = await googleLogin();
      
      if (result.success) {
        console.log('✅ Google login successful');
        console.log('🔍 User data from login:', result.user);
        setGlobalError('');
        
        // Check if OTP verification is required
        if (result.requiresOTP) {
          console.log('🔍 OTP verification required, navigating to verify-otp');
          toast.info('Please verify your account with the code sent to your email');
          setTimeout(() => {
            navigate('/verify-otp');
          }, 500);
        } else {
          console.log('✅ Google login successful, navigating to dashboard');
          toast.success('Google login successful!');
          // Wait a bit for the AuthContext to update the user state
          setTimeout(() => {
            console.log('🔍 Navigating to dashboard after delay');
            navigate('/dashboard');
          }, 1000);
        }
      } else {
        console.log('❌ Google login failed, setting error message');
        const errorMsg = result.error || 'Google login failed. Please try again.';
        setGlobalError(errorMsg);
        console.log('🔴 Error message set:', errorMsg);
        toast.error(errorMsg);
      }
    } catch (error) {
      console.error('💥 Google login error:', error);
      const errorMsg = 'An unexpected error occurred during Google login. Please try again.';
      setGlobalError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
      console.log('🏁 Google login process completed');
    }
  };

  return (
    <section className="fb-login-section">
      <div className="fb-login-content">
        <div className="fb-login-left">
          <div className="logo-section">
            <img src="/waveslogo.png" alt="Guardian Waves" className="logo" />
            <h1>Guardian Waves</h1>
          </div>
          
          <div className="tagline-section">
            <h2>Secure Maritime File Management</h2>
            <p>Exclusive access for Philippine Coast Guard personnel</p>
          </div>

          <div className="features-preview">
            <div className="feature-item">
              <i className="fas fa-shield-alt"></i>
              <span>Secure Document Storage</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-ship"></i>
              <span>Vessel Management</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-certificate"></i>
              <span>Certificate Tracking</span>
            </div>
          </div>

          <div className="access-info">
            <i className="fas fa-lock"></i>
            <span>Authorized Personnel Only</span>
          </div>
        </div>
        
        <div className="gov-card-form">
          <div className="gov-card-header">
            <h2 className="gov-card-title">Marine Personnel Portal</h2>
            <p className="gov-card-subtitle">Philippine Coast Guard File Management System</p>
            <div className="access-badge">
              <i className="fas fa-shield-alt"></i>
              <span>Exclusive Access</span>
            </div>
          </div>
          
          {/* ERROR DISPLAY - Only show when there's an error */}
          {errorMessage && (
            <div style={{ 
              backgroundColor: '#ffcdd2', 
              color: '#d32f2f', 
              padding: '12px', 
              borderRadius: '6px', 
              marginBottom: '15px',
              border: '2px solid #f44336',
              fontSize: '14px',
              fontWeight: 'bold',
              textAlign: 'center',
              minHeight: '40px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: 'shake 0.5s ease-in-out'
            }}>
              <i className="fas fa-exclamation-triangle" style={{ marginRight: '8px' }}></i>
              {errorMessage}
            </div>
          )}
          
          
          <form 
            className="login-form" 
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSubmit(e);
              return false;
            }}
            noValidate
          >
            <div className="form-group">
              <label>Email Address</label>
              <div className="input-wrapper">
                <i className="fas fa-envelope"></i>
                <input
                  type="email"
                  placeholder="Enter your official email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setGlobalError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                  disabled={loading}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Password</label>
              <div className="input-wrapper">
                <i className="fas fa-lock"></i>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setGlobalError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#666',
                    fontSize: '14px',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
            </div>

            <div className="form-options">
              <label className="remember-me">
                <input type="checkbox" />
                <span>Remember me</span>
              </label>
              <a 
                href="/forgot-password" 
                className="forgot-password"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/forgot-password');
                }}
              >
                Forgot Password?
              </a>
            </div>

            <button 
              type="button" 
              className="login-btn" 
              disabled={loading}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSubmit(e);
              }}
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  Authenticating...
                </>
              ) : (
                <>
                  <i className="fas fa-sign-in-alt"></i>
                  Access Portal
                </>
              )}
            </button>

            {/* Google Login Button */}
            <div className="google-login-container">
              <button 
                type="button" 
                className="gov-google-btn" 
                disabled={loading}
                onClick={handleGoogleLogin}
              >
                <img src="/googlelogo.jpeg" alt="Google" className="google-logo" />
                <span className="button-text">Continue with Google</span>
              </button>
            </div>
          </form>

          <div className="login-footer">
            <div className="security-notice">
              <i className="fas fa-info-circle"></i>
              <span>Authorized Personnel Only</span>
            </div>
            <div className="signup-link">
              <p>Don't have an account? <a href="/register" onClick={(e) => { e.preventDefault(); navigate('/register'); }}>Sign Up</a></p>
            </div>
            <p className="gov-official-note">Official Philippine Coast Guard Portal</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default LoginForm;