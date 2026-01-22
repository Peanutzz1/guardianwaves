import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, addDoc, getDocs } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import '../styles/shipping-company-registration.css';
import AdminMenu from './admin/AdminMenu';

const ShippingCompanyRegistration = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    code: ''
  });


  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.code) {
      toast.error('Company name and code are required');
      return;
    }

    if (!user) {
      toast.error('You must be logged in to register a shipping company');
      return;
    }

    setLoading(true);
    try {
      // Check if company code already exists
      const companiesRef = collection(db, 'shippingCompanies');
      const snapshot = await getDocs(companiesRef);
      const existingCompany = snapshot.docs.find(doc => doc.data().code === formData.code);
      
      if (existingCompany) {
        toast.error('A shipping company with this code already exists');
        setLoading(false);
        return;
      }

      // Add new shipping company
      await addDoc(companiesRef, {
        ...formData,
        createdAt: new Date(),
        createdBy: user?.uid || user?.email || 'admin',
        status: 'active'
      });

      toast.success('Shipping company registered successfully!');
      
      // Reset form
      setFormData({
        name: '',
        code: ''
      });

    } catch (error) {
      console.error('Error registering shipping company:', error);
      toast.error('Failed to register shipping company');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="shipping-registration-container">
      <AdminMenu />
      {/* Sticky Header Container */}
      <div className="sticky-header-container">
        <div className="sticky-header-content">
          <div className="shipping-registration-header">
            <h1>Register New Shipping Company</h1>
            <p>Add a new shipping company to the directory</p>
          </div>

          <div className="shipping-registration-controls">
            <div className="navigation-controls">
              <button
                className="back-to-directory-btn"
                onClick={() => navigate('/admin/shipping-companies')}
              >
                <i className="fas fa-arrow-left"></i>
                Back to Directory
              </button>
            </div>
            
          </div>
        </div>
      </div>

      {/* Scrollable Content Container */}
      <div className="scrollable-content">
        <div className="registration-form-container">
          <form onSubmit={handleSubmit} className="registration-form">
            <div className="form-section">
              <h3>Shipping Company Registration</h3>
              <p className="form-description">Enter the shipping company name and code to add it to the directory.</p>
              
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="name">Company Name *</label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    placeholder="Enter company name"
                    required
                  />
                </div>
                
                <div className="form-group">
                  <label htmlFor="code">Company Code *</label>
                  <input
                    type="text"
                    id="code"
                    name="code"
                    value={formData.code}
                    onChange={handleInputChange}
                    placeholder="Enter company code"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={() => navigate('/admin/shipping-companies')}
              >
                Cancel
              </button>
              
              <button
                type="submit"
                className="submit-btn"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Registering...
                  </>
                ) : (
                  <>
                    <i className="fas fa-plus"></i>
                    Register Company
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ShippingCompanyRegistration;
