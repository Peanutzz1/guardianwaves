import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import LoginForm from './LoginForm';
import CustomRegisterForm from './CustomRegisterForm';
import VerifyEmail from './VerifyEmail';
import VerifyOTP from './components/VerifyOTP';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
import RoleBasedDashboard from './components/RoleBasedDashboard';
import LandingPage from './components/LandingPage';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import SuperAdminRoute from './components/SuperAdminRoute';
import ClientRoute from './components/ClientRoute';
import Profile from './components/Profile';
import VesselList from './components/vessels/VesselList';
import VesselForm from './components/vessels/VesselForm';
import ClientVesselInfo from './components/vessels/ClientVesselInfo';
import ClientAccounts from './components/ClientAccounts';
import ClientDashboard from './components/ClientDashboard';
import ClientArchiveRecords from './components/ClientArchiveRecords';
import VesselDepartureLog from './components/VesselDepartureLog';
import VesselArrivalLog from './components/VesselArrivalLog';
import ClientLayout from './components/ClientLayout';
import RequestVesselAccess from './pages/RequestVesselAccess';
import AdminDashboard from './components/AdminDashboard';
import AuditLogsPage from './components/AuditLogsPage';
import AdminVesselAccess from './pages/AdminVesselAccess';
import AdminReview from './components/AdminReview';
import AdminAnalytics from './components/AdminAnalytics';
import AdminDepartureLog from './components/admin/AdminDepartureLog';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import FixSuperAdminPage from './pages/FixSuperAdminPage';
import CreateSuperAdminPage from './pages/CreateSuperAdminPage';
import ShippingCompanyDirectory from './components/ShippingCompanyDirectory';
import ShippingCompanyRegistration from './components/ShippingCompanyRegistration';
import SystemLogs from './components/SystemLogs';
import SystemLogsTest from './components/SystemLogsTest';
import ArchiveRecords from './components/ArchiveRecords';
import IndexedDBErrorBoundary from './components/common/IndexedDBErrorBoundary';
import './App.css';
import './styles/vessel-list.css';          

