
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ==========================================
// SESSION STORAGE KEYS
// ==========================================

const SESSION_KEYS = [
  'authToken',
  'userData',
  'tokenExpiresAt',
];

// ==========================================
// AUTH SERVICE
// ==========================================

export const authService = {

  // ==========================================
  // LOGIN
  // ==========================================

  login: async (email, password) => {

    try {

      const response = await api.post('/Auth/login', {
        email: email.trim(),
        password,
      });

      const res = response.data;
      const data = res.data || res;

      // ==========================================
      // GRACE PERIOD EXPIRED
      // ==========================================

      if (res.message === 'GRACE_EXPIRED') {

        // Clear previous normal login session.
        await AsyncStorage.multiRemove(SESSION_KEYS);

        // Return restricted payment token to LoginScreen.
        // Do not store it as a normal authentication token.

        return {
          success: false,
          message: 'GRACE_EXPIRED',
          data: data,
        };
      }

      // ==========================================
      // LOGIN FAILED
      // ==========================================

      if (res.success !== true) {

        return {
          success: false,
          message:
            res.message || 'Invalid email or password',
          data: null,
        };
      }

      // ==========================================
      // NORMAL LOGIN
      // ==========================================

      const token = data?.token;
      const expiresAt = data?.expiresAt;

      if (
        typeof token !== 'string' ||
        !token.trim() ||
        !expiresAt ||
        !(Date.parse(expiresAt) > Date.now())
      ) {

        return {
          success: false,
          message:
            'Invalid login session. Please login again.',
          data: null,
        };
      }

      // ==========================================
      // REMOVE UNNECESSARY AND SENSITIVE FIELDS
      // ==========================================

      const {
        profilePhoto,
        ProfilePhoto,
        profilePhotoPath,
        ProfilePhotoPath,
        paymentToken,
        PaymentToken,
        paymentTokenExpiresAt,
        PaymentTokenExpiresAt,
        token: sessionToken,
        password: plainPassword,
        passwordHash,
        Password,
        PasswordHash,
        ...safeData
      } = data;

      // ==========================================
      // SAVE NORMAL LOGIN SESSION
      // ==========================================

      try {

        await AsyncStorage.multiSet([
          ['authToken', token],
          ['tokenExpiresAt', expiresAt],
          ['userData', JSON.stringify(safeData)],
        ]);

      } catch (storageError) {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        throw storageError;
      }

      console.log('[LOGIN SUCCESS]', {
        userId: data.userId,
        memberId: data.memberId,
        roleId: data.roleId,
        membershipStatus: data.membershipStatus,
        loginStatus: data.loginStatus,
        expiresAt: expiresAt,
      });

      return {
        success: true,
        data: {
          ...safeData,
          token,
          expiresAt,
        },
        message: res.message || 'Login successful',
      };

    } catch (error) {

      const errorData = error.response?.data;

      // ==========================================
      // GRACE EXPIRED - NON-200 HTTP RESPONSE
      // ==========================================

      if (errorData?.message === 'GRACE_EXPIRED') {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        return {
          success: false,
          message: 'GRACE_EXPIRED',
          data: errorData.data || null,
        };
      }

      console.warn('[LOGIN ERROR]', {
        code: error.code,
        message: error.message,
        status: error.response?.status,
      });

      return {
        success: false,
        message:
          error.response?.status === 401
            ? 'Invalid email or password'
            : 'Unable to login. Please try again.',
        data: null,
      };
    }
  },

  // ==========================================
  // SIGNUP
  // ==========================================

  signup: async (userData) => {

    try {

      const response = await api.post(
        '/Auth/signup',
        userData
      );

      const result = response.data;
      const data = result?.data || {};

      const paymentToken =
        data.paymentToken ?? data.PaymentToken;

      const paymentTokenExpiresAt =
        data.paymentTokenExpiresAt ??
        data.PaymentTokenExpiresAt;

      // Debug registration response.
      // Never print the actual payment token.

      console.log('[SIGNUP API RESPONSE]', {
        status: response.status,
        success: result?.success,
        message: result?.message,
        userId: data.userId ?? data.UserId,
        memberId: data.memberId ?? data.MemberId,
        roleId: data.roleId ?? data.RoleId,
        membershipStatus:
          data.membershipStatus ??
          data.MembershipStatus,
        hasPaymentToken: Boolean(paymentToken),
        paymentTokenExpiresAt,
        tokenValid:
          Date.parse(paymentTokenExpiresAt) > Date.now(),
      });

      // Do not automatically log in the new member.
      // Do not store payment token as authToken.
      // Return the complete signup response.

      return result;

    } catch (error) {

      console.warn('[SIGNUP API ERROR]', {
        code: error.code,
        message: error.message,
        status: error.response?.status,
      });

      throw error;
    }
  },

  // ==========================================
  // FORGOT PASSWORD
  // ==========================================

  forgotPassword: async (email, dateOfBirth) => {

    const response = await api.post(
      '/Auth/forgot-password',
      {
        email: email.trim(),
        dateOfBirth,
      }
    );

    return response.data;
  },

  // ==========================================
  // RESET PASSWORD
  // ==========================================

  resetPassword: async (userId, newPassword) => {

    const response = await api.post(
      '/Auth/reset-password',
      {
        userId,
        newPassword,
      }
    );

    return response.data;
  },

  // ==========================================
  // LOGOUT
  // ==========================================

  logout: async () => {

    await AsyncStorage.multiRemove(SESSION_KEYS);

    // Do not remove pending Razorpay payment records.
    // They may be required for payment verification.

  },

  // ==========================================
  // GET CURRENT USER
  // ==========================================

  getCurrentUser: async () => {

    try {

      const token = await AsyncStorage.getItem(
        'authToken'
      );

      const expiresAt = await AsyncStorage.getItem(
        'tokenExpiresAt'
      );

      if (
        !token ||
        !expiresAt ||
        !(Date.parse(expiresAt) > Date.now())
      ) {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        return null;
      }

      const str = await AsyncStorage.getItem(
        'userData'
      );

      if (!str) {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        return null;
      }

      const user = JSON.parse(str);

      if (!user || typeof user !== 'object') {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        return null;
      }

      return user;

    } catch (error) {

      console.warn('[GET CURRENT USER ERROR]', {
        message: error.message,
      });

      await AsyncStorage.multiRemove(SESSION_KEYS);

      return null;
    }
  },

};
