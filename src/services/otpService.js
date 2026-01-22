import { db } from '../firebase';
import { doc, setDoc, getDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { sendOTPEmail } from './emailService';

/**
 * Generates a random 6-digit OTP code
 */
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Sends OTP code to user's email via Firestore
 * The actual email sending should be handled by a Cloud Function
 * This function stores the OTP in Firestore for verification
 */
export const otpService = {
  /**
   * Generate and store OTP code for a user
   * @param {string} email - User's email address
   * @returns {Promise<{success: boolean, error?: string, otp?: string}>}
   */
  async generateAndStoreOTP(email) {
    try {
      console.log('🔍 Generating OTP for:', email);
      
      // Generate 6-digit OTP
      const otp = generateOTP();
      
      // Store OTP in Firestore with expiration (10 minutes)
      const otpDoc = {
        email: email.toLowerCase(),
        code: otp,
        createdAt: Timestamp.now(),
        expiresAt: Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000)), // 10 minutes
        attempts: 0,
        verified: false
      };
      
      // Use email as document ID for easy lookup
      const otpRef = doc(db, 'otp_codes', email.toLowerCase());
      await setDoc(otpRef, otpDoc);
      
      console.log('✅ OTP stored in Firestore');
      
      // Send OTP via email using Resend API
      let emailSent = false;
      try {
        console.log('📧 About to call sendOTPEmail for:', email.toLowerCase());
        console.log('📧 OTP code to send:', otp);
        const emailResult = await sendOTPEmail(email.toLowerCase(), otp);
        console.log('📧 sendOTPEmail returned:', emailResult);
        
        if (emailResult.success) {
          console.log('✅ OTP email sent successfully');
          emailSent = true;
        } else {
          console.warn('⚠️ OTP email failed to send:', emailResult.error);
          throw new Error(emailResult.error || 'Failed to send email');
        }
      } catch (emailError) {
        // Log error - email sending failed
        console.error('❌ Error sending OTP email:', emailError);
        console.error('❌ Email error details:', {
          message: emailError.message,
          stack: emailError.stack
        });
        
        // In development, still log the OTP for testing even if email fails
        if (process.env.NODE_ENV === 'development') {
          console.log('🔐 DEV MODE: Email failed, but here is the OTP for testing:', otp);
          console.log('⚠️ Note: In production, email must be sent successfully');
        }
        
        // In development, still return OTP even if email fails (for testing)
        // In production, return error but don't fail completely - let user retry
        if (process.env.NODE_ENV === 'development') {
          console.log('🔐 DEV MODE: Returning OTP even though email failed');
          return { 
            success: false, 
            error: emailError.message || 'Failed to send verification email. Please try resending.',
            otp: otp // Always return OTP in dev mode for testing
          };
        }
        
        // Production: Return error but don't expose OTP
        return { 
          success: false, 
          error: emailError.message || 'Failed to send verification email. Please try resending.'
        };
      }
      
      // Only return success if email was actually sent
      if (emailSent) {
        // In development, also return OTP in response for testing
        if (process.env.NODE_ENV === 'development') {
          return { success: true, otp: otp };
        }
        return { success: true };
      }
      
      // Should not reach here, but just in case
      return { success: false, error: 'Failed to send email. Please try again.' };
    } catch (error) {
      console.error('❌ Error generating OTP:', error);
      console.error('❌ Error details:', {
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      
      // Return more specific error message
      let errorMessage = 'Failed to generate OTP. Please try again.';
      if (error.code === 'permission-denied') {
        errorMessage = 'Permission denied. Please contact support or check Firestore rules.';
      } else if (error.message) {
        errorMessage = `Error: ${error.message}`;
      }
      
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Verify OTP code for a user
   * @param {string} email - User's email address
   * @param {string} code - OTP code to verify
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async verifyOTP(email, code) {
    try {
      console.log('🔍 Verifying OTP for:', email);
      
      const otpRef = doc(db, 'otp_codes', email.toLowerCase());
      const otpDoc = await getDoc(otpRef);
      
      if (!otpDoc.exists()) {
        console.log('❌ OTP not found');
        return { success: false, error: 'OTP code not found. Please request a new code.' };
      }
      
      const otpData = otpDoc.data();
      
      // Check if already verified
      if (otpData.verified) {
        console.log('❌ OTP already used');
        return { success: false, error: 'This code has already been used. Please request a new code.' };
      }
      
      // Check if expired
      const now = Timestamp.now();
      if (otpData.expiresAt < now) {
        console.log('❌ OTP expired');
        // Delete expired OTP
        await deleteDoc(otpRef);
        return { success: false, error: 'OTP code has expired. Please request a new code.' };
      }
      
      // Check attempts (max 5 attempts)
      if (otpData.attempts >= 5) {
        console.log('❌ Too many attempts');
        await deleteDoc(otpRef);
        return { success: false, error: 'Too many failed attempts. Please request a new code.' };
      }
      
      // Verify code
      if (otpData.code !== code) {
        // Increment attempts
        await setDoc(otpRef, {
          ...otpData,
          attempts: otpData.attempts + 1
        }, { merge: true });
        
        const remainingAttempts = 5 - (otpData.attempts + 1);
        return { 
          success: false, 
          error: `Invalid code. ${remainingAttempts} attempt(s) remaining.` 
        };
      }
      
      // Mark as verified
      await setDoc(otpRef, {
        ...otpData,
        verified: true,
        verifiedAt: Timestamp.now()
      }, { merge: true });
      
      console.log('✅ OTP verified successfully');
      return { success: true };
    } catch (error) {
      console.error('❌ Error verifying OTP:', error);
      return { success: false, error: 'Failed to verify OTP. Please try again.' };
    }
  },

  /**
   * Delete OTP code (after successful verification or timeout)
   * @param {string} email - User's email address
   */
  async deleteOTP(email) {
    try {
      const otpRef = doc(db, 'otp_codes', email.toLowerCase());
      await deleteDoc(otpRef);
      console.log('✅ OTP deleted');
    } catch (error) {
      console.error('❌ Error deleting OTP:', error);
    }
  },

  /**
   * Clean up expired OTP codes (should be called by Cloud Function periodically)
   */
  async cleanupExpiredOTPs() {
    try {
      const now = Timestamp.now();
      const otpCollection = collection(db, 'otp_codes');
      const expiredQuery = query(
        otpCollection,
        where('expiresAt', '<', now),
        limit(100)
      );
      
      const snapshot = await getDocs(expiredQuery);
      const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      
      console.log(`✅ Cleaned up ${snapshot.docs.length} expired OTP codes`);
    } catch (error) {
      console.error('❌ Error cleaning up expired OTPs:', error);
    }
  }
};

