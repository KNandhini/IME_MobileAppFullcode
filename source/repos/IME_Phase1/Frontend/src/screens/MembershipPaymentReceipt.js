import React from 'react';
import { Image, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText as Text } from '../components/IMEText';
import logo from '../../assets/logo-clean.png';

const navy = '#0B2853';
const green = '#087C17';
const divider = '#CFD4DC';
const unavailable = 'Unavailable';
const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const smallNumbers = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const scales = [
  [10000000, 'Crore'],
  [100000, 'Lakh'],
  [1000, 'Thousand'],
  [100, 'Hundred'],
];

function numberInWords(value) {
  if (value < 20) return smallNumbers[value];
  if (value < 100) {
    const remainder = value % 10;
    return tens[Math.floor(value / 10)] + (remainder ? ` ${smallNumbers[remainder]}` : '');
  }

  const [size, label] = scales.find(([size]) => value >= size);
  const remainder = value % size;
  return `${numberInWords(Math.floor(value / size))} ${label}` +
    (remainder ? ` ${numberInWords(remainder)}` : '');
}

function amountInWords(paise) {
  const rupees = Math.floor(paise / 100);
  const remainder = paise % 100;
  return `Rupees ${numberInWords(rupees)}` +
    (remainder ? ` and ${numberInWords(remainder)} Paise` : '') + ' Only';
}

function ReceiptRow({ label, value, positive }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, positive && styles.positive]}>{value}</Text>
    </View>
  );
}

