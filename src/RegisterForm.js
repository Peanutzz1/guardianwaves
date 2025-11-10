import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db, sendEmailVerification } from "./firebase";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import "./style.css";

// Remove admin from available roles
const roles = ["client", "officer"];

function RegisterForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "client", // Default to client
    idNumber: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const generateDocumentId = (name) => {
    // Remove spaces and special characters, convert to lowercase
    const cleanName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    // Add timestamp to ensure uniqueness
    const timestamp = new Date().getTime();
    return `${cleanName}_${timestamp}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    
    if (form.password.length < 6) {
      setError("Password should be at least 6 characters");
      return;
    }

    if (!form.email.match(/@gmail\.com$/)) {
      setError("Please use a Gmail address");
      return;
    }

    setLoading(true);

    try {
      // Create the user account
      console.log("Starting registration process...");
      console.log("Form data:", { ...form, password: "REDACTED" });
      
      const userCredential = await createUserWithEmailAndPassword(auth, form.email, form.password);
      const user = userCredential.user;
      console.log("Firebase Auth account created successfully. UID:", user.uid);

      // Update user profile with display name
      try {
        await updateProfile(user, {
          displayName: form.name
        });
        console.log("Profile display name updated successfully");
      } catch (profileError) {
        console.error("Error updating profile:", profileError);
        // Continue despite profile update error
      }

      // Store in Firestore
      try {
        console.log("Attempting to store data in Firestore...");
        const userData = {
          uid: user.uid,
          name: form.name,
          email: form.email,
          role: form.role,
          idNumber: form.idNumber,
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString()
        };
        
        console.log("User data to store:", userData);
        
        // Use user.uid as document ID for simplicity during testing
        const userDocRef = doc(db, "users", user.uid);
        await setDoc(userDocRef, userData);
        console.log("Firestore document created successfully at:", userDocRef.path);
      } catch (firestoreError) {
        console.error("Firestore error:", firestoreError);
        setError("Failed to save user data. Error: " + firestoreError.message);
        // Continue with email verification despite Firestore error
      }

      // Send verification email
      try {
        await sendEmailVerification(user);
        console.log("Verification email sent successfully");
      } catch (emailError) {
        console.error("Error sending verification email:", emailError);
        setError("Account created but failed to send verification email");
      }
      
      // Navigate to verification page
      navigate('/verify-email', { replace: true });
    } catch (err) {
      console.error("Registration error:", err);
      setError(getErrorMessage(err.code));
    } finally {
      setLoading(false);
    }
  };

  const getErrorMessage = (errorCode) => {
    switch (errorCode) {
      case 'auth/email-already-in-use':
        return 'This email is already registered.';
      case 'auth/invalid-email':
        return 'Invalid email address format.';
      case 'auth/operation-not-allowed':
        return 'Email/password registration is not enabled.';
      case 'auth/weak-password':
        return 'Password is too weak. Please use a stronger password.';
      case 'permission-denied':
        return 'Permission denied. Please check Firestore rules.';
      default:
        return `Registration error (${errorCode}). Please try again.`;
    }
  };

  return (
    <div className="register-page-container">
      <div className="fb-card-form">
        <div className="fb-card-inner">
          <h2 className="fb-card-title">Create New Account</h2>
          {error && <div className="error-message">{error}</div>}
          <form className="login-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className="form-input"
              placeholder="Complete Name"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              disabled={loading}
            />
            <input
              type="email"
              className="form-input"
              placeholder="Email (Gmail only)"
              name="email"
              value={form.email}
              onChange={handleChange}
              pattern="^[a-zA-Z0-9._%+-]+@gmail\.com$"
              required
              disabled={loading}
            />
            <select
              className="form-input"
              name="role"
              value={form.role}
              onChange={handleChange}
              required
              disabled={loading}
            >
              {roles.map((role) => (
                <option value={role} key={role}>
                  {role.charAt(0).toUpperCase() + role.slice(1)}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="form-input"
              placeholder="ID Number"
              name="idNumber"
              value={form.idNumber}
              onChange={handleChange}
              required
              disabled={loading}
            />
            <input
              type="password"
              className="form-input"
              placeholder="Password"
              name="password"
              value={form.password}
              onChange={handleChange}
              required
              disabled={loading}
            />
            <input
              type="password"
              className="form-input"
              placeholder="Confirm Password"
              name="confirmPassword"
              value={form.confirmPassword}
              onChange={handleChange}
              required
              disabled={loading}
            />
            
            <button 
              type="submit" 
              className="fb-login-btn"
              disabled={loading}
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>
            
            <button
              type="button"
              className="fb-back-login-btn"
              onClick={() => navigate('/')}
              disabled={loading}
            >
              Back to Login
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default RegisterForm; 