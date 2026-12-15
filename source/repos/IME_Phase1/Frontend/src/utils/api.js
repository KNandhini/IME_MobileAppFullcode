
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { configureErrorHandler, handleError } from './errorHandler';
import { isTokenExpired } from './tokenUtils';

// ==========================================
// API BASE URL
// ==========================================

// Physical Android device on the same Wi-Fi as this computer.
const API_BASE_URL = 'http://192.168.1.3:51150/api';
// Android Emulator: http://10.0.2.2:51150/api
// Web/local host: http://127.0.0.1:51150/api
// Production API
//const API_BASE_URL = 'https://imei.co.in/api';
//const API_BASE_URL = 'https://imei.co.in/api';

// Physical Android Device
// const API_BASE_URL = 'http://192.168.1.2:51150/api';

export const BASE_URL = API_BASE_URL.replace(/\/api$/, '');

configureErrorHandler({
  endpoint: `${API_BASE_URL}/log-error`,
});

// ==========================================
// AXIOS INSTANCE
// ==========================================

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// ==========================================
// CLEAR NORMAL LOGIN SESSION
// ==========================================

export const clearSessionAndRedirect = async () => {
  await AsyncStorage.multiRemove([
    'authToken',
    'userData',
    'tokenExpiresAt',
  ]);
};

// ==========================================
// MEMBERSHIP PAYMENT REQUEST CHECK
// ==========================================

const isPaymentRequest = (config) => {
  const url = (config?.url || '').toLowerCase();
  const method = (config?.method || '').toLowerCase();

  return (
    config?.isMembershipPayment === true &&
    method === 'post' &&
    (
      url === '/payment/create-order' ||
      url === '/payment/resume-order' ||
      url === '/payment/verify-payment'
    )
  );
};

// ==========================================
// REQUEST INTERCEPTOR
// ==========================================

api.interceptors.request.use(
  async (config) => {

     

    const membershipPayment = isPaymentRequest(config);

    // ======================================
    // RESTRICTED MEMBERSHIP PAYMENT TOKEN
    // ======================================

    if (membershipPayment) {

      

      const authorization =
        config.headers?.get?.('Authorization') ||
        config.headers?.Authorization;

      if (!authorization) {
        throw new Error(
          'Membership payment token missing'
        );
      }

      config.headers['Content-Type'] =
        'application/json';

      console.log('[MEMBERSHIP PAYMENT REQUEST]', {
        baseURL: config.baseURL,
        url: config.url,
        method: config.method,
        hasPaymentToken: Boolean(authorization),
      });

      // Preserve the payment-only token.
      // Do not overwrite it with normal login token.
      // Do not validate normal login token expiry.

      return config;
    }

    // ======================================
    // NORMAL LOGIN TOKEN
    // ======================================

    const token = await AsyncStorage.getItem(
      'authToken'
    );

    const expiresAt = await AsyncStorage.getItem(
      'tokenExpiresAt'
    );

    if (token && isTokenExpired(expiresAt)) {

      console.warn('[API] Normal session expired');

      await clearSessionAndRedirect();

      return Promise.reject(
        new axios.Cancel('Session expired')
      );
    }

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // ======================================
    // CONTENT TYPE
    // ======================================

    if (config.data instanceof FormData) {
      // Leave Content-Type unset for multipart.
    } else {
      config.headers['Content-Type'] =
        'application/json';
    }

    console.log('[API REQUEST]', {
      baseURL: config.baseURL,
      url: config.url,
      method: config.method,
      hasAuthorization: Boolean(
        config.headers?.Authorization
      ),
    });

    return config;
  },

  (error) => {
    console.warn('[REQUEST INTERCEPTOR ERROR]', {
      code: error?.code,
      message: error?.message,
    });

    return Promise.reject(error);
  }
);

// ==========================================
// RESPONSE INTERCEPTOR
// ==========================================

api.interceptors.response.use(
  (response) => {

     

    console.log('[API SUCCESS]', {
      url: response.config?.url,
      status: response.status,
      success: response.data?.success,
    });

    return response;
  },

  async (error) => {

     

    console.warn('[API ERROR]', {
      baseURL: error.config?.baseURL,
      url: error.config?.url,
      method: error.config?.method,
      code: error.code,
      message: error.message,
      status: error.response?.status,
      hasResponse: Boolean(error.response),
      membershipPayment: isPaymentRequest(
        error.config
      ),
    });

    // Ignore cancelled requests.
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    // Existing application error handler.
    error.safeMessage = handleError(error, {
      endpoint: error.config?.url,
      method: error.config?.method?.toUpperCase?.(),
      source: 'api',
    });

    // Clear only normal login sessions.
    // A restricted payment token failure should
    // not clear the normal authentication session.

    if (
      error.response?.status === 401 &&
      !isPaymentRequest(error.config)
    ) {
      await clearSessionAndRedirect();
    }

    return Promise.reject(error);
  }
);

// ==========================================
// APP STATE TOKEN EXPIRY CHECK
// ==========================================

AppState.addEventListener('change', async (state) => {

  if (state === 'active') {

    const token = await AsyncStorage.getItem(
      'authToken'
    );

    const expiresAt = await AsyncStorage.getItem(
      'tokenExpiresAt'
    );

    if (token && isTokenExpired(expiresAt)) {

      console.warn(
        '[APP STATE] Normal session expired'
      );

      await clearSessionAndRedirect();
    }
  }
});

export default api;
