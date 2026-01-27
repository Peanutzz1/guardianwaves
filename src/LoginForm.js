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
        
        // CRITICAL: Google sign-in users never need OTP verification
        // Check if user was created via Google sign-in to skip OTP entirely
        const isGoogleSignIn = result.user?.createdBy === 'google-signin';
        
        // Only check OTP for manual sign-up users (not Google sign-in)
        if (!isGoogleSignIn && result.requiresOTP) {
          console.log('🔍 OTP verification required for manual sign-up, navigating to verify-otp');
          toast.info('Please verify your account with the code sent to your email');
          setTimeout(() => {
            navigate('/verify-otp');
          }, 500);
        } else {
          console.log('✅ Google login successful, navigating to dashboard');
          if (isGoogleSignIn) {
            console.log('✅ Google sign-in user detected - skipping OTP verification');
          }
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
    <div className="simple-login-container">
      {/* Left Decorative Panel */}
      <div className="login-left-panel">
        <div className="left-panel-content">
          <div className="decorative-illustration">
            <div className="illustration-placeholder">
              <img src="/cgssnagalogo.jpg" alt="CGSS Naga" className="pcg-left-logo" onError={(e) => {
                // Fallback if logo doesn't exist
                e.target.style.display = 'none';
              }} />
            </div>
          </div>
          <div className="left-panel-text">
            <h2>CGSS Naga Vessel Information System</h2>
            <p>Streamlined vessel management and documentation for Philippine Coast Guard operations.</p>
          </div>
          <div className="pagination-dots">
            <span className="dot active"></span>
            <span className="dot"></span>
            <span className="dot"></span>
          </div>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="login-right-panel">
        <div className="login-form-wrapper">
          {/* Logo */}
          <div className="login-logo">
            <img src="/cgssnagalogo.jpg" alt="CGSS Naga" className="pcg-logo" onError={(e) => {
              // Fallback if logo doesn't exist
              e.target.style.display = 'none';
            }} />
          </div>

          {/* Welcome Message */}
          <h1 className="welcome-title">Welcome to CGSS Naga</h1>

          {/* ERROR DISPLAY */}
          {errorMessage && (
            <div className="error-message-simple">
              <i className="fas fa-exclamation-triangle"></i>
              {errorMessage}
            </div>
          )}

          {/* Login Form */}
          <form 
            className="simple-login-form" 
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSubmit(e);
              return false;
            }}
            noValidate
          >
            <div className="simple-form-group">
              <label htmlFor="email">Users name or Email</label>
              <input
                id="email"
                type="email"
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
                placeholder="Enter your email"
              />
            </div>

            <div className="simple-form-group">
              <label htmlFor="password">Password</label>
              <div className="password-input-wrapper">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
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
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="password-toggle-simple"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
            </div>

            <div className="forgot-password-link">
              <a 
                href="/forgot-password" 
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/forgot-password');
                }}
              >
                Forgot password?
              </a>
            </div>

            <button 
              type="button" 
              className="sign-in-btn" 
              disabled={loading}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSubmit(e);
              }}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>

            {/* Divider */}
            <div className="form-divider">
              <div className="divider-line"></div>
              <span className="divider-text">or</span>
              <div className="divider-line"></div>
            </div>

            {/* Google Login Button */}
            <button 
              type="button" 
              className="google-signin-btn" 
              disabled={loading}
              onClick={handleGoogleLogin}
            >
              <img src="/googlelogo.jpeg" alt="Google" className="google-icon" />
              <span>Sign in with Google</span>
            </button>

            {/* Sign Up Link */}
            <div className="signup-link-simple">
              <p>New user? <a href="/register" onClick={(e) => { e.preventDefault(); navigate('/register'); }}>Create Account</a></p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default LoginForm;