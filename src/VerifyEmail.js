import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { auth } from './firebase';
import './style.css';

function VerifyEmail() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [resendLoading, setResendLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const initializeVerification = async () => {
      try {
        // Check if user is logged in
        if (!user) {
          navigate('/login', { replace: true });
          return;
        }

        // Force refresh the user's verification status
        await auth.currentUser.reload();
        const refreshedUser = auth.currentUser;
        
        // Check if email is already verified
        if (refreshedUser.emailVerified) {
          setMessage('Email already verified! Redirecting...');
          setTimeout(() => {
            navigate('/dashboard', { replace: true });
          }, 2000);
        } else {
          setMessage('Please check your email and click the verification link to activate your account.');
        }
      } catch (error) {
        console.error('Error initializing verification:', error);
        setError('An error occurred while checking verification status');
      } finally {
        setLoading(false);
      }
    };

    initializeVerification();

    // Set up periodic checking for email verification
    const verificationInterval = setInterval(async () => {
      if (user && auth.currentUser) {
        try {
          await refreshUser();
          // Check the updated user state after refresh
          if (user.emailVerified) {
            setMessage('Email verified successfully! Redirecting...');
            clearInterval(verificationInterval);
            setTimeout(() => {
              navigate('/dashboard', { replace: true });
            }, 2000);
          }
        } catch (error) {
          console.error('Error checking verification status:', error);
        }
      }
    }, 3000); // Check every 3 seconds

    return () => clearInterval(verificationInterval);
  }, [navigate, user]);

  const checkEmailVerification = async () => {
    if (user) {
      try {
        // Refresh the user state in AuthContext
        await refreshUser();
        
        // Check the updated user state
        if (user.emailVerified) {
          setMessage('Email verified successfully! Redirecting...');
          setTimeout(() => {
            navigate('/dashboard', { replace: true });
          }, 2000);
        } else {
          setMessage('Email not yet verified. Please check your email and click the verification link.');
        }
      } catch (error) {
        console.error('Error checking email verification:', error);
        setError('Error checking verification status. Please try again.');
      }
    }
  };

  const resendVerificationEmail = async () => {
    if (!user) return;
    
    setResendLoading(true);
    setError('');
    
    try {
      await auth.currentUser.sendEmailVerification();
      setMessage('Verification email sent! Please check your inbox.');
    } catch (error) {
      console.error('Error resending verification email:', error);
      setError('Failed to resend verification email. Please try again.');
    } finally {
      setResendLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="login-page-container">
        <div className="fb-card-form">
          <div className="fb-card-inner">
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <div className="loading-spinner"></div>
              <p>Loading...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect to login
  }

  return (
    <div className="login-page-container">
      <div className="fb-card-form">
        <div className="fb-card-inner">
          <div className="register-header">
            <div className="register-icon">
              <i className="fas fa-envelope"></i>
            </div>
            <h2 className="fb-card-title">Verify Your Email</h2>
            <p className="register-subtitle">Please check your email and verify your account</p>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={{ 
              fontSize: '4rem', 
              color: '#0A4D68', 
              marginBottom: '1rem' 
            }}>
              📧
            </div>
            <p style={{ 
              fontSize: '1.1rem', 
              color: '#666', 
              marginBottom: '1rem',
              lineHeight: '1.5'
            }}>
              We've sent a verification email to:
            </p>
            <p style={{ 
              fontSize: '1.2rem', 
              fontWeight: 'bold', 
              color: '#0A4D68',
              marginBottom: '2rem'
            }}>
              {user.email}
            </p>
            <p style={{ 
              fontSize: '0.9rem', 
              color: '#888',
              marginBottom: '2rem'
            }}>
              Please check your inbox and click the verification link to activate your account.
            </p>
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

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <button
              onClick={checkEmailVerification}
              className="btn btn-primary"
              style={{
                padding: '0.75rem 1.5rem',
                borderRadius: '4px',
                border: 'none',
                background: '#0A4D68',
                color: 'white',
                cursor: 'pointer',
                fontSize: '1rem'
              }}
            >
              <i className="fas fa-sync-alt" style={{ marginRight: '0.5rem' }}></i>
              Check Verification
            </button>

            <button
              onClick={resendVerificationEmail}
              disabled={resendLoading}
              className="btn btn-secondary"
              style={{
                padding: '0.75rem 1.5rem',
                borderRadius: '4px',
                border: '1px solid #0A4D68',
                background: 'white',
                color: '#0A4D68',
                cursor: resendLoading ? 'not-allowed' : 'pointer',
                fontSize: '1rem',
                opacity: resendLoading ? 0.6 : 1
              }}
            >
              {resendLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin" style={{ marginRight: '0.5rem' }}></i>
                  Sending...
                </>
              ) : (
                <>
                  <i className="fas fa-paper-plane" style={{ marginRight: '0.5rem' }}></i>
                  Resend Email
                </>
              )}
            </button>
          </div>

          <div style={{ 
            textAlign: 'center', 
            marginTop: '2rem',
            paddingTop: '1rem',
            borderTop: '1px solid #eee'
          }}>
            <p style={{ fontSize: '0.9rem', color: '#888', marginBottom: '0.5rem' }}>
              Didn't receive the email?
            </p>
            <p style={{ fontSize: '0.8rem', color: '#aaa' }}>
              Check your spam folder or try resending the verification email.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default VerifyEmail;