export default function MembershipPaymentReceipt({
  receipt, onContinue, onRetry, refreshing, notice,
}) {
  const { amountInPaise, memberName, professionalTitle, transactionId,
    paymentDate, membershipStatus, membershipNumber } = receipt;
  const active = membershipStatus?.toLowerCase() === 'active';
  const formattedAmount = Number.isSafeInteger(amountInPaise) && amountInPaise > 0
    ? money.format(amountInPaise / 100)
    : null;
  const date = paymentDate ? new Date(paymentDate) : null;
  const name = [professionalTitle, memberName].filter(Boolean).join(' ');
  const canRefreshMembership = !active || !membershipNumber;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Image source={logo} style={styles.logo} resizeMode="contain" />
            <Text style={styles.institution}>Institution of Urban Engineers India</Text>
            <Text style={styles.headquarters}>Tamil Nadu Headquarters, Chennai</Text>
          </View>

          <View style={styles.body}>
            <View style={styles.summary}>
              <View style={styles.check}>
                <MaterialCommunityIcons name="check-circle-outline" size={52} color={green} />
              </View>
              <Text accessibilityRole="header" style={styles.title}>Payment Successful!</Text>
              <Text style={styles.subtitle}>
                {active ? 'Membership activated successfully' : 'Membership payment verified'}
              </Text>
              {formattedAmount && <Text style={styles.amount}>{formattedAmount}</Text>}
            </View>

            <View style={styles.acknowledgement}>
              <Text style={styles.greeting}>{name ? `Dear ${name},` : 'Dear Member,'}</Text>
              <Text style={styles.message}>
                {formattedAmount
                  ? `Thank you for enrolling with IUEI. We acknowledge the receipt of your payment of ${formattedAmount} (${amountInWords(amountInPaise)}) towards the one-time membership admission fee.`
                  : 'Thank you for enrolling with IUEI. We acknowledge receipt of your payment towards the one-time membership admission fee.'}
              </Text>
            </View>

            <ReceiptRow label="Transaction ID" value={transactionId} />
            <ReceiptRow label="Payment Date" value={date && !isNaN(date) ? dateFormat.format(date) : unavailable} />
            <ReceiptRow label="Payment Status" value="✓ Successful" positive />
            <ReceiptRow label="Membership Status" value={membershipStatus || unavailable} positive={active} />
            {active && <ReceiptRow label="Membership Number" value={membershipNumber || unavailable} />}

            {notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
            {canRefreshMembership && onRetry && (
              <TouchableOpacity accessibilityRole="button" onPress={onRetry} disabled={refreshing} style={styles.retry}>
                <Text style={styles.retryText}>{refreshing ? 'Checking membership…' : 'Retry Membership Details'}</Text>
              </TouchableOpacity>
            )}
            {canRefreshMembership && !onRetry && (
              <Text style={styles.notice}>Sign in to check your membership details.</Text>
            )}

            <TouchableOpacity accessibilityRole="button" onPress={onContinue} style={styles.continueButton}>
              <MaterialCommunityIcons name="login-variant" size={25} color="#FFF" />
              <Text style={styles.continueText}>Continue to Login</Text>
            </TouchableOpacity>

            <View style={styles.footer}>
              <View style={styles.footerLine}>
                <MaterialCommunityIcons name="account-group-outline" size={29} color={navy} />
                <Text style={styles.team}>Team IUEI</Text>
              </View>
              <View style={styles.footerLine}>
                <MaterialCommunityIcons name="email-outline" size={21} color="#005ACF" />
                <Text style={styles.email}>imeindia2026@gmail.com</Text>
              </View>
            </View>
            <View style={[styles.footerLine, styles.security]}>
              <MaterialCommunityIcons name="shield-check-outline" size={26} color={green} />
              <Text style={styles.securityText}>
                Secure payment powered by <Text style={styles.razorpay}>Razorpay</Text>
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { padding: 10, alignItems: 'center' },
  card: {
    width: '100%', maxWidth: 560, backgroundColor: '#FFF',
    borderRadius: 20, borderWidth: 1, borderColor: '#E1E5EA', overflow: 'hidden',
  },
  header: { alignItems: 'center', backgroundColor: navy, padding: 16 },
  logo: { height: 83, width: 83, marginBottom: 5 },
  institution: { color: '#FFF', fontWeight: '800', fontSize: 20, textAlign: 'center' },
  headquarters: { color: '#FFF', fontSize: 15, textAlign: 'center', marginTop: 5 },
  body: { paddingHorizontal: 17, paddingBottom: 16 },
  summary: { alignItems: 'center', paddingVertical: 15 },
  check: {
    width: 72, height: 72, alignItems: 'center', justifyContent: 'center',
    borderRadius: 36, backgroundColor: '#D9F6D7', marginBottom: 4,
  },
  title: { color: green, fontSize: 27, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#394150', fontSize: 16, textAlign: 'center', marginTop: 3 },
  amount: { color: '#101114', fontSize: 32, fontWeight: '800', marginTop: 9, textAlign: 'center' },
  acknowledgement: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: divider, paddingVertical: 11 },
  greeting: { color: navy, fontSize: 20, fontWeight: '800', marginBottom: 4 },
  message: { color: '#101114', fontSize: 15, lineHeight: 21 },
  row: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderColor: divider,
  },
  label: { flex: 1, color: '#394150', fontSize: 15 },
  value: { flex: 1.2, color: '#101114', fontSize: 15, fontWeight: '700', textAlign: 'right' },
  positive: { color: green },
  notice: { color: '#394150', fontSize: 14, marginTop: 10, textAlign: 'center' },
  retry: { alignSelf: 'center', padding: 12 },
  retryText: { color: navy, fontSize: 14, fontWeight: '700' },
  continueButton: {
    flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center',
    padding: 12, marginTop: 18, borderRadius: 12, backgroundColor: navy,
  },
  continueText: { flexShrink: 1, textAlign: 'center', color: '#FFF', fontWeight: '800', fontSize: 19 },
  footer: { paddingVertical: 13, gap: 5 },
  footerLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  team: { color: navy, fontSize: 21, fontWeight: '800' },
  email: { flexShrink: 1, color: '#005ACF', fontSize: 16 },
  security: { borderTopWidth: 1, borderColor: divider, paddingTop: 12 },
  securityText: { flexShrink: 1, color: '#394150', textAlign: 'center', fontSize: 14 },
  razorpay: { color: '#102477', fontWeight: '800', fontStyle: 'italic' },
});
