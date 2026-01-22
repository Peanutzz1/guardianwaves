import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../services/custom_auth_service.dart';
import '../services/google_sign_in_service.dart';
import '../services/otp_service.dart';
import '../services/password_reset_service.dart';
  /// Verify OTP code
  Future<Map<String, dynamic>> verifyOTP(String email, String code) async {
    try {
      _setError(null);
      final result = await OTPService.verifyOTP(email, code);
      return result;
    } catch (error) {
      print('❌ Error verifying OTP: $error');
      return {
        'success': false,
        'error': 'Failed to verify OTP. Please try again.',
      };
    }
  }

  /// Backward-compatible helper: send verification code using OTP service
  Future<void> sendVerificationCode(String email) async {
    final result = await sendOTP(email);
    if (result['success'] != true) {
      throw Exception(result['error'] ?? 'Failed to send verification code.');
    }
  }

  /// Backward-compatible helper: verify a code using OTP service
  Future<bool> verifyCode(String email, String code) async {
    final result = await verifyOTP(email, code);
    if (result['success'] == true) {
      return true;
    }
    if (result['error'] != null) {
      throw Exception(result['error']);
    }
    return false;
  }

  /// Reload the latest user snapshot from Firestore
  Future<void> reloadUser() async {
    await refreshUserData();
  }

  /// Send a verification email (reuses OTP channel)
  Future<void> sendEmailVerification() async {
    final email = _user?['email'];
    if (email is! String || email.isEmpty) {
      throw Exception('No email available for verification.');
    }
    await sendVerificationCode(email);
  }

  /// Refresh user data from Firestore
  Future<void> refreshUserData() async {
    if (_user == null || _user!['uid'] == null) {
      return;
    }

  Future<Map<String, dynamic>> signInWithGoogle() async {
    try {
      _setLoading(true);
      _setError(null);

      print('Starting Google Sign-In...');
      final result = await GoogleSignInService.signInWithGoogle();

      if (result['success'] == true) {
        _user = result['user'];
        await _storeUser(result['user']);

        final requiresOTP = result['requiresOTP'] == true;
        if (requiresOTP) {
          print(
            'OTP verification required for Google sign-in. User will be redirected to the verification screen.',
          );
        }

        _setLoading(false);
        print('Google Sign-In successful');
        return {
          'success': true,
          'requiresOTP': requiresOTP,
          'user': result['user'],
        };
      } else {
        final errorMessage = result['error'] ?? 'Google Sign-In failed.';
        _setError(errorMessage);
        _setLoading(false);
        return {
          'success': false,
          'error': errorMessage,
        };
      }
    } catch (error) {
      _setLoading(false);
      const errorMessage = 'Google Sign-In failed. Please try again.';
      _setError(errorMessage);
      print('Google Sign-In error: $error');
      return {
        'success': false,
        'error': errorMessage,
      };
    }
  }