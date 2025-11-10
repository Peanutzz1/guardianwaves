import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-toastify';

function ResetPassword() {
  console.log('🚀 ResetPassword component is rendering!');
  console.log('🚀 Current URL should be /reset-password');
  
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Load email from localStorage if available (from forgot password page)
  useEffect(() => {
    console.log('🔍 ResetPassword component mounted');
    console.log('🔍 Current URL:', window.location.pathname);
    
    // Check if password reset was just successful
    const wasSuccessful = localStorage.getItem('password_reset_success') === 'true';
    if (wasSuccessful) {
      console.log('✅ Password reset successful - setting success state');
      setSuccess(true);
      // Don't redirect, let the success state handle it
      return;
    }
    
    // Don't redirect if we're already in success state (password was just reset)
    if (success) {
      console.log('✅ Password reset successful - skipping email check');
      return;
    }
    
    const savedEmail = localStorage.getItem('password_reset_email');
    if (savedEmail) {
      setEmail(savedEmail);
      console.log('📧 Loaded email from localStorage:', savedEmail);
    } else {
      console.log('⚠️ No email found in localStorage - user may need to request code first');
      // Only redirect if we're not in success state and not already on forgot-password
      if (location.pathname === '/reset-password' && !success) {
        console.log('⚠️ Redirecting to forgot-password page');
        navigate('/forgot-password', { replace: true });
      }
    }
  }, [navigate, success, location.pathname]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    // Clear previous errors
    setErrorMessage('');
    
    // Validation
    if (!email.trim()) {
      setErrorMessage('Email address is required');
      return;
    }
    
    if (!/\S+@\S+\.\S+/.test(email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }
    
    if (!code.trim()) {
      setErrorMessage('Reset code is required');
      return;
    }
    
    if (!/^\d{6}$/.test(code)) {
      setErrorMessage('Please enter a valid 6-digit code');
      return;
    }
    
    if (!password.trim()) {
      setErrorMessage('Password is required');
      return;
    }
    
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long');
      return;
    }
    
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match');
      return;
    }
    
    setLoading(true);
    
    try {
      const result = await resetPassword(email, code, password);
      
      if (result.success) {
        // Show success state FIRST
        setSuccess(true);
        setErrorMessage('');
        // Store success flag in localStorage to prevent redirect loop
        localStorage.setItem('password_reset_success', 'true');
        toast.success('Password reset successful! Redirecting to login...');
        // Clear stored email and success flag after redirect
        setTimeout(() => {
          localStorage.removeItem('password_reset_email');
          localStorage.removeItem('password_reset_success');
          navigate('/login', { replace: true });
        }, 3000);
      } else {
        setErrorMessage(result.error || 'Failed to reset password. Please try again.');
        toast.error(result.error || 'Failed to reset password.');
      }
    } catch (error) {
      console.error('💥 Reset password error:', error);
      const errorMsg = 'An unexpected error occurred. Please try again.';
      setErrorMessage(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  console.log('🔍 ResetPassword render - step:', { email, code: code ? '***' : 'empty', hasPassword: !!password, success });
  console.log('🔍 ResetPassword - Current route:', location.pathname);
  
  // Don't render if we're not on the reset-password route
  if (location.pathname !== '/reset-password' && !success) {
    console.log('⚠️ ResetPassword: Not rendering - wrong route:', location.pathname);
    return null;
  }
  
  // If we're in success state but on wrong route, still render success message briefly
  // This handles the case where redirect is happening but we want to show success
  
  return (
    <section className="fb-login-section">
      <div className="fb-login-content">
        <div className="fb-login-left">
          <div className="logo-section">
            <img src="/waveslogo.png" alt="Guardian Waves" className="logo" />
            <h1>Guardian Waves</h1>
          </div>
          
          <div className="tagline-section">
            <h2>Reset Your Password</h2>
            <p>Enter your email, reset code, and new password</p>
          </div>

          <div className="features-preview">
            <div className="feature-item">
              <i className="fas fa-key"></i>
              <span>6-Digit Reset Code</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-shield-alt"></i>
              <span>Secure Reset Process</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-check-circle"></i>
              <span>Instant Activation</span>
            </div>
          </div>
        </div>
        
        <div className="gov-card-form" style={{ border: '3px solid #0A4D68' }}>
          <div className="gov-card-header">
            <h2 className="gov-card-title" style={{ color: '#0A4D68', fontSize: '28px' }}>
              🔑 RESET PASSWORD
            </h2>
            <p className="gov-card-subtitle" style={{ fontSize: '16px', fontWeight: 'bold' }}>
              Enter your email, code, and new password
            </p>
          </div>
          
          {/* Success message if redirected from forgot password */}
          {email && localStorage.getItem('password_reset_email') && !success && (
            <div style={{
              backgroundColor: '#d4edda',
              color: '#155724',
              padding: '12px',
              borderRadius: '8px',
              marginBottom: '20px',
              border: '2px solid #c3e6cb',
              textAlign: 'center',
              fontSize: '14px'
            }}>
              <i className="fas fa-check-circle" style={{ marginRight: '8px' }}></i>
              <strong>Code sent to {email}</strong>
              <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#666' }}>
                Please check your email for the 6-digit reset code
              </p>
              {process.env.NODE_ENV === 'development' && (
                <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#666', fontStyle: 'italic' }}>
                  Check the browser console for the reset code (dev mode only)
                </p>
              )}
            </div>
          )}
          
          {/* Success message after password reset */}
          {success && (
            <div style={{
              backgroundColor: '#d4edda',
              color: '#155724',
              padding: '20px',
              borderRadius: '8px',
              marginBottom: '20px',
              border: '3px solid #28a745',
              textAlign: 'center',
              fontSize: '16px'
            }}>
              <i className="fas fa-check-circle" style={{ fontSize: '48px', marginBottom: '10px', color: '#28a745' }}></i>
              <h3 style={{ margin: '10px 0', color: '#155724' }}>✅ Password Reset Successful!</h3>
              <p style={{ margin: '10px 0', fontSize: '14px', color: '#666' }}>
                Your password has been successfully reset.
              </p>
              <p style={{ margin: '10px 0', fontSize: '14px', color: '#666' }}>
                You can now login with your new password.
              </p>
              <p style={{ margin: '15px 0 0', fontSize: '12px', color: '#999', fontStyle: 'italic' }}>
                Redirecting to login page in a few seconds...
              </p>
            </div>
          )}
          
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
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}>
              <i className="fas fa-exclamation-triangle"></i>
              {errorMessage}
            </div>
          )}
          
          {!success ? (
            <form 
              className="login-form" 
              onSubmit={handleSubmit}
              noValidate
            >
              <div className="form-group">
                <label>Email Address</label>
                <div className="input-wrapper">
                  <i className="fas fa-envelope"></i>
                  <input
                    type="email"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    disabled={loading || success}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Reset Code (6 digits)</label>
                <div className="input-wrapper">
                  <i className="fas fa-key"></i>
                  <input
                    type="text"
                    placeholder="000000"
                    value={code}
                    onChange={(e) => {
                      // Only allow digits and limit to 6 characters
                      const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setCode(value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    disabled={loading || success}
                    required
                    maxLength={6}
                    pattern="[0-9]{6}"
                    style={{ 
                      textAlign: 'center', 
                      fontSize: '24px', 
                      letterSpacing: '12px', 
                      fontWeight: 'bold',
                      fontFamily: 'monospace',
                      padding: '15px'
                    }}
                  />
                </div>
                <p style={{ fontSize: '12px', color: '#666', marginTop: '5px', textAlign: 'center' }}>
                  Enter the 6-digit code sent to your email
                </p>
              </div>

              <div className="form-group">
                <label>New Password</label>
                <div className="input-wrapper">
                  <i className="fas fa-lock"></i>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your new password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    disabled={loading || success}
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={loading || success}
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

              <div className="form-group">
                <label>Confirm Password</label>
                <div className="input-wrapper">
                  <i className="fas fa-lock"></i>
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm your new password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    disabled={loading || success}
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={loading || success}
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
                    <i className={`fas ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>

              <button 
                type="submit" 
                className="login-btn" 
                disabled={loading || success}
              >
                {loading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Resetting Password...
                  </>
                ) : (
                  <>
                    <i className="fas fa-key"></i>
                    Reset Password
                  </>
                )}
              </button>
            </form>
          ) : (
            <div style={{ textAlign: 'center', padding: '20px' }}>
              <p style={{ fontSize: '14px', color: '#666', marginTop: '10px' }}>
                Click below to go to login immediately
              </p>
              <button 
                onClick={() => navigate('/login', { replace: true })}
                className="login-btn"
                style={{ marginTop: '15px' }}
              >
                <i className="fas fa-sign-in-alt"></i>
                Go to Login
              </button>
            </div>
          )}

          <div className="login-footer">
            <div className="signup-link">
              <p>
                Don't have a code?{' '}
                <a 
                  href="/forgot-password" 
                  onClick={(e) => { 
                    e.preventDefault(); 
                    navigate('/forgot-password'); 
                  }}
                >
                  Request New Code
                </a>
              </p>
              <p style={{ marginTop: '10px' }}>
                Remember your password?{' '}
                <a 
                  href="/login" 
                  onClick={(e) => { 
                    e.preventDefault(); 
                    navigate('/login'); 
                  }}
                >
                  Back to Login
                </a>
              </p>
            </div>
            <p className="gov-official-note">Official Philippine Coast Guard Portal</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ResetPassword;
