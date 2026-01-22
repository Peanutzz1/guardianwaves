import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import unifiedCloudinaryService from '../services/unifiedCloudinaryService';
import '../style.css';

const Profile = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [userData, setUserData] = useState({
    displayName: '',
    email: '',
    role: 'client'
  });

  useEffect(() => {
    const fetchUserData = async () => {
      if (user) {
        try {
          // Check if this is a client account (stored in 'client' collection)
          if (user.role === 'client') {
            // Find the client document by email
            const clientsQuery = query(collection(db, 'client'), where('email', '==', user.email));
            const clientsSnapshot = await getDocs(clientsQuery);
            
            if (!clientsSnapshot.empty) {
              const clientDoc = clientsSnapshot.docs[0];
              const clientData = clientDoc.data();
              
              // Set display name to vessel name if available, otherwise use email
              const displayName = clientData.vesselName || user.email?.split('@')[0] || '';
              
              setUserData({
                displayName: displayName,
                email: user.email || '',
                role: 'client'
              });
              // Read photoURL from Firestore (client collection uses photoUrl - camelCase)
              setPhotoURL(clientData.photoUrl || clientData.photoURL || '');
            } else {
              // Fallback if client document not found
              setUserData({
                displayName: user.email?.split('@')[0] || '',
                email: user.email || '',
                role: 'client'
              });
              setPhotoURL('');
            }
          } else {
            // Handle admin/other users in 'users' collection
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            if (userDoc.exists()) {
              const data = userDoc.data();
              setUserData({
                displayName: user.displayName || data.displayName || '',
                email: user.email || '',
                role: data.role || 'client'
              });
              // Read photoURL from Firestore document
              setPhotoURL(data.photoURL || data.photoUrl || '');
            }
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
          setError('Failed to load profile data');
        }
        setLoading(false);
      }
    };

    fetchUserData();
  }, [user]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setUserData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      try {
        // Validate file type
        if (!file.type.startsWith('image/')) {
          setError('Please select an image file');
          return;
        }

        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
          setError('Image size should be less than 5MB');
          return;
        }

        setError('');
        setLoading(true);
        setUploadProgress(0);

        // Simulate upload progress
        const progressInterval = setInterval(() => {
          setUploadProgress(prev => Math.min(prev + 10, 90));
        }, 500);

        // Upload to Cloudinary using unified service
        const result = await unifiedCloudinaryService.uploadProfilePhoto(user.uid, file, (progress, message) => {
          setUploadProgress(progress);
        });
        clearInterval(progressInterval);
        setUploadProgress(100);

        // Update Firestore document with photo URL in the correct collection
        if (user.role === 'client') {
          // For clients, find the client document by email and update it
          const clientsQuery = query(collection(db, 'client'), where('email', '==', user.email));
          const clientsSnapshot = await getDocs(clientsQuery);
          
          if (!clientsSnapshot.empty) {
            const clientDoc = clientsSnapshot.docs[0];
            await updateDoc(doc(db, 'client', clientDoc.id), {
              photoUrl: result.url,
              lastUpdated: new Date().toISOString()
            });
          } else {
            throw new Error('Client document not found');
          }
        } else {
          // For admin/other users, update in 'users' collection
          await updateDoc(doc(db, 'users', user.uid), {
            photoURL: result.url,
            updatedAt: new Date()
          });
        }

        setPhotoURL(result.url);
        
        // Refresh user data to update photoURL in context immediately
        await refreshUser();
        
        // Reset progress after successful upload
        setTimeout(() => {
          setUploadProgress(0);
          setLoading(false);
        }, 1000);

      } catch (error) {
        console.error('Error in photo upload process:', error);
        setError('Failed to upload photo. Please try again.');
        setLoading(false);
        setUploadProgress(0);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (user.role === 'client') {
        // Update client document in 'client' collection
        const clientsQuery = query(collection(db, 'client'), where('email', '==', user.email));
        const clientsSnapshot = await getDocs(clientsQuery);
        
        if (!clientsSnapshot.empty) {
          const clientDoc = clientsSnapshot.docs[0];
          const updateData = {
            vesselName: userData.displayName, // Store display name as vessel name
            lastUpdated: new Date().toISOString()
          };
          
          // Include photoURL if it was uploaded
          if (photoURL) {
            updateData.photoUrl = photoURL;
          }
          
          await updateDoc(doc(db, 'client', clientDoc.id), updateData);
        }
      } else {
        // Update admin/other users in 'users' collection
        const updateData = {
          displayName: userData.displayName,
          role: userData.role,
          updatedAt: new Date()
        };
        
        // Include photoURL if it was uploaded
        if (photoURL) {
          updateData.photoURL = photoURL;
        }
        
        await updateDoc(doc(db, 'users', user.uid), updateData);
      }

      // Refresh user data to update photoURL in context
      await refreshUser();

      // Navigate back to appropriate dashboard based on user role
      if (user.role === 'client') {
        navigate('/client-dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      setError('Failed to update profile');
    }
  };

  if (loading && !uploadProgress) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div className="fb-login-section">
      <div className="fb-login-content" style={{ gridTemplateColumns: '1fr' }}>
        <div className="gov-card-form">
          <div className="gov-card-header">
            <h2 className="gov-card-title">Edit Profile</h2>
            <p className="gov-card-subtitle">Update your account information</p>
          </div>

          {error && <div className="error-message">{error}</div>}

          <div className="profile-photo-section">
            <div className="current-photo">
              {photoURL ? (
                <img src={photoURL} alt="Profile" className="profile-photo-preview" />
              ) : (
                <div className="profile-photo-placeholder">
                  {userData.displayName?.charAt(0) || user?.email?.charAt(0)}
                </div>
              )}
            </div>
            <div className="photo-upload">
              <label htmlFor="photo-upload" className={`photo-upload-label ${loading ? 'disabled' : ''}`}>
                <i className={loading ? "fas fa-spinner fa-spin" : "fas fa-camera"}></i>
                {loading ? 'Uploading...' : 'Change Photo'}
              </label>
              <input
                type="file"
                id="photo-upload"
                accept="image/*"
                onChange={handlePhotoChange}
                style={{ display: 'none' }}
                disabled={loading}
              />
            </div>
            {uploadProgress > 0 && (
              <div className="progress-bar-container">
                <div className="progress-bar">
                  <div 
                    className="progress-fill"
                    style={{ width: `${uploadProgress}%` }}
                  ></div>
                </div>
                <span className="progress-text">{uploadProgress}%</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit}>
            <input
              type="text"
              name="displayName"
              value={userData.displayName}
              onChange={handleInputChange}
              placeholder="Display Name (Vessel Name)"
              className="gov-input"
            />

            <input
              type="email"
              value={userData.email}
              disabled
              className="gov-input"
              style={{ backgroundColor: '#f5f5f5' }}
            />

            <select
              name="role"
              value={userData.role}
              onChange={handleInputChange}
              className="gov-input"
              disabled={user.role === 'client'}
              style={user.role === 'client' ? { backgroundColor: '#f5f5f5' } : {}}
            >
              {user.role === 'client' ? (
                <option value="client">Client</option>
              ) : (
                <option value="admin">Administrator</option>
              )}
            </select>

            <button type="submit" className="gov-login-btn">
              Save Changes
            </button>

            <button 
              type="button" 
              className="fb-back-login-btn" 
              onClick={() => user.role === 'client' ? navigate('/client-dashboard') : navigate('/dashboard')}
              style={{ marginTop: '10px' }}
            >
              Back to Dashboard
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Profile;