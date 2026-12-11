import { COLORS } from './theme';
import React, { useState, useRef, useEffect } from 'react';

import {
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  BackHandler,
  Modal,
  Image,
} from 'react-native';

import { AppText as Text } from '../components/IMEText';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RazorpayCheckout from 'react-native-razorpay';

import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { paymentService } from '../services/paymentService';
import { memberService } from '../services/memberService';
import MembershipPaymentReceipt from './MembershipPaymentReceipt';
import { getMembershipReceiptKey, toMembershipPaymentReceipt } from '../utils/membershipPaymentReceipt';
import { RegistrationPaymentScreenStyles as styles } from './screenStyles';

import logoImage from '../../assets/logo-clean.png';

const RegistrationPaymentScreen = ({ route, navigation }) => {

  // ==========================================
  // ROUTE PARAMETERS
  // ==========================================

  const {
    userId,
    memberId,
    memberName,
    memberEmail,
    profilePhotoUri,
    membershipCategory,
    roleId: routeRoleId,
    paymentToken,
    paymentTokenExpiresAt,
  } = route.params || {};

  const { isAuthenticated, logout } = useAuth();

  const roleId = Number(
    routeRoleId ?? membershipCategory?.roleId
  );

  // ==========================================
  // STATE
  // ==========================================

  const [feeAmount, setFeeAmount] = useState(
    Number(membershipCategory?.amount ?? 0)
  );

  const [profilePhoto, setProfilePhoto] = useState(
    profilePhotoUri ? { uri: profilePhotoUri } : null
  );

  const [processingPayment, setProcessingPayment] =
    useState(false);

  const [receipt, setReceipt] = useState(null);
  const [refreshingReceipt, setRefreshingReceipt] = useState(false);
  const [receiptNotice, setReceiptNotice] = useState(null);

  const [retryNeeded, setRetryNeeded] =
    useState(false);

  const [pendingOrderOnly, setPendingOrderOnly] =
    useState(false);

  const [checkingPending, setCheckingPending] =
    useState(true);

  const [processingLabel, setProcessingLabel] =
    useState('Preparing payment...');

  const busy = useRef(false);
  const pending = useRef(null);
  const completed = useRef(false);
  const verifiedDetails = useRef(null);

  const storageKey = `pendingRazorpay:${userId}`;
  const receiptKey = getMembershipReceiptKey(userId, memberId);

  // ==========================================
  // NAVIGATION AFTER PAYMENT
  // ==========================================

  const goToLogin = () => {

    if (isAuthenticated) {

      // Member already logged in during grace period.
      // Navigate directly to Home Dashboard.

      navigation.reset({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            params: {
              screen: 'Home',
            },
          },
        ],
      });

    } else {

      // New registration or grace period expired.
      // Navigate to Login screen.

      navigation.reset({
        index: 0,
        routes: [
          {
            name: 'Login',
          },
        ],
      });

    }
  };

  // ==========================================
  // CHECK PREVIOUS PENDING PAYMENT
  // ==========================================

  useEffect(() => {

    let active = true;

    (async () => {

      try {

        const storedReceipt = JSON.parse(await AsyncStorage.getItem(receiptKey) || 'null');
        const saved = storedReceipt ? null : JSON.parse(
          await AsyncStorage.getItem(storageKey) || 'null'
        );

        if (active && storedReceipt?.transactionId) {
          completed.current = true;
          setReceipt(storedReceipt);
        } else if (active && saved) {

          pending.current = saved;

          setRetryNeeded(
            Boolean(
              saved.razorpayPaymentId &&
              saved.razorpaySignature
            )
          );

          setPendingOrderOnly(
            !saved.razorpayPaymentId ||
            !saved.razorpaySignature
          );

        }

      } catch {

        if (active) {
          setPendingOrderOnly(true);
        }

      } finally {

        if (active) {
          setCheckingPending(false);
        }

      }

    })();

    return () => {
      active = false;
    };

  }, [receiptKey, storageKey]);

  const paymentCompleted = Boolean(receipt);

  useEffect(() => {
    if (!paymentCompleted) return;

    navigation.setOptions({ headerShown: false, gestureEnabled: false });
    const back = BackHandler.addEventListener('hardwareBackPress', () => navigation.isFocused());
    return () => back.remove();
  }, [navigation, paymentCompleted]);

  const refreshReceipt = async (currentReceipt) => {
    setRefreshingReceipt(true);
    setReceiptNotice(null);
    try {
      const result = verifiedDetails.current
        ? await paymentService.verifyPayment(verifiedDetails.current, paymentToken)
        : await memberService.getProfile(memberId);
      if (!result?.success || !result.data) throw new Error('Receipt details unavailable');

      const updated = toMembershipPaymentReceipt(result.data, verifiedDetails.current, currentReceipt);
      setReceipt(updated);
      await AsyncStorage.setItem(receiptKey, JSON.stringify(updated));
    } catch {
      setReceiptNotice('Membership details are unavailable. Please try again.');
    } finally {
      setRefreshingReceipt(false);
    }
  };

  const continueToLogin = async () => {
    if (isAuthenticated) {
      try {
        await logout();
      } catch {
        setReceiptNotice('Could not return to login. Please try again.');
      }
      return;
    }
    goToLogin();
  };

  // ==========================================
  // PICK PROFILE PHOTO
  // ==========================================

  const pickProfilePhoto = async () => {

    try {

      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== 'granted') {

        Alert.alert(
          'Permission needed',
          'Please allow access to your photo library.'
        );

        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({

          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,

        });

      if (!result.canceled && result.assets?.length > 0) {

        const photo = result.assets[0];

        if (photo.fileSize > 2 * 1024 * 1024) {

          Alert.alert(
            'Photo too large',
            'Choose a profile photo smaller than 2 MB.'
          );

          return;
        }

        setProfilePhoto(photo);
      }

    } catch (error) {

      console.warn(
        'Profile photo selection failed:',
        error
      );

      Alert.alert(
        'Unable to select photo',
        'Please try selecting the photo again.'
      );

    }
  };

  // ==========================================
  // UPLOAD PROFILE PHOTO
  // ==========================================

  const uploadProfilePhoto = async (photoUri, memberId) => {

    try {

      const formData = new FormData();

      formData.append('file', {
        uri: photoUri,
        name: 'profile_photo.jpg',
        type: 'image/jpeg',
      });

      formData.append(
        'memberId',
        memberId.toString()
      );

      const baseUrl = api.defaults.baseURL;

      const response = await fetch(
        `${baseUrl}/File/upload-profile-photo`,
        {
          method: 'POST',
          body: formData,
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {

        console.warn(
          'Profile photo upload rejected:',
          response.status,
          json.message
        );

        return response.status < 500 && json.message
          ? json.message
          : 'The profile photo could not be uploaded. You can update it later from your profile.';
      }

      return null;

    } catch (error) {

      console.warn(
        'Profile photo upload failed:',
        error
      );

      return 'The profile photo could not be uploaded. You can update it later from your profile.';

    }
  };

  // ==========================================
  // VERIFY RAZORPAY PAYMENT
  // ==========================================

  const verify = async (details) => {

    setProcessingLabel('Activating your account...');

    const result = await paymentService.verifyPayment(
      details,
      paymentToken
    );

    if (result?.requiresOrderCheck) return false;
    if (!result?.success) {
      throw new Error('Verification not confirmed');
    }

    await finishPayment(result.data, details);
    return true;
  };

  const finishPayment = async (payment, details) => {

    completed.current = true;

    const nextReceipt = toMembershipPaymentReceipt(payment ?? {}, details, {
      memberId,
      memberName,
      amountInPaise: details.amountInPaise ?? details.amount,
    });
    verifiedDetails.current = details.razorpaySignature ? details : null;

    pending.current = null;

    setRetryNeeded(false);

    setPendingOrderOnly(false);

    // ==========================================
    // CLEAR PENDING PAYMENT AND GRACE DATA
    // ==========================================

    try {

      await AsyncStorage.setItem(receiptKey, JSON.stringify(nextReceipt));
      await AsyncStorage.removeItem(storageKey);

      const grace = JSON.parse(
        await AsyncStorage.getItem('paymentGrace') || 'null'
      );

      if (Number(grace?.memberId) === Number(memberId)) {

        await AsyncStorage.removeItem('paymentGrace');

      }

    } catch (_) {

      // Server remains authoritative.

    }

    // ==========================================
    // UPLOAD OPTIONAL PROFILE PHOTO
    // ==========================================

    let photoError = null;

    if (
      profilePhoto?.uri &&
      profilePhoto.uri !== profilePhotoUri
    ) {

      photoError = await uploadProfilePhoto(
        profilePhoto.uri,
        memberId
      );

    }

    // ==========================================
    // PAYMENT RECEIPT
    // ==========================================
    setReceipt(nextReceipt);
    if (photoError) setReceiptNotice(photoError);
  };

  // ==========================================
  // HANDLE RAZORPAY PAYMENT
  // ==========================================

  const handlePayNow = async () => {

    if (busy.current || completed.current || checkingPending) {
      return;
    }

    // Validate member details.

    if (
      !Number.isInteger(Number(memberId)) ||
      Number(memberId) <= 0 ||
      !Number.isInteger(Number(userId)) ||
      Number(userId) <= 0 ||
      ![2, 5, 6, 7].includes(roleId)
    ) {

      Alert.alert(
        'Payment details missing',
        'Please login to continue payment.'
      );

      return;
    }

    // Validate restricted payment token.

    if (
      paymentToken &&
      !(Date.parse(paymentTokenExpiresAt) > Date.now())
    ) {

      Alert.alert(

        'Payment session expired',

        'Please login again. If you already paid, do not pay again.',

        [
          {
            text: 'OK',
            onPress: goToLogin,
          },
        ]

      );

      return;
    }

    busy.current = true;

    setProcessingLabel('Preparing payment...');

    setProcessingPayment(true);

    let checkoutStarted = false;

    try {

      // ==========================================
      // CHECK EXISTING PENDING PAYMENT
      // ==========================================

      const saved =
        pending.current ||
        JSON.parse(
          await AsyncStorage.getItem(storageKey) || 'null'
        );

      if (saved?.razorpayPaymentId && saved.razorpaySignature) {
        pending.current = saved;
        setRetryNeeded(true);
        if (await verify(saved)) return;
      }

      if (saved) {
        pending.current = saved;
        if (!saved.razorpayOrderId) throw new Error('Pending order ID missing');
      }

      // ==========================================
      // CREATE RAZORPAY ORDER
      // ==========================================

      const response = await paymentService.createOrder(
        memberId,
        roleId,
        paymentToken,
        saved?.razorpayOrderId
      );

      if (saved && response?.success && response.data?.receipt) {
        await finishPayment(response.data.receipt, { razorpayOrderId: saved.razorpayOrderId });
        return;
      }

      const order = response?.data;

      if (
        !response?.success ||
        !order?.orderId ||
        (saved && order.orderId !== saved.razorpayOrderId) ||
        !order?.keyId ||
        order.currency !== 'INR' ||
        !Number.isSafeInteger(order.amount) ||
        order.amount <= 0
      ) {

        throw new Error('Invalid order');

      }

      // Compare original membership fee.
      // Razorpay automatically handles charges and GST.

      if (order.amount !== Math.round(feeAmount * 100)) {

        setFeeAmount(order.amount / 100);

        Alert.alert(

          'Membership fee updated',

          'Please review the updated amount before continuing.'

        );

        return;
      }

      // ==========================================
      // SAVE ORDER BEFORE CHECKOUT
      // ==========================================

      await AsyncStorage.setItem(

        storageKey,

        JSON.stringify({
          razorpayOrderId: order.orderId,
        })

      );

      pending.current = {
        razorpayOrderId: order.orderId,
      };

      checkoutStarted = true;

      setProcessingPayment(false);

      // ==========================================
      // OPEN RAZORPAY CHECKOUT
      // ==========================================

      const data = await RazorpayCheckout.open({

        key: order.keyId,

        order_id: order.orderId,

        // Original membership amount in paise.
        // No manual Razorpay fee or GST calculation.

        amount: order.amount,

        currency: order.currency,

        name: 'IUEI Membership',

        description: 'One-Time Membership Registration Fee',

        prefill: {

          name: memberName || '',

          email: memberEmail || '',

        },

        theme: {

          color: '#A0C878',

        },

      });

      // ==========================================
      // VALIDATE CHECKOUT RESPONSE
      // ==========================================

      setProcessingPayment(true);

      setProcessingLabel('Activating your account...');

      if (
        data?.razorpay_order_id !== order.orderId ||
        !data?.razorpay_payment_id ||
        !data?.razorpay_signature
      ) {

        throw new Error('Incomplete checkout response');

      }

      const details = {

        razorpayOrderId: data.razorpay_order_id,

        razorpayPaymentId: data.razorpay_payment_id,

        razorpaySignature: data.razorpay_signature,
        amountInPaise: order.amount,

      };

      pending.current = details;

      setRetryNeeded(true);

      setPendingOrderOnly(false);

      // Save callback details for retry verification.

      try {

        await AsyncStorage.setItem(

          storageKey,

          JSON.stringify(details)

        );

      } catch (_) {

        // Still attempt server verification.

      }

      // ==========================================
      // VERIFY PAYMENT AND ACTIVATE MEMBERSHIP
      // ==========================================

      if (!(await verify(details))) throw new Error('Order requires reconciliation');

    } catch (error) {

      const status = error?.response?.status;

      console.warn('Payment flow failed', {

        status,

        code: error?.code,

        checkoutStarted,

        hasPaymentId: Boolean(
          pending.current?.razorpayPaymentId
        ),

      });

      if (
        pending.current?.razorpayPaymentId &&
        pending.current?.razorpaySignature
      ) {

        setRetryNeeded(true);

        setPendingOrderOnly(false);

        Alert.alert(

          'Account Activation Pending',

          'Your payment verification could not be confirmed. Please retry verification or contact support. Do not pay again.'

        );

      } else if (pending.current || checkoutStarted) {

        setPendingOrderOnly(true);

        Alert.alert(

          status === 409 ? 'Payment Status Pending' : 'Checkout Incomplete',

          `Order ID: ${pending.current?.razorpayOrderId || 'Unavailable'}\n\n` +
          'Select Continue to Payment to check this order with Razorpay.'

        );

      } else {

        Alert.alert(

          'Unable to continue',

          'Please check your connection and try again.'

        );

      }

    } finally {

      busy.current = false;

      setProcessingPayment(false);

    }
  };

  // ==========================================
  // UI DESIGN
  // ==========================================

  if (receipt) {
    return (
      <MembershipPaymentReceipt
        receipt={receipt}
        onContinue={continueToLogin}
        onRetry={isAuthenticated || verifiedDetails.current ? () => refreshReceipt(receipt) : undefined}
        refreshing={refreshingReceipt}
        notice={receiptNotice}
      />
    );
  }

  return (

    <View style={{ flex: 1 }}>

      {/* Processing Overlay */}

      {processingPayment && (

        <Modal
          visible
          transparent
          animationType="fade"
        >

          <View style={styles.processingOverlay}>

            <View style={styles.processingBox}>

              <ActivityIndicator
                size="large"
                color={COLORS.accent}
              />

              <Text style={styles.processingText}>

                {processingLabel}

              </Text>

            </View>

          </View>

        </Modal>

      )}

      <ScrollView

        style={styles.container}

        keyboardShouldPersistTaps="handled"

      >

        {/* PROFILE PHOTO SECTION */}

        <View style={[styles.section, { marginTop: 10 }]}>

          <Text style={styles.sectionTitle}>

            Profile Photo

          </Text>

          <View style={styles.photoRow}>

            <TouchableOpacity

              onPress={pickProfilePhoto}

              activeOpacity={0.8}

              disabled={processingPayment}

            >

              {profilePhoto ? (

                <Image

                  source={{ uri: profilePhoto.uri }}

                  style={styles.photoPreview}

                />

              ) : (

                <View style={styles.photoPlaceholder}>

                  <Text style={styles.photoPlaceholderIcon}>

                    👤

                  </Text>

                </View>

              )}

              <View style={styles.photoBadge}>

                <Text style={styles.photoBadgeText}>

                  ✏️

                </Text>

              </View>

            </TouchableOpacity>

            <View style={styles.photoInfo}>

              <Text style={styles.photoInfoTitle}>

                {profilePhoto
                  ? 'Photo selected'
                  : 'No photo selected'}

              </Text>

              <Text style={styles.photoInfoHint}>

                Tap the avatar to upload your photo

              </Text>

              {!profilePhoto && (

                <Text style={styles.photoOptional}>

                  (Optional — you can add it later)

                </Text>

              )}

            </View>

          </View>

        </View>

        {/* MEMBERSHIP FEE CARD */}

        <View style={styles.feeCard}>

          <Text style={styles.feeLabel}>

            One-Time Membership Registration Fee

          </Text>

          <Text style={styles.feeAmount}>

            ₹{feeAmount?.toFixed(2)}

          </Text>

          <Text style={styles.feeNote}>

            Pay securely via Razorpay — UPI, Card, Net Banking

          </Text>

        </View>

        {/* PAYMENT METHOD */}

        <View style={styles.section}>

          <Text style={styles.sectionTitle}>

            Payment Method

          </Text>

          <View style={styles.razorpayBadge}>

            <Image

              source={logoImage}

              style={{
                width: 32,
                height: 32,
                resizeMode: 'contain',
              }}

            />

            <View style={{ flex: 1, marginLeft: 12 }}>

              <Text style={styles.razorpayTitle}>

                Razorpay Secure Payment

              </Text>

              <Text style={styles.razorpaySubtitle}>

                UPI • Debit/Credit Card • Net Banking

              </Text>

            </View>

            <View style={styles.razorpayActive}>

              <Text style={styles.razorpayActiveText}>

                ✓

              </Text>

            </View>

          </View>

        </View>

        {/* PAYMENT SUMMARY */}

        <View style={styles.section}>

          <View style={styles.breakdownRow}>

            <Text style={styles.breakdownLabel}>

              Membership Fee

            </Text>

            <Text style={styles.breakdownValue}>

              ₹{feeAmount?.toFixed(2)}

            </Text>

          </View>

          <View style={styles.breakdownDivider} />

          <View style={styles.breakdownRow}>

            <Text style={styles.breakdownTotal}>

              Base Amount

            </Text>

            <Text style={styles.breakdownTotalValue}>

              ₹{feeAmount?.toFixed(2)}

            </Text>

          </View>

        </View>

        {/* RAZORPAY CHARGES INFORMATION */}

        <View style={styles.section}>

          <Text
            style={[
              styles.breakdownLabel,
              { lineHeight: 21 },
            ]}
          >

            Applicable Razorpay processing charges and GST
            will be calculated and added at checkout.
            The final payable amount will be shown by Razorpay.

          </Text>

        </View>

        {/* PAYMENT / CONTINUE BUTTON */}

        <TouchableOpacity

          style={styles.button}

          onPress={handlePayNow}

          disabled={
            checkingPending ||
            processingPayment
          }

        >

          <Text style={styles.buttonText}>

            {checkingPending
                ? 'Checking Payment...'

                : retryNeeded
                  ? 'Retry Verification'

                  : pendingOrderOnly
                    ? 'Continue to Payment'

                    : 'Proceed to Payment'}

          </Text>

        </TouchableOpacity>

        {/* BACK TO HOME / LOGIN */}

        <TouchableOpacity

          style={styles.backLink}

          onPress={goToLogin}

          disabled={processingPayment}

        >

          <Text
            style={[
              styles.backLinkText,
              { marginBottom: 10 },
            ]}
          >

            {isAuthenticated

              ? '← Back to Home'

              : '← Back to Login'}

          </Text>

        </TouchableOpacity>

      </ScrollView>

    </View>

  );
};

export default RegistrationPaymentScreen;
