
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SESSION_KEYS = [
  'authToken',
  'userData',
  'tokenExpiresAt',
];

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

      if (token) {
       
        await AsyncStorage.setItem('authToken', token);
        if (data?.expiresAt) {
          await AsyncStorage.setItem('tokenExpiresAt', data.expiresAt); // ISO string, e.g. "2026-07-28T14:32:59+05:30"
        }
        const { profilePhoto, ProfilePhoto, profilePhotoPath, ProfilePhotoPath, ...safeData } = data;
        await AsyncStorage.setItem('userData', JSON.stringify(safeData));
      }
      // ==========================================
      // GRACE PERIOD EXPIRED
      // ==========================================

      if (res.message === 'GRACE_EXPIRED') {

        // Clear any previous normal login session.
        await AsyncStorage.multiRemove(SESSION_KEYS);

        // Return payment token to LoginScreen
        // without storing it as a normal auth token.

        return {
          success: false,
          message: 'GRACE_EXPIRED',
          data: data,
        };
      }

      // ==========================================
      // LOGIN FAILED
      // ==========================================

      if (res.success === false) {

        return {
          success: false,
          message: res.message || 'Invalid email or password',
          data: null,
        };
      }

      // ==========================================
      // NORMAL LOGIN
      // ==========================================

      const token = data?.token;
      const expiresAt = data?.expiresAt;

      if (
        !token ||
        !expiresAt ||
        !(Date.parse(expiresAt) > Date.now())
      ) {

        return {
          success: false,
          message: 'Invalid login session. Please login again.',
          data: null,
        };
      }

      // Remove unnecessary and sensitive fields
      // before saving user details locally.

      const {
        profilePhoto,
        ProfilePhoto,
        profilePhotoPath,
        ProfilePhotoPath,
        paymentToken,
        paymentTokenExpiresAt,
        token: sessionToken,
        password: plainPassword,
        passwordHash,
        ...safeData
      } = data;

      // Store only the normal authenticated session.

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

      // Also support GRACE_EXPIRED if the backend
      // returns a non-200 HTTP status.

      if (errorData?.message === 'GRACE_EXPIRED') {

        await AsyncStorage.multiRemove(SESSION_KEYS);

        return {
          success: false,
          message: 'GRACE_EXPIRED',
          data: errorData.data || null,
        };
      }

      return {
        success: false,
        message: error.response?.status === 401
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

    const response = await api.post(
      '/Auth/signup',
      userData
    );

    // Return registration response including
    // the payment token when available.
    // Do not automatically log in the member.

    return response.data;
  },

  // ==========================================
  // FORGOT PASSWORD
  // ==========================================

  forgotPassword: async (email, dateOfBirth) => {

    const response = await api.post(
      '/Auth/forgot-password',
      {
        email,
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

    // Keep pending Razorpay payment records
    // for future payment verification.
  },

  // ==========================================
  // GET CURRENT USER
  // ==========================================

  getCurrentUser: async () => {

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

    return str ? JSON.parse(str) : null;
  },

};
