import { COLORS } from './theme';
import React, { useState, useRef } from 'react';
import { View, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Modal, Image } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RazorpayCheckout from 'react-native-razorpay';
import api from '../utils/api';
import { paymentService } from '../services/paymentService';
import { RegistrationPaymentScreenStyles as styles } from './screenStyles';
import logoImage from '../../assets/logo-clean.png';

const RegistrationPaymentScreen = ({ route, navigation }) => {
  const { userId, memberId, memberName, memberEmail, profilePhotoUri,
    membershipCategory, roleId: routeRoleId, paymentToken, paymentTokenExpiresAt } = route.params || {};
  const roleId = Number(routeRoleId ?? membershipCategory?.roleId);
  const [feeAmount, setFeeAmount] = useState(Number(membershipCategory?.amount ?? 0));
  const [profilePhoto, setProfilePhoto] = useState(profilePhotoUri ? { uri: profilePhotoUri } : null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [retryNeeded, setRetryNeeded] = useState(false);
  const busy = useRef(false);
  const pending = useRef(null);
  const completed = useRef(false);
  const storageKey = `pendingRazorpay:${userId}`;
  const goToLogin = () => navigation.replace('Login');

  const pickProfilePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please allow access to your photo library.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets?.length > 0) {
        const photo = result.assets[0];
        if (photo.fileSize > 2 * 1024 * 1024) {
          Alert.alert('Photo too large', 'Choose a profile photo smaller than 2 MB.');
          return;
        }
        setProfilePhoto(photo);
      }
    } catch (error) {
      console.warn('Profile photo selection failed:', error);
      Alert.alert('Unable to select photo', 'Please try selecting the photo again.');
    }
  };

  const uploadProfilePhoto = async (photoUri, memberId) => {
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: photoUri,
        name: 'profile_photo.jpg',
        type: 'image/jpeg',
      });
      formData.append('memberId', memberId.toString());

      const baseUrl = api.defaults.baseURL;
      const response = await fetch(`${baseUrl}/File/upload-profile-photo`, {
        method: 'POST',
        body: formData,
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        console.warn('Profile photo upload rejected:', response.status, json.message);
        return response.status < 500 && json.message
          ? json.message
          : 'The profile photo could not be uploaded. You can update it later from your profile.';
      }
      return null;
    } catch (e) {
      console.warn('Profile photo upload failed:', e);
      return 'The profile photo could not be uploaded. You can update it later from your profile.';
    }
  };

  const verify = async (details) => {
    debugger;
    const result = await paymentService.verifyPayment(details, paymentToken);
    if (!result?.success) throw new Error('Verification not confirmed');
    completed.current = true;
    pending.current = null;
    setRetryNeeded(false);
    // A storage or photo failure must not turn a verified payment into a failure.
    try {
      await AsyncStorage.removeItem(storageKey);
      const grace = JSON.parse(await AsyncStorage.getItem('paymentGrace') || 'null');
      if (Number(grace?.memberId) === Number(memberId)) await AsyncStorage.removeItem('paymentGrace');
    } catch (_) { /* Server remains authoritative. */ }
    let photoError = null;
    if (profilePhoto?.uri && profilePhoto.uri !== profilePhotoUri) {
      photoError = await uploadProfilePhoto(profilePhoto.uri, memberId);
    }
    Alert.alert('Registration Complete!',
      `Payment verified!\nPayment ID: ${details.razorpayPaymentId}\n\nYour membership is now active. Please login again.${photoError ? '\n\n' + photoError : ''}`,
      [{ text: 'Login Now', onPress: goToLogin }], { cancelable: false });
  };

  const handlePayNow = async () => {
    debugger;
    if (busy.current || completed.current) return;
    if (!Number.isInteger(Number(memberId)) || Number(memberId) <= 0 ||
      !Number.isInteger(Number(userId)) || Number(userId) <= 0 || ![2, 5, 6].includes(roleId)) {
      Alert.alert('Payment details missing', 'Please login to continue payment.');
      return;
    }
    if (paymentToken && !(Date.parse(paymentTokenExpiresAt) > Date.now())) {
      Alert.alert('Payment session expired', 'Please login again. If you already paid, do not pay again.',
        [{ text: 'Login', onPress: goToLogin }]);
      return;
    }
    busy.current = true;
    setProcessingPayment(true);
    let checkoutStarted = false;
    try {
      const saved = pending.current || JSON.parse(await AsyncStorage.getItem(storageKey) || 'null');
      if (saved) {
        if (saved.razorpayPaymentId && saved.razorpaySignature) {
          pending.current = saved;
          setRetryNeeded(true);
          await verify(saved);
        } else {
          Alert.alert('Payment status unknown', `Please contact support to confirm order ${saved.razorpayOrderId} before paying again.`);
        }
        return;
      }
      debugger;
      const response = await paymentService.createOrder(memberId, roleId, paymentToken);
      debugger;
      const order = response?.data;
      if (!response?.success || !order?.orderId || !order?.keyId || order.currency !== 'INR' ||
        !Number.isSafeInteger(order.amount) || order.amount <= 0) throw new Error('Invalid order');
      if (order.amount !== Math.round(feeAmount * 100)) {
        setFeeAmount(order.amount / 100);
        Alert.alert('Membership fee updated', 'Please review the updated amount before continuing.');
        return;
      }
      // Persist order before checkout, so an interrupted callback cannot silently start another payment.
      await AsyncStorage.setItem(storageKey, JSON.stringify({ razorpayOrderId: order.orderId }));
      checkoutStarted = true;
      setProcessingPayment(false);
      debugger;
      const data = await RazorpayCheckout.open({
        key: order.keyId, order_id: order.orderId, amount: order.amount,
        currency: order.currency, name: 'IUEI Membership',
        description: 'One-Time Membership Registration Fee',
        prefill: { name: memberName || '', email: memberEmail || '' },
        theme: { color: '#A0C878' },
      });
      debugger;
      setProcessingPayment(true);
      if (data?.razorpay_order_id !== order.orderId || !data?.razorpay_payment_id || !data?.razorpay_signature) {
        throw new Error('Incomplete checkout response');
      }
      const details = {
        razorpayOrderId: data.razorpay_order_id,
        razorpayPaymentId: data.razorpay_payment_id, razorpaySignature: data.razorpay_signature
      };
      pending.current = details;
      setRetryNeeded(true);
      try {
        await AsyncStorage.setItem(storageKey, JSON.stringify(details));
      } catch (_) { /* Still attempt server verification. */ }
      await verify(details);
    } catch (error) {
      debugger;

      console.log('PAYMENT DEBUG ERROR:', {
        memberId,
        roleId,
        code: error?.code,
        message: error?.message,
        nativeError: error?.response ? undefined : (typeof error?.request?._response === 'string' ? error.request._response.slice(0, 500) : undefined),
        status: error?.response?.status,
        hasResponse: !!error?.response,
        checkoutStarted,
        baseURL: error?.config?.baseURL,
        url: error?.config?.url,
        timeout: error?.config?.timeout,
      });

      const code = error?.code ?? error?.response?.status ?? 'UNKNOWN';
      const description = String(error?.description || error?.safeMessage || error?.message || 'Unknown payment error').slice(0, 500);
      console.warn('Razorpay Payment Error:', { code, description, checkoutStarted });
      const message = `Error Code: ${code}\n\nDescription: ${description}`;
      if (pending.current || checkoutStarted) {
        Alert.alert('Razorpay Payment Error', message + '\n\nDo not pay again until the order status is confirmed.');
      } else {
        Alert.alert('Unable to continue', message);
      }
    } finally {
      busy.current = false;
      setProcessingPayment(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>

      {/* Processing overlay */}
      {processingPayment && (
        <Modal visible transparent animationType="fade">
          <View style={styles.processingOverlay}>
            <View style={styles.processingBox}>
              <ActivityIndicator size="large" color={COLORS.accent} />
              <Text style={styles.processingText}>Activating your account...</Text>
            </View>
          </View>
        </Modal>
      )}

      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">

        {/* Header */}

        {/* Profile Photo Section */}
        <View style={[styles.section, { marginTop: 10 }]}>
          <Text style={styles.sectionTitle}>Profile Photo</Text>
          <View style={styles.photoRow}>
            <TouchableOpacity onPress={pickProfilePhoto} activeOpacity={0.8}>
              {profilePhoto ? (
                <Image source={{ uri: profilePhoto.uri }} style={styles.photoPreview} />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Text style={styles.photoPlaceholderIcon}>👤</Text>
                </View>
              )}
              <View style={styles.photoBadge}>
                <Text style={styles.photoBadgeText}>✏️</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.photoInfo}>
              <Text style={styles.photoInfoTitle}>
                {profilePhoto ? 'Photo selected' : 'No photo selected'}
              </Text>
              <Text style={styles.photoInfoHint}>Tap the avatar to upload your photo</Text>
              {!profilePhoto && (
                <Text style={styles.photoOptional}>(Optional — you can add it later)</Text>
              )}
            </View>
          </View>
        </View>

        {/* Fee Card */}
        <View style={styles.feeCard}>
          <Text style={styles.feeLabel}>One-Time Membership Registration Fee</Text>
          <Text style={styles.feeAmount}>₹{feeAmount?.toFixed(2)}</Text>
          <Text style={styles.feeNote}>Pay securely via Razorpay — UPI, Card, Net Banking</Text>
        </View>

        {/* Payment Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Payment Method</Text>
          <View style={styles.razorpayBadge}>
            <Image
              source={logoImage}
              style={{ width: 32, height: 32, resizeMode: 'contain' }}
            />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.razorpayTitle}>Razorpay Secure Payment</Text>
              <Text style={styles.razorpaySubtitle}>UPI • Debit/Credit Card • Net Banking</Text>
            </View>
            <View style={styles.razorpayActive}>
              <Text style={styles.razorpayActiveText}>✓</Text>
            </View>
          </View>
        </View>

        {/* Amount breakdown */}
        <View style={styles.section}>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>Membership Fee</Text>
            <Text style={styles.breakdownValue}>₹{feeAmount?.toFixed(2)}</Text>
          </View>
          <View style={styles.breakdownDivider} />
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownTotal}>Total Payable</Text>
            <Text style={styles.breakdownTotalValue}>₹{feeAmount?.toFixed(2)}</Text>
          </View>
        </View>

        {/* Pay Button */}
        <TouchableOpacity style={styles.button} onPress={handlePayNow} disabled={processingPayment || completed.current}>
          <Text style={styles.buttonText}>{retryNeeded ? 'Retry Verification' : `Pay ₹${feeAmount.toFixed(2)} via Razorpay`}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.backLink} onPress={goToLogin}>
          <Text style={[styles.backLinkText, { marginBottom: 10 }]}>← Back to Login</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
};



export default RegistrationPaymentScreen;