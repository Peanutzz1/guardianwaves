import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import { toast } from 'react-toastify';
import "./style.css";
import "./styles/enhanced-register.css";

function CustomRegisterForm() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Password strength checker
  const getPasswordStrength = (password) => {
    if (!password) return { strength: 0, label: '', color: '' };
    
    let score = 0;
    const checks = {
      length: password.length >= 8,
      lowercase: /(?=.*[a-z])/.test(password),
      uppercase: /(?=.*[A-Z])/.test(password),
      number: /(?=.*\d)/.test(password),
      special: /(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/.test(password)
    };
    
    score = Object.values(checks).filter(Boolean).length;
    
    if (score <= 2) return { strength: score, label: 'Weak', color: '#ff4757' };
    if (score <= 3) return { strength: score, label: 'Fair', color: '#ffa502' };
    if (score <= 4) return { strength: score, label: 'Good', color: '#2ed573' };
    return { strength: score, label: 'Strong', color: '#2ed573' };
  };

  const validateField = (name, value, allFormData = form) => {
    switch (name) {
      case 'firstName':
      case 'lastName':
        return value.trim() ? '' : 'This field is required';
      case 'email':
        if (!value) return 'Email is required';
        if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(value)) {
          return 'Please enter a valid Gmail address';
        }
        return '';
      case 'password':
        if (!value) return 'Password is required';
        if (value.length < 8) {
          return 'Password must be at least 8 characters';
        }
        if (!/(?=.*[a-z])/.test(value)) {
          return 'Password must contain at least one lowercase letter';
        }
        if (!/(?=.*[A-Z])/.test(value)) {
          return 'Password must contain at least one uppercase letter';
        }
        if (!/(?=.*\d)/.test(value)) {
          return 'Password must contain at least one number';
        }
        if (!/(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/.test(value)) {
          return 'Password must contain at least one special character';
        }
        return '';
      case 'confirmPassword':
        if (!value) return 'Please confirm your password';
        if (value !== allFormData.password) {
          return 'Passwords do not match';
        }
        return '';
      default:
        return '';
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    
    // Clear field errors when user starts typing (but don't validate yet)
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };


  const validateAllFields = () => {
    const errors = {};
    const fieldsToValidate = ['firstName', 'lastName', 'email', 'password', 'confirmPassword'];
    
    fieldsToValidate.forEach(fieldName => {
      const error = validateField(fieldName, form[fieldName]);
      if (error) {
        errors[fieldName] = error;
      }
    });

    // Don't set global error - let individual field errors handle validation
    setError('');
    
    return errors;
    };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Clear any previous errors when starting new submission
    setError("");
    
    // Validate all fields
    const validationErrors = validateAllFields();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setLoading(true);

    try {
      console.log("Starting registration process...");
      console.log("Form data:", { ...form, password: "REDACTED" });
      
      const fullName = `${form.firstName} ${form.lastName}`.trim();
      const result = await register(form.email, form.password, fullName);
      
      if (result.success) {
        console.log("Registration successful, OTP verification required");
        
        // Check if OTP verification is required (new users)
        if (result.requiresOTP) {
          console.log('🔍 OTP verification required, navigating to verify-otp');
          toast.info('Please verify your account with the code sent to your email');
          setTimeout(() => {
            navigate('/verify-otp', { replace: true });
          }, 500);
        } else {
          // Fallback to email verification (legacy users)
          console.log("Registration successful, verification email sent automatically");
          navigate('/verify-email', { replace: true });
        }
      } else {
        console.log("Registration failed:", result.error);
        
        // Handle specific error cases
        if (result.error && result.error.includes('email already exists')) {
          setError('This email address is already registered. Please use a different email or try logging in.');
        } else if (result.error && result.error.includes('email-already-in-use')) {
          setError('This email address is already registered. Please use a different email or try logging in.');
        } else if (result.error && result.error.includes('weak-password')) {
          setError('Password is too weak. Please use a stronger password with uppercase, lowercase, numbers, and special characters.');
        } else if (result.error && result.error.includes('invalid-email')) {
          setError('Please enter a valid email address.');
        } else {
          setError(result.error || 'Registration failed. Please try again.');
        }
      }
    } catch (err) {
      console.error("Registration error:", err);
      setError('Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="register-page-container">
      <div className="fb-card-form enhanced-register-form">
        <div className="fb-card-inner">
          <div className="register-header">
            <div className="register-icon">
              <i className="fas fa-user-plus"></i>
            </div>
            <h2 className="fb-card-title">Create New Account</h2>
            <p className="register-subtitle">Join GuardianWaves Maritime Management System</p>
          </div>
          
          {error && (
            <div className="error-message enhanced-error">
              <i className="fas fa-exclamation-triangle"></i>
              <span>{error}</span>
            </div>
          )}
          
          <form className="login-form enhanced-form" onSubmit={handleSubmit}>
            <div className="name-fields-container">
              <div className={`form-group ${fieldErrors.firstName ? 'has-error' : ''}`}>
                <label className="form-label">
                  <i className="fas fa-user"></i>
                  First Name <span className="required">*</span>
                </label>
                <input
                  type="text"
                  className="form-input enhanced-input"
                  placeholder="First Name"
                  name="firstName"
                  value={form.firstName}
                  onChange={handleChange}
                  disabled={loading}
                />
                {fieldErrors.firstName && (
                  <div className="field-error">
                    <i className="fas fa-exclamation-triangle"></i>
                    {fieldErrors.firstName}
                  </div>
                )}
              </div>

              <div className={`form-group ${fieldErrors.lastName ? 'has-error' : ''}`}>
                <label className="form-label">
                  <i className="fas fa-user"></i>
                  Last Name <span className="required">*</span>
                </label>
                <input
                  type="text"
                  className="form-input enhanced-input"
                  placeholder="Last Name"
                  name="lastName"
                  value={form.lastName}
                  onChange={handleChange}
                  disabled={loading}
                />
                {fieldErrors.lastName && (
                  <div className="field-error">
                    <i className="fas fa-exclamation-circle"></i>
                    {fieldErrors.lastName}
                  </div>
                )}
              </div>
            </div>

            <div className={`form-group ${fieldErrors.email ? 'has-error' : ''}`}>
                <label className="form-label">
                  <i className="fas fa-envelope"></i>
                  Email Address <span className="required">*</span>
                </label>
              <input
                type="email"
                className="form-input enhanced-input"
                placeholder="Email Address (Gmail only)"
                name="email"
                value={form.email}
                onChange={handleChange}
                disabled={loading}
              />
              {fieldErrors.email && (
                <div className="field-error">
                  <i className="fas fa-exclamation-circle"></i>
                  {fieldErrors.email}
                </div>
              )}
            </div>


            <div className={`form-group ${fieldErrors.password ? 'has-error' : ''}`}>
                <label className="form-label">
                  <i className="fas fa-lock"></i>
                  Password <span className="required">*</span>
                </label>
              <div className="password-input-container">
                <input
                  type={showPassword ? "text" : "password"}
                  className="form-input enhanced-input"
                  placeholder="Create a secure password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                >
                  <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
              {fieldErrors.password && (
                <div className="field-error">
                  <i className="fas fa-exclamation-circle"></i>
                  {fieldErrors.password}
                </div>
              )}
              
              {/* Password Strength Indicator */}
              {form.password && (
                <div className="password-strength-indicator">
                  <div className="strength-bar">
                    <div 
                      className="strength-fill" 
                      style={{ 
                        width: `${(getPasswordStrength(form.password).strength / 5) * 100}%`,
                        backgroundColor: getPasswordStrength(form.password).color
                      }}
                    ></div>
                  </div>
                  <div className="strength-label" style={{ color: getPasswordStrength(form.password).color }}>
                    {getPasswordStrength(form.password).label}
                  </div>
                </div>
              )}
              
              {/* Password Requirements */}
              <div className="password-requirements">
                <div className="requirement-title">Password Requirements</div>
                <div className="password-requirements-grid">
                  <div className={`requirement ${form.password && form.password.length >= 8 ? 'met' : ''}`}>
                    <i className={`fas ${form.password && form.password.length >= 8 ? 'fa-check-circle' : 'fa-circle'}`}></i>
                    <span>At least 8 characters</span>
                  </div>
                  <div className={`requirement ${form.password && /(?=.*[a-z])/.test(form.password) ? 'met' : ''}`}>
                    <i className={`fas ${form.password && /(?=.*[a-z])/.test(form.password) ? 'fa-check-circle' : 'fa-circle'}`}></i>
                    <span>One lowercase letter</span>
                  </div>
                  <div className={`requirement ${form.password && /(?=.*[A-Z])/.test(form.password) ? 'met' : ''}`}>
                    <i className={`fas ${form.password && /(?=.*[A-Z])/.test(form.password) ? 'fa-check-circle' : 'fa-circle'}`}></i>
                    <span>One uppercase letter</span>
                  </div>
                  <div className={`requirement ${form.password && /(?=.*\d)/.test(form.password) ? 'met' : ''}`}>
                    <i className={`fas ${form.password && /(?=.*\d)/.test(form.password) ? 'fa-check-circle' : 'fa-circle'}`}></i>
                    <span>One number</span>
                  </div>
                  <div className={`requirement ${form.password && /(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/.test(form.password) ? 'met' : ''}`}>
                    <i className={`fas ${form.password && /(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/.test(form.password) ? 'fa-check-circle' : 'fa-circle'}`}></i>
                    <span>One special character</span>
                  </div>
                </div>
              </div>
            </div>

            <div className={`form-group ${fieldErrors.confirmPassword ? 'has-error' : ''}`}>
                <label className="form-label">
                  <i className="fas fa-lock"></i>
                  Confirm Password <span className="required">*</span>
                </label>
              <div className="password-input-container">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  className="form-input enhanced-input"
                  placeholder="Confirm your password"
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  disabled={loading}
                >
                  <i className={`fas ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <div className="field-error">
                  <i className="fas fa-exclamation-circle"></i>
                  {fieldErrors.confirmPassword}
                </div>
              )}
            </div>

            <button 
              type="submit" 
              className="fb-login-btn enhanced-submit-btn"
              disabled={loading}
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  Processing...
                </>
              ) : (
                <>
                  <i className="fas fa-user-plus"></i>
                  Create Account
                </>
              )}
            </button>
            
            <div className="register-divider">
              <span>or</span>
            </div>
            
            <button
              type="button"
              className="fb-back-login-btn enhanced-back-btn"
              onClick={() => navigate('/login')}
              disabled={loading}
            >
              <i className="fas fa-arrow-left"></i>
              Back to Login
            </button>
          </form>

          <div className="register-footer">
            <div className="security-notice">
              <i className="fas fa-shield-alt"></i>
              <span>Your data is protected with enterprise-grade security</span>
            </div>
            <p className="gov-official-note">Official Philippine Coast Guard Portal</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CustomRegisterForm;
