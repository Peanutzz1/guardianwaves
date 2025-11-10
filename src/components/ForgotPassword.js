import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-toastify';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('email'); // 'email', 'code', 'reset'
  const [errorMessage, setErrorMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { forgotPassword, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Prevent rendering if we're on the wrong route (safety check)
  useEffect(() => {
    if (location.pathname !== '/forgot-password') {
      console.log('⚠️ ForgotPassword component on wrong route:', location.pathname);
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    // Clear previous errors
    setErrorMessage('');
    
    // Basic validation
    if (!email.trim()) {
      setErrorMessage('Email address is required');
      return;
    }
    
    if (!/\S+@\S+\.\S+/.test(email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }
    
    setLoading(true);
    
    try {
      const result = await forgotPassword(email);
      
      console.log('📋 Forgot password result:', result);
      console.log('📋 Result success:', result?.success);
      
      // Check if result is successful
      if (result && result.success === true) {
        console.log('✅ Code sent successfully - redirecting to reset password page');
        // Clear errors
        setErrorMessage('');
        // Store email in localStorage for the reset password page
        localStorage.setItem('password_reset_email', email);
        // Redirect to reset password page immediately
        toast.success(result.message || 'Password reset code sent successfully!');
        // Use replace to prevent back navigation to this page
        navigate('/reset-password', { replace: true });
      } else {
        const errorMsg = result?.error || 'Failed to send password reset email. Please try again.';
        console.error('❌ Failed to send code:', errorMsg);
        setErrorMessage(errorMsg);
        toast.error(errorMsg);
      }
    } catch (error) {
      console.error('💥 Forgot password error:', error);
      const errorMsg = 'An unexpected error occurred. Please try again.';
      setErrorMessage(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    // Clear previous errors
    setErrorMessage('');
    
    // Validation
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
        toast.success('Password reset successful! You can now login with your new password.');
        setTimeout(() => {
          navigate('/login');
        }, 2000);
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

  // Debug log to track step changes
  useEffect(() => {
    console.log('🔍 ForgotPassword component mounted/updated');
    console.log('🔍 ForgotPassword step:', step);
    console.log('🔍 Current URL:', window.location.pathname);
  }, [step]);
  
  useEffect(() => {
    console.log('🔍 ForgotPassword component mounted - URL:', window.location.pathname);
    
    // Cleanup function - reset state when component unmounts
    return () => {
      console.log('🔍 ForgotPassword component unmounting');
      // Reset step when unmounting
      setStep('email');
    };
  }, []);

  // Don't render if we're not on the forgot-password route
  if (location.pathname !== '/forgot-password') {
    console.log('⚠️ ForgotPassword: Not rendering - wrong route:', location.pathname);
    return null;
  }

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
            <p>
              {step === 'email' ? "Enter your email address and we'll send you a password reset code" :
               step === 'code' ? "Enter the 6-digit code sent to your email" :
               "Enter your new password to complete the reset"}
            </p>
          </div>

          <div className="features-preview">
            <div className="feature-item">
              <i className="fas fa-envelope"></i>
              <span>Secure Email Delivery</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-clock"></i>
              <span>10 Minutes Expiration</span>
            </div>
            <div className="feature-item">
              <i className="fas fa-shield-alt"></i>
              <span>6-Digit Reset Code</span>
            </div>
          </div>
        </div>
        
        <div className="gov-card-form">
          <div className="gov-card-header">
            <h2 className="gov-card-title">
              {step === 'email' ? 'Forgot Password' : step === 'code' ? 'Enter Reset Code' : 'Reset Password'}
            </h2>
            <p className="gov-card-subtitle">
              {step === 'email' ? 'Enter your email to receive a reset code' : 
               step === 'code' ? 'Enter the 6-digit code sent to your email' : 
               'Enter your new password'}
            </p>
          </div>
          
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

          {/* Debug: Show current step */}
          {process.env.NODE_ENV === 'development' && (
            <div style={{ fontSize: '10px', color: '#999', marginBottom: '10px', textAlign: 'center' }}>
              Debug: Current step = {step}
            </div>
          )}

          {step === 'email' && (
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
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmit(e);
                      }
                    }}
                    disabled={loading}
                    required
                  />
                </div>
              </div>

              <button 
                type="submit" 
                className="login-btn" 
                disabled={loading}
              >
                {loading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Sending...
                  </>
                ) : (
                  <>
                    <i className="fas fa-paper-plane"></i>
                    Send Reset Code
                  </>
                )}
              </button>
            </form>
          )}

          {step === 'code' && (
            <>
              <div className="success-message" style={{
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
                {process.env.NODE_ENV === 'development' && window.location.hostname === 'localhost' && (
                  <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#666', fontStyle: 'italic' }}>
                    Check the browser console for the reset code (dev mode only)
                  </p>
                )}
              </div>

              <form 
                className="login-form" 
                onSubmit={(e) => {
                  e.preventDefault();
                  if (code.length === 6) {
                    setStep('reset');
                    setErrorMessage('');
                  }
                }}
                noValidate
              >
                <div className="form-group">
                  <label>Reset Code</label>
                  <div className="input-wrapper">
                    <i className="fas fa-key"></i>
                    <input
                      type="text"
                      placeholder="Enter 6-digit code"
                      value={code}
                      onChange={(e) => {
                        // Only allow digits and limit to 6 characters
                        const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setCode(value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      disabled={loading}
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      style={{ textAlign: 'center', fontSize: '20px', letterSpacing: '8px', fontWeight: 'bold' }}
                    />
                  </div>
                  <p style={{ fontSize: '12px', color: '#666', marginTop: '5px', textAlign: 'center' }}>
                    Enter the 6-digit code sent to your email
                  </p>
                </div>

                <button 
                  type="submit" 
                  className="login-btn" 
                  disabled={loading || code.length !== 6}
                >
                  <i className="fas fa-arrow-right"></i>
                  Continue
                </button>

                <button 
                  type="button"
                  className="login-btn"
                  onClick={() => {
                    setStep('email');
                    setCode('');
                    setErrorMessage('');
                  }}
                  disabled={loading}
                  style={{ marginTop: '10px', background: 'linear-gradient(135deg, #666, #888)' }}
                >
                  <i className="fas fa-arrow-left"></i>
                  Change Email
                </button>
              </form>
            </>
          )}

          {step === 'reset' && (
            <form 
              className="login-form" 
              onSubmit={handleResetPassword}
              noValidate
            >
              <div className="form-group">
                <label>Email Address</label>
                <div className="input-wrapper">
                  <i className="fas fa-envelope"></i>
                  <input
                    type="email"
                    value={email}
                    disabled
                    style={{ backgroundColor: '#f5f5f5', cursor: 'not-allowed' }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Reset Code</label>
                <div className="input-wrapper">
                  <i className="fas fa-key"></i>
                  <input
                    type="text"
                    value={code}
                    disabled
                    style={{ backgroundColor: '#f5f5f5', cursor: 'not-allowed', textAlign: 'center', fontSize: '20px', letterSpacing: '8px', fontWeight: 'bold' }}
                  />
                </div>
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
                    disabled={loading}
                    required
                    minLength={6}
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
                    disabled={loading}
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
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
                    <i className={`fas ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>

              <button 
                type="submit" 
                className="login-btn" 
                disabled={loading}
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

              <button 
                type="button"
                className="login-btn"
                onClick={() => {
                  setStep('code');
                  setPassword('');
                  setConfirmPassword('');
                  setErrorMessage('');
                }}
                disabled={loading}
                style={{ marginTop: '10px', background: 'linear-gradient(135deg, #666, #888)' }}
              >
                <i className="fas fa-arrow-left"></i>
                Back to Code
              </button>
            </form>
          )}

          <div className="login-footer">
            <div className="signup-link">
              <p>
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

export default ForgotPassword;

