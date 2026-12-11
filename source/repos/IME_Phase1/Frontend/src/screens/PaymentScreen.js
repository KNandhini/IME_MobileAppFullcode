
import { MUNICIPAL_ENGINEERS_LABEL } from '../utils/membershipCategories';
import { COLORS } from './theme';
import React, { useState, useEffect, useRef } from 'react';

import {
  View,
  ScrollView,
  Alert,
  ActivityIndicator,
  BackHandler,
} from 'react-native';

import { AppText as Text } from '../components/IMEText';

import {
  Button,
  Card,
  RadioButton,
} from 'react-native-paper';

import AsyncStorage from '@react-native-async-storage/async-storage';
import RazorpayCheckout from 'react-native-razorpay';

import { paymentService } from '../services/paymentService';
import { memberService } from '../services/memberService';
import { useAuth } from '../context/AuthContext';
import MembershipPaymentReceipt from './MembershipPaymentReceipt';
import { getMembershipReceiptKey, toMembershipPaymentReceipt } from '../utils/membershipPaymentReceipt';
import { PaymentScreenStyles as styles } from './screenStyles';

const PaymentScreen = ({ navigation, route }) => {
  const { logout } = useAuth();

  // ==========================================
  // STATE
  // ==========================================

  const [loading, setLoading] = useState(true);
  const [feeAmount, setFeeAmount] = useState(0);
  const [feeError, setFeeError] = useState(false);

  const [paymentMethod, setPaymentMethod] =
    useState('razorpay');

  const [processingPayment, setProcessingPayment] =
    useState(false);

  const [activating, setActivating] = useState(false);

  const [paymentBlocked, setPaymentBlocked] =
    useState(false);

  const [receipt, setReceipt] = useState(null);
  const [refreshingReceipt, setRefreshingReceipt] = useState(false);
  const [receiptNotice, setReceiptNotice] = useState(null);
  const paymentCompleted = Boolean(receipt);

  const [userData, setUserData] = useState(null);

  const [membershipCategory, setMembershipCategory] =
    useState('');

  const busy = useRef(false);
  const pending = useRef(null);

  const storageKey = userData
    ? `pendingRazorpay:${userData.userId}`
    : null;
  const receiptKey = userData
    ? getMembershipReceiptKey(userData.userId, userData.memberId)
    : null;

  // ==========================================
  // LOAD MEMBER AND MEMBERSHIP FEE
  // ==========================================

  useEffect(() => {
    loadPaymentDetails();
  }, []);

  useEffect(() => {
    if (!paymentCompleted) return;

    navigation.setOptions({ headerShown: false, gestureEnabled: false });
    const back = BackHandler.addEventListener('hardwareBackPress', () => navigation.isFocused());
    return () => back.remove();
  }, [navigation, paymentCompleted]);

  const refreshReceipt = async () => {
    setRefreshingReceipt(true);
    setReceiptNotice(null);
    try {
      const result = await memberService.getProfile(userData.memberId);
      if (!result?.success || !result.data) throw new Error('Receipt details unavailable');

      const updated = toMembershipPaymentReceipt(result.data, null, receipt);
      setReceipt(updated);
      await AsyncStorage.setItem(receiptKey, JSON.stringify(updated));
    } catch {
      setReceiptNotice('Membership details are unavailable. Please try again.');
    } finally {
      setRefreshingReceipt(false);
    }
  };

  const continueToLogin = async () => {
    try {
      await logout();
    } catch {
      setReceiptNotice('Could not return to login. Please try again.');
    }
  };

  const loadPaymentDetails = async () => {

    setLoading(true);
    setFeeError(false);

    try {

      const storedUser = await AsyncStorage.getItem(
        'userData'
      );

      const token = await AsyncStorage.getItem(
        'authToken'
      );

      const user = JSON.parse(storedUser || 'null');

      if (
        !token ||
        !user?.memberId ||
        !user?.userId ||
        ![2, 5, 6, 7].includes(Number(user.roleId))
      ) {
        throw new Error('Login required');
      }

      setUserData(user);

      const savedReceipt = JSON.parse(await AsyncStorage.getItem(
        getMembershipReceiptKey(user.userId, user.memberId)
      ) || 'null');
      if (savedReceipt?.transactionId) {
        setReceipt(savedReceipt);
        return;
      }

      // Check whether an earlier payment is pending.
      const savedPayment = await AsyncStorage.getItem(
        `pendingRazorpay:${user.userId}`
      );

      if (savedPayment) {
        setPaymentBlocked(true);
        pending.current = JSON.parse(savedPayment);
      }

      // Get current membership fee from backend.
      const fee = await paymentService.getCurrentFee(
        user.roleId
      );

      const currentAmount = Number(fee.data?.amount);

      if (
        !fee.success ||
        !fee.data ||
        !Number.isFinite(currentAmount) ||
        currentAmount <= 0
      ) {
        throw new Error('Membership fee unavailable');
      }

      setFeeAmount(currentAmount);

      const categoryNames = {
        2: MUNICIPAL_ENGINEERS_LABEL,
        5: 'Organisations / Others',
        6: 'Engineering Students',
        7: ' Private/Registered Engineers',
      };

      setMembershipCategory(
        categoryNames[Number(user.roleId)] ||
        fee.data.roleName ||
        user.roleName ||
        'Membership Fee'
      );

    } catch (error) {

      setFeeError(true);

      Alert.alert(
        'Unable to load payment',
        'Please check your login and membership fee.'
      );

    } finally {

      setLoading(false);

    }
  };

  // ==========================================
  // VERIFY PAYMENT WITH BACKEND
  // ==========================================

  const verify = async (details) => {

    if (
      !details?.razorpayOrderId ||
      !details?.razorpayPaymentId ||
      !details?.razorpaySignature
    ) {
      throw new Error('Incomplete payment details');
    }

    setActivating(true);
    const result = await paymentService.verifyPayment({
      razorpayOrderId: details.razorpayOrderId,
      razorpayPaymentId: details.razorpayPaymentId,
      razorpaySignature: details.razorpaySignature,
    });

    if (result?.requiresOrderCheck) return false;
    if (!result?.success) {
      throw new Error('Payment verification pending');
    }

    await finishPayment(result.data, details);
    return true;
  };

  const finishPayment = async (payment, details) => {
    const verifiedReceipt = toMembershipPaymentReceipt(payment ?? {}, details, {
      memberId: userData.memberId,
      memberName: userData.fullName,
      amountInPaise: details.amountInPaise ?? details.amount,
    });
    setPaymentBlocked(true);

    pending.current = null;

    // Local storage cleanup must not change
    // an already successful payment into a failure.
    try {
      await AsyncStorage.setItem(receiptKey, JSON.stringify(verifiedReceipt));
      if (storageKey) {
        await AsyncStorage.removeItem(storageKey);
      }
    } catch {
      // A repeated verification is handled
      // by the backend's idempotent procedure.
    }

    setReceipt(verifiedReceipt);
  };

  // ==========================================
  // RETRY PAYMENT VERIFICATION
  // ==========================================

  const retryVerification = async () => {

    if (busy.current || paymentCompleted) return;

    const details = pending.current;
    if (details?.razorpayOrderId && (!details.razorpayPaymentId || !details.razorpaySignature)) {
      await handleRazorpayPayment(details.razorpayOrderId);
      return;
    }

    if (
      !details?.razorpayOrderId ||
      !details?.razorpayPaymentId ||
      !details?.razorpaySignature
    ) {

      Alert.alert(
        'Payment Status Pending',
        `Order ID: ${details?.razorpayOrderId || 'Unavailable'}\n\n` +
        'Please contact support to confirm your payment status. ' +
        'Do not make another payment until it is confirmed.'
      );

      return;
    }

    busy.current = true;
    setProcessingPayment(true);
    let requiresOrderCheck = false;

    try {

      requiresOrderCheck = !(await verify(details));

    } catch {

      Alert.alert(
        'Verification Pending',
        `Payment ID: ${details.razorpayPaymentId}\n\n` +
        'Please retry verification or contact support. ' +
        'Do not pay again.'
      );

    } finally {

      busy.current = false;
      setProcessingPayment(false);
      setActivating(false);

    }

    if (requiresOrderCheck) await handleRazorpayPayment(details.razorpayOrderId);
  };

  // ==========================================
  // CREATE ORDER AND OPEN RAZORPAY
  // ==========================================

  const handleRazorpayPayment = async (existingOrderId) => {

    if (
      busy.current ||
      (paymentBlocked && !existingOrderId) ||
      paymentCompleted ||
      !userData ||
      !storageKey ||
      (!existingOrderId && (feeError || !Number.isFinite(feeAmount) || feeAmount <= 0))
    ) {
      return;
    }

    busy.current = true;
    setProcessingPayment(true);

    let checkoutStarted = false;

    try {

      // Check persisted payment again before creating
      // another order.
      const existingPayment =
        await AsyncStorage.getItem(storageKey);

      if (existingPayment && !existingOrderId) {

        setPaymentBlocked(true);
        pending.current = JSON.parse(existingPayment);

        Alert.alert(
          'Previous Checkout Found',
          'Use the available payment action to check your saved order.'
        );

        return;
      }

      // STEP 1: Create order using backend API.
      const response = await paymentService.createOrder(
        Number(userData.memberId),
        Number(userData.roleId),
        null,
        existingOrderId
      );

      if (existingOrderId && response?.success && response.data?.receipt) {
        await finishPayment(response.data.receipt, { razorpayOrderId: existingOrderId });
        return;
      }

      const order = response?.data;

      if (
        !response?.success ||
        !order?.orderId ||
        (existingOrderId && order.orderId !== existingOrderId) ||
        !order?.keyId ||
        !Number.isSafeInteger(order.amount) ||
        order.amount <= 0 ||
        order.currency !== 'INR'
      ) {
        throw new Error('Invalid Razorpay order');
      }

      // STEP 2: Confirm server amount matches displayed fee.
      // Razorpay amount is in paise.
      const expectedAmount = Math.round(
        feeAmount * 100
      );

      if (order.amount !== expectedAmount) {

        setFeeAmount(order.amount / 100);

        Alert.alert(
          'Membership Fee Updated',
          'The membership fee has changed. ' +
          'Please review the updated amount before paying.'
        );

        return;
      }

      // STEP 3: Save pending order BEFORE opening checkout.
      const pendingOrder = {
        razorpayOrderId: order.orderId,
        razorpayPaymentId: null,
        razorpaySignature: null,
        amount: order.amount,
      };

      await AsyncStorage.setItem(
        storageKey,
        JSON.stringify(pendingOrder)
      );

      pending.current = pendingOrder;

      setPaymentBlocked(true);

      // STEP 4: Open native Razorpay checkout.
      checkoutStarted = true;

      const payment = await RazorpayCheckout.open({

        key: order.keyId,

        order_id: order.orderId,

        amount: order.amount,

        currency: order.currency,

        name: 'IUEI',

        description: 'Membership Payment',

        prefill: {
          name: userData.fullName || '',
          email: userData.email || '',
          contact: userData.contactNumber || '',
        },

        theme: {
          color: COLORS.primary,
        },

      });

      // STEP 5: Validate Razorpay callback details.
      const details = {
        razorpayOrderId: payment?.razorpay_order_id,
        razorpayPaymentId: payment?.razorpay_payment_id,
        razorpaySignature: payment?.razorpay_signature,
        amount: order.amount,
      };

      if (
        details.razorpayOrderId !== order.orderId ||
        !details.razorpayPaymentId ||
        !details.razorpaySignature
      ) {
        throw new Error('Incomplete checkout response');
      }

      pending.current = details;

      // STEP 6: Persist details for verification recovery.
      // If storage fails, still attempt server verification.
      try {

        await AsyncStorage.setItem(
          storageKey,
          JSON.stringify(details)
        );

      } catch {
        // Payment details remain available in memory.
      }

      // STEP 7: Verify payment and activate membership.
      if (!(await verify(details))) throw new Error('Order requires reconciliation');

    } catch (error) {

      if (checkoutStarted || existingOrderId) {

        setPaymentBlocked(true);

        const paymentId =
          pending.current?.razorpayPaymentId;

        const orderId =
          pending.current?.razorpayOrderId;

        if (paymentId) {

          Alert.alert(
            'Payment Verification Pending',
            `Payment ID: ${paymentId}\n\n` +
            'Please retry verification. Do not pay again.'
          );

        } else {

          Alert.alert(
            'Payment Not Confirmed',
            `Order ID: ${orderId || 'Unavailable'}\n\n` +
            'Select Continue to Payment to check this order with Razorpay.'
          );

        }

      } else {

        Alert.alert(
          'Unable to Create Payment',
          'Please check your connection and try again.'
        );

      }

    } finally {

      busy.current = false;
      setProcessingPayment(false);
      setActivating(false);

    }
  };

  // ==========================================
  // LOADING SCREEN
  // ==========================================

  if (receipt) {
    return (
      <MembershipPaymentReceipt
        receipt={receipt}
        onContinue={continueToLogin}
        onRetry={refreshReceipt}
        refreshing={refreshingReceipt}
        notice={receiptNotice}
      />
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={COLORS.accent}
        />
      </View>
    );
  }

  // ==========================================
  // EXISTING UI DESIGN
  // ==========================================

  return (

    <View style={{ flex: 1 }}>

      <ScrollView style={styles.container}>

        {/* MEMBERSHIP FEE CARD */}

        <Card style={styles.feeCard}>

          <Card.Content>

            <Text style={styles.feeLabel}>
              {membershipCategory ||
                'Membership Registration Fee'}
            </Text>

            {feeError ? (

              <Text
                style={[
                  styles.feeAmount,
                  {
                    color: '#c62828',
                    fontSize: 16,
                  },
                ]}
              >
                Unable to load current fee
              </Text>

            ) : (

              <Text style={styles.feeAmount}>
                ₹{Number(feeAmount).toLocaleString('en-IN')}
              </Text>

            )}

            <Text style={styles.feeYear}>
              One-Time Membership Registration Fee
            </Text>

          </Card.Content>

        </Card>

        {/* PAYMENT METHOD CARD */}

        <Card style={styles.methodCard}>

          <Card.Content>

            <Text style={styles.sectionTitle}>
              Select Payment Method
            </Text>

            <RadioButton.Group
              onValueChange={(value) =>
                setPaymentMethod(value)
              }
              value={paymentMethod}
            >

              <View style={styles.radioItem}>

                <RadioButton value="razorpay" />

                <Text style={styles.radioLabel}>
                  Razorpay (Card / UPI / Net Banking)
                </Text>

              </View>

            </RadioButton.Group>

          </Card.Content>

        </Card>

        {/* PAYMENT ACTION CARD */}

        {paymentMethod === 'razorpay' && (

          <Card style={styles.actionCard}>

            <Card.Content>

              <View style={styles.amountBreakdown}>

                <View style={styles.breakdownRow}>

                  <Text style={styles.breakdownLabel}>
                    {membershipCategory || 'Membership Fee'}
                  </Text>

                  <Text style={styles.breakdownValue}>
                    ₹{Number(feeAmount).toLocaleString('en-IN')}
                  </Text>

                </View>

                <View style={styles.breakdownDivider} />

                <View style={styles.breakdownRow}>

                  <Text style={styles.breakdownTotal}>
                    Base Amount
                  </Text>

                  <Text style={styles.breakdownTotalValue}>
                    ₹{Number(feeAmount).toLocaleString('en-IN')}
                  </Text>

                </View>

              </View>

              <Text style={[styles.infoText, { lineHeight: 21 }]}>
                Applicable Razorpay processing charges and GST will be calculated and added at checkout. The final payable amount will be shown by Razorpay.
              </Text>

              <Text style={styles.infoText}>
                🔒 Secured by Razorpay — Pay via UPI,
                Card or Net Banking
              </Text>

              <Button
                mode="contained"
                onPress={() => handleRazorpayPayment()}
                loading={processingPayment}
                disabled={
                  processingPayment ||
                  feeError ||
                  paymentBlocked ||
                  paymentCompleted
                }
                style={styles.payButton}
                buttonColor={COLORS.primary}
                icon={
                  paymentCompleted
                    ? 'check-circle'
                    : 'credit-card'
                }
              >

                {paymentCompleted
                  ? 'Payment Completed'
                  : activating ? 'Activating your account...' : processingPayment ? 'Processing payment...' : 'Proceed to Payment'}

              </Button>

            </Card.Content>

          </Card>

        )}

        {/* RETRY PAYMENT VERIFICATION */}

        {paymentBlocked && !paymentCompleted && (

          <Button
            mode="outlined"
            disabled={processingPayment}
            onPress={retryVerification}
            style={{ margin: 12 }}
          >
            {pending.current?.razorpayPaymentId && pending.current.razorpaySignature
              ? 'Retry Payment Verification'
              : 'Continue to Payment'}
          </Button>

        )}

        {/* PAYMENT HISTORY */}

        <Button
          mode="text"
          onPress={() =>
            navigation.navigate('PaymentHistory')
          }
          style={styles.historyButton}
        >
          View Payment History
        </Button>

      </ScrollView>

    </View>

  );
};

export default PaymentScreen;