function AppContent() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <Router>
      <div className="App">
        <Routes>
          {/* Public routes */}
          <Route 
            path="/" 
            element={
              user ? 
                <Navigate to="/dashboard" />
                : 
                <LandingPage />
            } 
          />
          
          <Route 
            path="/login" 
            element={
              !user ? 
                <LoginForm /> 
                : 
                <Navigate to="/dashboard" />
            } 
          />
          
          <Route 
            path="/register" 
            element={
              !user ? 
                <CustomRegisterForm /> 
                : 
                <Navigate to="/dashboard" />
            } 
          />
          
          <Route 
            path="/verify-email" 
            element={
              user && !user.emailVerified ? 
                <VerifyEmail /> 
                : 
                user && user.emailVerified ?
                  <Navigate to="/dashboard" />
                  :
                  <Navigate to="/login" />
            } 
          />
          
          <Route 
            path="/verify-otp" 
            element={
              (() => {
                // Debug logging
                if (user) {
                  console.log('🔍 Route /verify-otp - User check:', {
                    hasUser: !!user,
                    accountStatus: user.accountStatus,
                    otpVerified: user.otpVerified,
                    role: user.role,
                    email: user.email,
                    shouldShowOTP: user.accountStatus === 'pending-verification' || user.otpVerified === false || user.otpVerified === undefined
                  });
                }
                
                // Show VerifyOTP if user needs OTP verification (only for manual sign-up users)
                // CRITICAL: Google sign-in users never need OTP verification
                if (user) {
                  const isGoogleSignIn = user.createdBy === 'google-signin';
                  const needsOTP = !isGoogleSignIn && (user.accountStatus === 'pending-verification' || 
                                  user.otpVerified === false || 
                                  user.otpVerified === undefined);
                  
                  if (isGoogleSignIn) {
                    console.log('✅ Route /verify-otp - Google sign-in user detected, redirecting to dashboard (NO OTP)');
                    return <Navigate to="/dashboard" />;
                  } else if (needsOTP) {
                    console.log('✅ Route /verify-otp - Showing VerifyOTP component for manual sign-up');
                    return <VerifyOTP />;
                  } else if (user.otpVerified === true && user.accountStatus === 'active') {
                    console.log('✅ Route /verify-otp - User already verified, redirecting to dashboard');
                    return <Navigate to="/dashboard" />;
                  }
                }
                
                // If no user but we're on this route, wait a bit then redirect
                console.log('⚠️ Route /verify-otp - No user or user doesn\'t need OTP, redirecting to login');
                return <Navigate to="/login" />;
              })()
            } 
          />
          
          <Route 
            path="/forgot-password" 
            element={
              !user ? 
                <ForgotPassword /> 
                : 
                <Navigate to="/dashboard" />
            } 
          />
          
          <Route 
            path="/reset-password" 
            element={
              !user ? 
                <ResetPassword /> 
                : 
                <Navigate to="/dashboard" />
            } 
          />
          
          {/* Protected routes */}
          <Route 
            path="/dashboard/*" 
            element={
              <ProtectedRoute>
                <RoleBasedDashboard />
              </ProtectedRoute>
            } 
          />

          {/* Role-specific dashboard routes */}
          <Route 
            path="/admin-dashboard" 
            element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            } 
          />

          <Route 
            path="/super-admin-dashboard" 
            element={
              <SuperAdminRoute>
                <SuperAdminDashboard />
              </SuperAdminRoute>
            } 
          />

          <Route 
            path="/create-super-admin" 
            element={<CreateSuperAdminPage />} 
          />

          <Route 
            path="/fix-super-admin" 
            element={<FixSuperAdminPage />} 
          />

          <Route 
            path="/client-dashboard" 
            element={
              <ClientRoute>
                <ClientDashboard />
              </ClientRoute>
            } 
          />

          <Route 
            path="/client-archive-records" 
            element={
              <ClientRoute>
                <ClientArchiveRecords />
              </ClientRoute>
            } 
          />

          <Route 
            path="/departure-log" 
            element={
              <ClientRoute>
                <ClientLayout>
                  <VesselDepartureLog />
                </ClientLayout>
              </ClientRoute>
            } 
          />

          <Route 
            path="/arrival-log" 
            element={
              <ClientRoute>
                <ClientLayout>
                  <VesselArrivalLog />
                </ClientLayout>
              </ClientRoute>
            } 
          />

          <Route 
            path="/request-vessel-access" 
            element={
              <ClientRoute>
                <RequestVesselAccess />
              </ClientRoute>
            } 
          />

          <Route 
            path="/profile" 
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            } 
          />

          {/* Vessel routes */}
          <Route
            path="/vessels"
            element={
              <ProtectedRoute>
                <VesselList />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-vessel"
            element={
              <ClientRoute>
                <ClientVesselInfo />
              </ClientRoute>
            }
          />
          
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute>
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/vessels/new"
            element={
              <ProtectedRoute>
                <VesselForm />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/vessels/edit/:id"
            element={
              <ProtectedRoute>
                <VesselForm />
              </ProtectedRoute>
            }
          />

          <Route
            path="/vessel-accounts"
            element={
              <ProtectedRoute>
                <ClientAccounts />
              </ProtectedRoute>
            }
          />

          {/* Admin routes */}
          <Route
            path="/admin/review"
            element={
              <AdminRoute>
                <AdminReview />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/analytics"
            element={
              <AdminRoute>
                <AdminAnalytics />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/shipping-companies"
            element={
              <AdminRoute>
                <ShippingCompanyDirectory />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/shipping-companies/register"
            element={
              <AdminRoute>
                <ShippingCompanyRegistration />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/vessel-access"
            element={
              <AdminRoute>
                <AdminVesselAccess />
              </AdminRoute>
            }
          />

          <Route
            path="/admin/departure-log"
            element={
              <AdminRoute>
                <AdminDepartureLog />
              </AdminRoute>
            }
          />

          {/* System Logs route */}
          <Route
            path="/system-logs"
            element={
              <AdminRoute>
                <SystemLogs />
              </AdminRoute>
            }
          />

          {/* System Logs Test route */}
          <Route
            path="/test-system-logs"
            element={
              <AdminRoute>
                <SystemLogsTest />
              </AdminRoute>
            }
          />

          {/* Archive Records route */}
          <Route
            path="/archive-records"
            element={
              <AdminRoute>
                <ArchiveRecords />
              </AdminRoute>
            }
          />

          <Route 
            path="*" 
            element={<Navigate to="/" />} 
          />
        </Routes>

        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
        />
      </div>
    </Router>
  );
}

function App() {
  return (
    <IndexedDBErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </IndexedDBErrorBoundary>
  );
}

export default App;
