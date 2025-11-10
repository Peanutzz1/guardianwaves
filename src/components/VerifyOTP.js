import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { otpService } from '../services/otpService';
import { db, auth } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import '../style.css';

function VerifyOTP() {
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const inputRefs = useRef([]);
  const hasSentOTP = useRef(false); // Track if OTP has been sent

  useEffect(() => {
    // Give time for user state to load before redirecting
    if (!user) {
      console.log('⚠️ VerifyOTP: No user found, waiting for user state to load...');
      const redirectTimer = setTimeout(() => {
        // Double check user is still null before redirecting
        const currentUser = JSON.parse(localStorage.getItem('guardianwaves_custom_user') || 'null');
        if (!currentUser) {
          console.log('⚠️ VerifyOTP: Still no user after 2 seconds, redirecting');
          navigate('/login', { replace: true });
        } else {
          console.log('⚠️ VerifyOTP: Found user in localStorage, waiting for AuthContext to load');
        }
      }, 3000); // Wait 3 seconds for user state to load
      return () => clearTimeout(redirectTimer);
    }

    // Auto-send OTP when component mounts (only once per mount)
    if (!hasSentOTP.current && user.email) {
      hasSentOTP.current = true;
      console.log('📧 Auto-sending OTP for:', user.email);
      sendOTP();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]); // Only depend on user email to prevent re-sending

  useEffect(() => {
    // Auto-focus first input on mount
    if (inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, []);

  // Cooldown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  const sendOTP = async () => {
    if (!user || !user.email) {
      console.warn('⚠️ Cannot send OTP: No user or email');
      return;
    }
    
    setResendLoading(true);
    setError('');
    setMessage('');
    
    try {
      console.log('📧 Starting OTP generation for:', user.email);
      const result = await otpService.generateAndStoreOTP(user.email);
      
      console.log('📧 OTP Service Result:', result);
      
      if (result.success) {
        setMessage(`Verification code sent to ${user.email}. Please check your email.`);
        setCooldown(60); // 60 second cooldown
        
        // In development, show the OTP in console for testing
        if (process.env.NODE_ENV === 'development' && result.otp) {
          console.log('🔐 DEV MODE: OTP Code:', result.otp);
          console.log('💡 Copy this code above to verify your account');
        }
      } else {
        // Show specific error message
        const errorMsg = result.error || 'Failed to send verification code. Please try again.';
        console.error('❌ OTP generation failed:', errorMsg);
        
        // In development, if OTP is available, don't treat as complete failure
        // User can still verify with the displayed OTP
        if (process.env.NODE_ENV === 'development' && result.otp) {
          console.log('🔐 DEV MODE: Email failed but OTP available for testing:', result.otp);
          console.log('💡 You can use this code to verify even though email failed');
          // Show warning but don't block the user - clear error so OTP input is enabled
          setMessage(`⚠️ Email failed, but you can test with code: ${result.otp}`);
          setError(''); // Clear error so user can proceed to verify
        } else {
          // Production or no OTP: show error but don't prevent user from trying again
          setError(errorMsg);
          // Even in production, if OTP was stored, user might be able to verify
          // (though they won't see the code)
        }
      }
    } catch (error) {
      console.error('❌ Error sending OTP:', error);
      console.error('❌ Error details:', error);
      setError(`Failed to send verification code: ${error.message || 'Unknown error'}`);
      
      // Don't redirect on error - let user try again
    } finally {
      setResendLoading(false);
    }
  };

  const handleInputChange = (index, value) => {
    if (!/^\d*$/.test(value)) return; // Only allow digits
    
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1); // Only take last character
    setOtp(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').slice(0, 6);
    if (/^\d{6}$/.test(pastedData)) {
      const newOtp = pastedData.split('');
      setOtp([...newOtp, ...Array(6 - newOtp.length).fill('')]);
      // Focus last input
      if (pastedData.length === 6) {
        inputRefs.current[5]?.focus();
      } else {
        inputRefs.current[pastedData.length]?.focus();
      }
    }
  };

  const handleVerify = async () => {
    const code = otp.join('');
    
    if (code.length !== 6) {
      setError('Please enter the complete 6-digit code.');
      return;
    }

    if (!user || !user.email) {
      setError('User not found. Please log in again.');
      navigate('/login');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      // Verify OTP
      const verifyResult = await otpService.verifyOTP(user.email, code);

      if (verifyResult.success) {
        console.log('✅ OTP verified successfully, updating user status...');
        
        // Update user document in Firestore
        const userRef = doc(db, 'client', user.uid);
        await updateDoc(userRef, {
          otpVerified: true,
          emailVerified: true, // OTP verification serves as email verification
          accountStatus: 'active',
          otpVerifiedAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString()
        });

        // Also update Firebase Auth emailVerified status if user is authenticated
        try {
          if (auth.currentUser && !auth.currentUser.emailVerified) {
            console.log('📧 Updating Firebase Auth emailVerified status...');
            // Note: We can't directly set emailVerified, but we'll mark it in Firestore
            // The emailVerified check will use Firestore value instead
          }
        } catch (authError) {
          console.warn('⚠️ Could not update Firebase Auth status:', authError);
          // Continue anyway - Firestore update is sufficient
        }

        // Delete OTP after successful verification
        await otpService.deleteOTP(user.email);

        // Refresh user data to get updated status
        console.log('🔄 Refreshing user data...');
        await refreshUser();

        setMessage('Verification successful! Redirecting to dashboard...');
        
        // Give time for state to update before redirect
        setTimeout(() => {
          console.log('🚀 Redirecting to dashboard...');
          navigate('/client-dashboard', { replace: true });
        }, 1500);
      } else {
        setError(verifyResult.error || 'Invalid verification code. Please try again.');
        // Clear OTP on error
        setOtp(['', '', '', '', '', '']);
        inputRefs.current[0]?.focus();
      }
    } catch (error) {
      console.error('Error verifying OTP:', error);
      setError('Failed to verify code. Please try again.');
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (cancelLoading) return;
    try {
      setCancelLoading(true);
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('❌ Error during cancel/logout:', err);
      setError('Failed to cancel verification. Please try again.');
    } finally {
      setCancelLoading(false);
    }
  };

  // Don't render null immediately - wait for user state to load
  // The useEffect will handle redirect after a delay
  if (!user) {
    console.log('⚠️ VerifyOTP: No user found yet, showing loading...');
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading verification page...</p>
      </div>
    );
  }

  // Debug: Log user state
  console.log('🔍 VerifyOTP - User state:', {
    email: user.email,
    accountStatus: user.accountStatus,
    otpVerified: user.otpVerified,
    role: user.role
  });

  return (
    <section className="fb-login-section">
      <div className="fb-login-content">
        {/* Left Panel - Branding */}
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
        
        {/* Right Panel - OTP Verification Form */}
        <div className="gov-card-form">
          <div className="gov-card-header">
            <h2 className="gov-card-title">Verify Your Account</h2>
            <p className="gov-card-subtitle">Enter the verification code sent to your email</p>
            <div className="access-badge">
              <i className="fas fa-shield-alt"></i>
              <span>Account Verification</span>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{
              display: 'inline-block',
              padding: '1rem 1.5rem',
              background: '#f0f8ff',
              borderRadius: '8px',
              marginBottom: '1rem'
            }}>
              <i className="fas fa-envelope" style={{ 
                fontSize: '2rem', 
                color: '#0A4D68',
                marginBottom: '0.5rem',
                display: 'block'
              }}></i>
              <p style={{ 
                fontSize: '0.9rem', 
                color: '#666', 
                marginBottom: '0.5rem',
                lineHeight: '1.5'
              }}>
                Verification code sent to:
              </p>
              <p style={{ 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: '#0A4D68',
                wordBreak: 'break-word'
              }}>
                {user.email}
              </p>
            </div>
          </div>

          {message && (
            <div style={{
              background: '#d4edda',
              color: '#155724',
              padding: '1rem',
              borderRadius: '4px',
              marginBottom: '1rem',
              textAlign: 'center'
            }}>
              {message}
            </div>
          )}

          {error && (
            <div style={{
              background: '#f8d7da',
              color: '#721c24',
              padding: '1rem',
              borderRadius: '4px',
              marginBottom: '1rem',
              textAlign: 'center'
            }}>
              {error}
            </div>
          )}

          {/* OTP Input Fields */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '0.75rem',
            marginBottom: '2rem'
          }}>
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={el => inputRefs.current[index] = el}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleInputChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={index === 0 ? handlePaste : undefined}
                style={{
                  width: '55px',
                  height: '65px',
                  fontSize: '1.8rem',
                  textAlign: 'center',
                  border: '2px solid #ddd',
                  borderRadius: '8px',
                  outline: 'none',
                  transition: 'all 0.2s',
                  fontWeight: 'bold',
                  color: '#0A4D68',
                  background: '#fff'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#0A4D68';
                  e.target.style.boxShadow = '0 0 0 3px rgba(10, 77, 104, 0.15)';
                  e.target.style.transform = 'scale(1.05)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ddd';
                  e.target.style.boxShadow = 'none';
                  e.target.style.transform = 'scale(1)';
                }}
              />
            ))}
          </div>

          {/* Verify Button */}
          <button
            type="button"
            onClick={handleVerify}
            disabled={loading || otp.join('').length !== 6}
            className="gov-access-btn"
            style={{
              width: '100%',
              padding: '0.875rem',
              borderRadius: '6px',
              border: 'none',
              background: otp.join('').length === 6 ? '#0A4D68' : '#ccc',
              color: 'white',
              cursor: otp.join('').length === 6 && !loading ? 'pointer' : 'not-allowed',
              fontSize: '1rem',
              fontWeight: '600',
              marginBottom: '1rem',
              opacity: loading ? 0.7 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              transition: 'all 0.3s'
            }}
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify Code</span>
                <i className="fas fa-arrow-right"></i>
              </>
            )}
          </button>

          {/* Cancel Button */}
          <button
            type="button"
            onClick={handleCancel}
            disabled={loading || cancelLoading}
            style={{
              width: '100%',
              padding: '0.75rem',
              borderRadius: '6px',
              border: '1px solid #ccc',
              background: '#fff',
              color: '#666',
              cursor: loading || cancelLoading ? 'not-allowed' : 'pointer',
              fontSize: '0.95rem',
              fontWeight: '500',
              marginBottom: '1.25rem',
              transition: 'all 0.2s',
              opacity: cancelLoading ? 0.7 : 1
            }}
            onMouseEnter={(e) => {
              if (!loading && !cancelLoading) {
                e.target.style.borderColor = '#0A4D68';
                e.target.style.color = '#0A4D68';
              }
            }}
            onMouseLeave={(e) => {
              e.target.style.borderColor = '#ccc';
              e.target.style.color = '#666';
            }}
          >
            {cancelLoading ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                <span>Returning to login...</span>
              </>
            ) : (
              'Cancel and return to login'
            )}
          </button>

          {/* Resend Code Section */}
          <div style={{ 
            textAlign: 'center', 
            paddingTop: '1rem',
            borderTop: '1px solid #eee'
          }}>
            <p style={{ 
              fontSize: '0.875rem', 
              color: '#666', 
              marginBottom: '0.75rem' 
            }}>
              Didn't receive the code?
            </p>
            <button
              type="button"
              onClick={sendOTP}
              disabled={resendLoading || cooldown > 0}
              style={{
                padding: '0.625rem 1.25rem',
                borderRadius: '6px',
                border: '1px solid #0A4D68',
                background: 'transparent',
                color: '#0A4D68',
                cursor: cooldown > 0 || resendLoading ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: '500',
                opacity: cooldown > 0 || resendLoading ? 0.6 : 1,
                transition: 'all 0.2s',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
              onMouseEnter={(e) => {
                if (!cooldown && !resendLoading) {
                  e.target.style.background = '#f0f8ff';
                }
              }}
              onMouseLeave={(e) => {
                e.target.style.background = 'transparent';
              }}
            >
              {cooldown > 0 ? (
                <>
                  <i className="fas fa-clock"></i>
                  <span>Resend code in {cooldown}s</span>
                </>
              ) : resendLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <i className="fas fa-redo"></i>
                  <span>Resend Code</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default VerifyOTP;

