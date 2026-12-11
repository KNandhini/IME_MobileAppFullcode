
import api from '../utils/api';
import { toSafeServiceError } from '../utils/errorHandler';

// ==========================================
// MEMBERSHIP PAYMENT CONFIGURATION
// ==========================================

// Use restricted payment token when provided.
// Otherwise, use normal login authentication.

const getPaymentConfig = (paymentToken) => {

  if (!paymentToken) {
    return {};
  }

  return {
    headers: {
      Authorization: `Bearer ${paymentToken}`,
    },
    isMembershipPayment: true,
  };
};

// ==========================================
// PAYMENT SERVICE
// ==========================================

export const paymentService = {

  // ========================================
  // CREATE RAZORPAY ORDER
  // ========================================

  createOrder: async (
    memberId,
    roleId,
    paymentToken = null,
    existingOrderId
  ) => {

    debugger; 

    const validMemberId = Number(memberId);
    const validRoleId = Number(roleId);

    // Validate member ID.
    if (
      !Number.isInteger(validMemberId) ||
      validMemberId <= 0
    ) {
      throw new Error('Invalid MemberId');
    }

    // Member = 2
    // Others = 5
    // Student = 6

    if (![2, 5, 6, 7].includes(validRoleId)) {
      throw new Error(
        'Invalid membership category'
      );
    }

    console.log('[CREATE ORDER REQUEST]', {
      memberId: validMemberId,
      roleId: validRoleId,
      hasPaymentToken: Boolean(paymentToken),
      baseURL: api.defaults.baseURL,
    });

    try {

      debugger; // DEBUG POINT 2

      const response = await api.post(
        existingOrderId ? '/payment/resume-order' : '/payment/create-order',
        {
          memberId: validMemberId,
          roleId: validRoleId,
          existingOrderId,
        },
        getPaymentConfig(paymentToken)
      );

      debugger; // DEBUG POINT 3

      console.log('[CREATE ORDER RESPONSE]', {
        status: response.status,
        success: response.data?.success,
        orderId: response.data?.data?.orderId,
        amount: response.data?.data?.amount,
        feeId: response.data?.data?.feeId,
        currency: response.data?.data?.currency,
        hasKeyId: Boolean(
          response.data?.data?.keyId
        ),
      });

      return response.data;

    } catch (error) {

      debugger; // DEBUG POINT 4

      console.warn('[CREATE ORDER ERROR]', {
        code: error.code,
        message: error.message,
        safeMessage: error.safeMessage,
        status: error.response?.status,
        baseURL: error.config?.baseURL,
        url: error.config?.url,
        hasResponse: Boolean(error.response),
      });

      throw error;
    }
  },

  // ========================================
  // VERIFY RAZORPAY PAYMENT
  // ========================================

  verifyPayment: async (
    {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    },
    paymentToken = null
  ) => {

    debugger; // DEBUG POINT 5

    if (
      !razorpayOrderId ||
      !razorpayPaymentId ||
      !razorpaySignature
    ) {
      throw new Error(
        'Payment details are required'
      );
    }

    console.log('[VERIFY PAYMENT REQUEST]', {
      razorpayOrderId,
      razorpayPaymentId,
      hasSignature: Boolean(razorpaySignature),
      hasPaymentToken: Boolean(paymentToken),
    });

    try {

      debugger; // DEBUG POINT 6

      const response = await api.post(
        '/payment/verify-payment',
        {
          razorpayOrderId,
          razorpayPaymentId,
          razorpaySignature,
        },
        getPaymentConfig(paymentToken)
      );

      debugger; // DEBUG POINT 7

      console.log('[VERIFY PAYMENT RESPONSE]', {
        status: response.status,
        success: response.data?.success,
      });

      return response.data;

    } catch (error) {

      debugger; // DEBUG POINT 8

      console.warn('[VERIFY PAYMENT ERROR]', {
        code: error.code,
        message: error.message,
        safeMessage: error.safeMessage,
        status: error.response?.status,
        url: error.config?.url,
      });

      if (error.response?.status === 422 && error.response.data?.code === 'payment_attempt_failed') {
        return { success: false, requiresOrderCheck: true };
      }

      throw error;
    }
  },

  // ========================================
  // LEGACY QR PAYMENT
  // Currently disabled in backend
  // ========================================

  generateQR: async (memberId, roleId) => {

    const response = await api.post(
      '/payment/generate-qr',
      {
        memberId,
        roleId,
      }
    );

    return response.data;
  },

  // ========================================
  // CONFIRM LEGACY QR PAYMENT
  // ========================================

  confirmQRPayment: async (paymentData) => {

    const response = await api.post(
      '/payment/confirm-qr-payment',
      paymentData
    );

    return response.data;
  },

  // ========================================
  // PAYMENT HISTORY
  // ========================================

  getPaymentHistory: async (memberId) => {

    const response = await api.get(
      `/payment/history/${memberId}`
    );

    return response.data;
  },

  // ========================================
  // ALL PAYMENTS
  // ========================================

  getAllPayments: async (
    pageNumber = 1,
    pageSize = 50
  ) => {

    const response = await api.get(
      '/payment/all',
      {
        params: {
          pageNumber,
          pageSize,
        },
      }
    );

    return response.data;
  },

  // ========================================
  // GET ALL MEMBERSHIP FEES
  // ========================================

  getCurrentFees: async () => {

    const response = await api.get(
      '/payment/current-fees'
    );

    return response.data;
  },

  // ========================================
  // GET CATEGORY MEMBERSHIP FEE
  // ========================================

  getCurrentFee: async (roleId) => {

    const response = await api.get(
      `/payment/current-fee/${roleId}`
    );

    return response.data;
  },

  // ========================================
  // SET MEMBERSHIP FEE
  // ========================================

  setFee: async (
    amount,
    effectiveFrom,
    roleId
  ) => {

    if (
      !Number.isInteger(Number(roleId)) ||
      Number(roleId) <= 0
    ) {
      throw new Error('RoleId is required');
    }

    const response = await api.post(
      '/payment/set-fee',
      {
        amount,
        effectiveFrom,
        roleId: Number(roleId),
      }
    );

    return response.data;
  },

  // ========================================
  // PAYMENT REPORT
  // ========================================

  getPaymentReport: async (
    clubId,
    startMonth,
    startYear,
    endMonth,
    endYear
  ) => {

    try {

      const response = await api.get(
        '/payment/report',
        {
          params: {
            clubId,
            startMonth,
            startYear,
            endMonth,
            endYear,
          },
        }
      );

      return response.data;

    } catch (error) {

      return toSafeServiceError(error, {
        source: 'paymentService',
      });
    }
  },

  // ========================================
  // MEMBER PAYMENT HISTORY
  // ========================================

  getMemberHistory: async (memberId) => {

    try {

      const response = await api.get(
        `/Payment/member-history/${memberId}`
      );

      return response.data;

    } catch (error) {

      return toSafeServiceError(error, {
        source: 'paymentService',
      });
    }
  },

  // ========================================
  // EXCEL DOWNLOAD URL
  // ========================================

  getExcelDownloadUrl: (memberId) => {

    const baseUrl = (
      api.defaults.baseURL || ''
    ).replace(/\/$/, '');

    return `${baseUrl}/Payment/member-history/${memberId}/excel`;
  },
};
