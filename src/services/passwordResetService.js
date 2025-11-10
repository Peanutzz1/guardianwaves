import { db } from '../firebase';
import { doc, setDoc, getDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { sendPasswordResetCodeEmail } from './emailService';

/**
 * Generates a 6-digit reset code (similar to OTP)
 */
function generateResetCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Password Reset Service
 * Handles password reset token generation, storage, and verification
 */
export const passwordResetService = {
  /**
   * Generate and send password reset code to user's email
   * @param {string} email - User's email address
   * @returns {Promise<{success: boolean, error?: string, code?: string}>}
   */
  async generateAndSendResetCode(email) {
    try {
      console.log('🔍 Generating password reset code for:', email);
      
      // Check if user exists in database
      const normalizedEmail = email.toLowerCase().trim();
      
      // Check in 'client' collection
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      const clientUser = clientsSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'users' collection (admin)
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const adminUser = usersSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'super_admins' collection
      const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
      const superAdminUser = superAdminsSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      // If user doesn't exist, don't reveal that (security best practice)
      if (!clientUser && !adminUser && !superAdminUser) {
        // Return success to prevent email enumeration attacks
        console.log('⚠️ User not found, but returning success for security');
        return { 
          success: true, 
          message: 'If an account with that email exists, a password reset code has been sent.' 
        };
      }
      
      // Generate 6-digit reset code
      const resetCode = generateResetCode();
      
      // Store reset code in Firestore with expiration (10 minutes)
      const resetCodeDoc = {
        email: normalizedEmail,
        code: resetCode,
        createdAt: Timestamp.now(),
        expiresAt: Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000)), // 10 minutes
        used: false,
        attempts: 0
      };
      
      // Use email as document ID for easy lookup
      const codeRef = doc(db, 'password_reset_codes', normalizedEmail);
      await setDoc(codeRef, resetCodeDoc);
      
      console.log('✅ Password reset code stored in Firestore');
      
      // Send reset code email
      let emailSent = false;
      try {
        const emailResult = await sendPasswordResetCodeEmail(normalizedEmail, resetCode);
        
        if (emailResult.success) {
          console.log('✅ Password reset email sent successfully');
          emailSent = true;
        } else {
          console.warn('⚠️ Password reset email failed to send:', emailResult.error);
          throw new Error(emailResult.error || 'Failed to send email');
        }
      } catch (emailError) {
        console.error('❌ Error sending password reset email:', emailError);
        
        // In development, still log the code for testing
        if (process.env.NODE_ENV === 'development') {
          console.log('🔐 DEV MODE: Email failed, but here is the reset code for testing:', resetCode);
        }
        
        // In production, return error but don't expose code
        return { 
          success: false, 
          error: emailError.message || 'Failed to send password reset email. Please try again.' 
        };
      }
      
      // Only return success if email was actually sent
      if (emailSent) {
        // In development, also return code in response for testing
        if (process.env.NODE_ENV === 'development') {
          return { 
            success: true, 
            message: 'Password reset code sent successfully.',
            code: resetCode // Only in dev mode
          };
        }
        return { 
          success: true, 
          message: 'If an account with that email exists, a password reset code has been sent.' 
        };
      }
      
      return { success: false, error: 'Failed to send email. Please try again.' };
    } catch (error) {
      console.error('❌ Error generating password reset code:', error);
      
      let errorMessage = 'Failed to process password reset request. Please try again.';
      if (error.code === 'permission-denied') {
        errorMessage = 'Permission denied. Please contact support or check Firestore rules.';
      } else if (error.message) {
        errorMessage = `Error: ${error.message}`;
      }
      
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Verify password reset code
   * @param {string} email - User's email address
   * @param {string} code - Reset code to verify
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async verifyResetCode(email, code) {
    try {
      console.log('🔍 Verifying password reset code for:', email);
      
      if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
        return { success: false, error: 'Invalid reset code format. Please enter a 6-digit code.' };
      }
      
      const normalizedEmail = email.toLowerCase().trim();
      const codeRef = doc(db, 'password_reset_codes', normalizedEmail);
      const codeDoc = await getDoc(codeRef);
      
      if (!codeDoc.exists()) {
        console.log('❌ Reset code not found');
        return { success: false, error: 'Reset code not found. Please request a new one.' };
      }
      
      const codeData = codeDoc.data();
      
      // Check if already used
      if (codeData.used) {
        console.log('❌ Reset code already used');
        return { success: false, error: 'This code has already been used. Please request a new one.' };
      }
      
      // Check if expired
      const now = Timestamp.now();
      if (codeData.expiresAt < now) {
        console.log('❌ Reset code expired');
        // Delete expired code
        await deleteDoc(codeRef);
        return { success: false, error: 'Reset code has expired. Please request a new one.' };
      }
      
      // Check attempts (max 5 attempts)
      if (codeData.attempts >= 5) {
        console.log('❌ Too many attempts with this code');
        await deleteDoc(codeRef);
        return { success: false, error: 'Too many failed attempts. Please request a new code.' };
      }
      
      // Verify code
      if (codeData.code !== code) {
        // Increment attempts
        await setDoc(codeRef, {
          ...codeData,
          attempts: codeData.attempts + 1
        }, { merge: true });
        
        const remainingAttempts = 5 - (codeData.attempts + 1);
        return { 
          success: false, 
          error: `Invalid code. ${remainingAttempts} attempt(s) remaining.` 
        };
      }
      
      console.log('✅ Reset code verified successfully');
      return { success: true };
    } catch (error) {
      console.error('❌ Error verifying reset code:', error);
      return { success: false, error: 'Failed to verify reset code. Please try again.' };
    }
  },

  /**
   * Reset password using code
   * @param {string} email - User's email address
   * @param {string} code - Reset code
   * @param {string} newPassword - New password
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async resetPassword(email, code, newPassword) {
    try {
      console.log('🔍 Resetting password with code');
      
      const normalizedEmail = email.toLowerCase().trim();
      
      // Verify code first
      const verifyResult = await this.verifyResetCode(normalizedEmail, code);
      if (!verifyResult.success) {
        return verifyResult;
      }
      
      // Get the code document
      const codeRef = doc(db, 'password_reset_codes', normalizedEmail);
      const codeDoc = await getDoc(codeRef);
      
      if (!codeDoc.exists()) {
        return { success: false, error: 'Invalid reset code.' };
      }
      
      // Find user in database and update password
      
      // Check in 'client' collection
      const clientsSnapshot = await getDocs(collection(db, 'client'));
      const clientUser = clientsSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'users' collection (admin)
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const adminUser = usersSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      // Check in 'super_admins' collection
      const superAdminsSnapshot = await getDocs(collection(db, 'super_admins'));
      const superAdminUser = superAdminsSnapshot.docs.find(doc => {
        const data = doc.data();
        return data.email && data.email.toLowerCase().trim() === normalizedEmail;
      });
      
      if (clientUser) {
        // Update client password
        await setDoc(doc(db, 'client', clientUser.id), {
          password: newPassword,
          lastUpdated: new Date().toISOString()
        }, { merge: true });
        console.log('✅ Client password updated');
      } else if (adminUser) {
        // Update admin password
        await setDoc(doc(db, 'users', adminUser.id), {
          password: newPassword,
          lastUpdated: new Date().toISOString()
        }, { merge: true });
        console.log('✅ Admin password updated');
      } else if (superAdminUser) {
        // Update super admin password
        await setDoc(doc(db, 'super_admins', superAdminUser.id), {
          password: newPassword,
          lastUpdated: new Date().toISOString()
        }, { merge: true });
        console.log('✅ Super Admin password updated');
      } else {
        return { success: false, error: 'User not found.' };
      }
      
      // Mark code as used
      await setDoc(codeRef, {
        used: true,
        usedAt: Timestamp.now()
      }, { merge: true });
      
      // Delete the code after successful use
      await deleteDoc(codeRef);
      
      console.log('✅ Password reset successful');
      return { success: true };
    } catch (error) {
      console.error('❌ Error resetting password:', error);
      return { success: false, error: 'Failed to reset password. Please try again.' };
    }
  },

  /**
   * Clean up expired codes (should be called by Cloud Function periodically)
   */
  async cleanupExpiredCodes() {
    try {
      const now = Timestamp.now();
      const codesCollection = collection(db, 'password_reset_codes');
      const expiredQuery = query(
        codesCollection,
        where('expiresAt', '<', now),
        limit(100)
      );
      
      const snapshot = await getDocs(expiredQuery);
      const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      
      console.log(`✅ Cleaned up ${snapshot.docs.length} expired password reset codes`);
    } catch (error) {
      console.error('❌ Error cleaning up expired codes:', error);
    }
  }
};

