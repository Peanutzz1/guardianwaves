import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';

const roles = ["client", "officer"];

function CompleteGoogleSignup() {
  const [user] = useAuthState(auth);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    role: 'client',
    idNumber: ''
  });

  useEffect(() => {
    if (user?.displayName) {
      setForm(prev => ({ ...prev, name: user.displayName }));
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Update Firestore document
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        name: form.name,
        email: user.email,
        role: form.role,
        idNumber: form.idNumber,
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      });

      // Update display name if different from Google name
      if (form.name !== user.displayName) {
        await updateProfile(user, {
          displayName: form.name
        });
      }

      navigate('/dashboard', { replace: true });
    } catch (error) {
      console.error('Error completing profile:', error);
      setError('Failed to complete profile setup. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    navigate('/');
    return null;
  }

  return (
    <div className="register-page-container">
      <div className="fb-card-form">
        <div className="fb-card-inner">
          <h2 className="fb-card-title">Complete Your Profile</h2>
          <p className="gov-card-subtitle">Please provide additional information to complete your registration</p>
          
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
            
            <button 
              type="submit" 
              className="fb-login-btn"
              disabled={loading}
            >
              {loading ? "Completing Setup..." : "Complete Setup"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CompleteGoogleSignup;
