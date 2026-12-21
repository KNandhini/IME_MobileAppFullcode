import { logError } from '../utils/errorHandler';
import { getSafeErrorMessage } from '../utils/errorHandler';
import { COLORS } from './theme';
import React, { useState, useEffect } from 'react';
import {
  View, ScrollView, TouchableOpacity, ActivityIndicator, Alert, StatusBar, Platform, Modal, Image,
} from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
// "/legacy" gives the stable downloadAsync(url, fileUri, { headers }) API,
// which is what we need for an authenticated file download. Same pattern
// used in PaymentReportsScreen. If your project is on an older Expo SDK
// without this subpath, switch to: import * as FileSystem from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Asset } from 'expo-asset';
import { paymentService } from '../services/paymentService';
import { PaymentHistoryScreenStyles as styles } from './screenStyles';

const NAVY = COLORS.dark;
const GOLD = COLORS.accent;
const HEADER_NAVY = '#1E3A5F';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_MIME = 'application/pdf';

// Put your logo at assets/logo-clean.png (adjust the path if needed)
const LOGO = require('../../assets/logo-clean.png');

// Used only when the backend does not send a GST/tax value.
// Set e.g. 0.18 if GST is charged on top of the fee.
const TAX_RATE = 0;

// ─────────── Invoice helpers ───────────
const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const below100 = (n) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''));
const below1000 = (n) =>
  (n >= 100 ? ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + below100(n % 100);
const intToWords = (num) => {
  let n = num;
  if (n === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(below1000(crore) + ' Crore');
  if (lakh) parts.push(below1000(lakh) + ' Lakh');
  if (thousand) parts.push(below1000(thousand) + ' Thousand');
  if (n) parts.push(below1000(n));
  return parts.join(' ');
};
const amountInWords = (amt) => {
  const rupees = Math.floor(amt);
  const paise = Math.round((amt - rupees) * 100);
  let s = `Rupees ${intToWords(rupees)}`;
  if (paise) s += ` and ${intToWords(paise)} Paise`;
  return s + ' Only';
};
const fmtMoney = (n) =>
  Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDateLong = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Normalises one payment row (camelCase or PascalCase) into invoice fields
const buildInvoiceData = (p, fallbackName) => {
  const amount = Number(p.amount ?? p.Amount ?? 0);
  const tax = Number(p.gst ?? p.Gst ?? p.GST ?? amount * TAX_RATE);
  return {
    txnId: p.paymentId ?? p.PaymentId ?? '',
    amount,
    tax,
    total: amount + tax,
    name: p.memberName ?? p.MemberName ?? (fallbackName || 'Member'),
    memNo: p.membershipNumber ?? p.MembershipNumber ?? '-',
    memStatus: p.membershipStatus ?? p.MembershipStatus ?? '-',
    payStatus: p.paymentStatus ?? p.PaymentStatus ?? 'Success',
    payDate: fmtDateLong(p.paymentDate ?? p.PaymentDate),
  };
};

const PaymentHistoryScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [invoiceSaving, setInvoiceSaving] = useState(false);
  const [invoiceVisible, setInvoiceVisible] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [memberId, setMemberId] = useState(null);
  const [memberName, setMemberName] = useState('');
  const [membershipPayments, setMembershipPayments] = useState([]);
  const [fundraisePayments, setFundraisePayments] = useState([]);

  useEffect(() => {
    bootstrap();
  }, []);

  const bootstrap = async () => {
    try {
      const raw = await AsyncStorage.getItem('userData');
      if (!raw) { setLoading(false); return; }
      const parsed = JSON.parse(raw);
      const id = parsed.memberId || parsed.userId;
      setMemberId(id);
      setMemberName(
        parsed.fullName ?? parsed.FullName ?? parsed.memberName ?? parsed.MemberName ??
        parsed.name ?? parsed.userName ?? ''
      );
      await loadHistory(id);
    } catch (e) {
      console.warn('Bootstrap error:', e);
      setLoading(false);
    }
  };

  const loadHistory = async (id) => {
    setLoading(true);
    const res = await paymentService.getMemberHistory(id);
    if (res?.success && res.data) {
      setMembershipPayments(res.data.membershipPayments || res.data.MembershipPayments || []);
      setFundraisePayments(res.data.fundraisePayments || res.data.FundraisePayments || []);
    } else {
      Alert.alert('Error', res?.message || 'Failed to load payment history.');
    }
    setLoading(false);
  };

  // ── Shared: save a temp file into the device's file manager ──
  //   Android: SAF folder picker → write into the chosen folder.
  //   iOS: share sheet → user taps "Save to Files".
  const saveFileToDevice = async (tempUri, fileName, mime) => {
    if (Platform.OS === 'android') {
      const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission needed',
          'Storage permission is required to save the file. Please try again and allow access.'
        );
        return;
      }

      const fileContent = await FileSystem.readAsStringAsync(tempUri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
        perm.directoryUri,
        fileName.replace(/\.[^/.]+$/, ''),
        mime
      );
      await FileSystem.writeAsStringAsync(destUri, fileContent, {
        encoding: FileSystem.EncodingType.Base64,
      });

      Alert.alert('Saved', `"${fileName}" was saved to the folder you selected.`);
    } else {
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Saved', `"${fileName}" was created, but sharing isn't available on this device.`);
        return;
      }
      await Sharing.shareAsync(tempUri, {
        mimeType: mime,
        dialogTitle: `Save "${fileName}"`,
      });
    }
  };

  // ── Download the .xlsx and save it into the device's file manager ──
  const handleDownloadExcel = async () => {
    if (!memberId) return;

    setExporting(true);
    try {
      const fileName = `IME_MembershipPaymentReport_${memberId}.xlsx`;
      const downloadUrl = paymentService.getExcelDownloadUrl(memberId);

      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        Alert.alert('Not Signed In', 'Please log in again and retry.');
        return;
      }

      const tempUri = FileSystem.cacheDirectory + fileName;
      const downloadResult = await FileSystem.downloadAsync(downloadUrl, tempUri, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (downloadResult.status !== 200) {
        let serverMessage = `HTTP ${downloadResult.status}`;
        try {
          const body = await FileSystem.readAsStringAsync(tempUri);
          if (body) serverMessage = body.slice(0, 300);
        } catch (readErr) { }
        await FileSystem.deleteAsync(tempUri, { idempotent: true });
        throw new Error(serverMessage);
      }

      await saveFileToDevice(tempUri, fileName, XLSX_MIME);
    } catch (err) {
      logError('Excel export error:', err);
      Alert.alert('Export Failed', getSafeErrorMessage(err, 'Could not download the Excel report.'));
    } finally {
      setExporting(false);
    }
  };

  // ── Open the invoice details modal (latest payment selected by default) ──
  const openInvoice = () => {
    setSelectedIndex(membershipPayments.length - 1);
    setInvoiceVisible(true);
  };

  // ── Build the invoice PDF for the selected payment and save it ──
  const handleDownloadInvoicePdf = async (inv) => {
    setInvoiceSaving(true);
    try {
      // Logo → base64 so it renders inside the PDF
      const asset = Asset.fromModule(LOGO);
      await asset.downloadAsync();
      const logoB64 = await FileSystem.readAsStringAsync(asset.localUri || asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const row = (k, v, cls = 'v') => `<tr><td class="k">${k}</td><td class="${cls}">${v}</td></tr>`;

      const html = `
<html><head><meta charset="utf-8"/>
<style>
  body{font-family:Helvetica,Arial,sans-serif;color:#0F172A;margin:0;padding:24px;}
  .wrap{max-width:560px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;}
  .head{background:#1E3A5F;color:#fff;text-align:center;padding:18px 12px;}
  .head img{width:90px;height:90px;background:#fff;border-radius:50%;}
  .head h2{margin:8px 0 2px;font-size:17px;}
  .head p{margin:0;font-size:12px;opacity:.85;}
  .body{padding:20px 26px;}
  .ok{text-align:center;}
  .ok .tick{display:inline-block;width:48px;height:48px;line-height:48px;border-radius:50%;background:#DCFCE7;color:#16A34A;font-size:28px;}
  .ok h1{color:#15803D;font-size:20px;margin:8px 0 2px;}
  .ok small{color:#64748B;}
  .amt{font-size:32px;font-weight:700;text-align:center;margin:12px 0;}
  .dear{color:#1E3A5F;font-weight:700;margin:14px 0 4px;font-size:15px;}
  .msg{font-size:12px;color:#475569;line-height:1.5;}
  table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12.5px;}
  td{padding:9px 0;border-bottom:1px solid #E2E8F0;}
  .k{color:#64748B;}
  .v{text-align:right;font-weight:600;}
  .green{text-align:right;font-weight:700;color:#16A34A;}
  .foot{text-align:center;margin-top:18px;color:#1E3A5F;font-weight:700;font-size:13px;}
</style></head><body><div class="wrap">
  <div class="head">
    <img src="data:image/png;base64,${logoB64}"/>
    <h2>Institution of Urban Engineers India</h2>
    <p>Tamil Nadu Headquarters, Chennai</p>
  </div>
  <div class="body">
    <div class="ok"><div class="tick">&#10003;</div><h1>Payment Invoice</h1><small>Membership payment receipt</small></div>
    <div class="amt">&#8377;${fmtMoney(inv.total)}</div>
    <div class="dear">Dear ${esc(inv.name)},</div>
    <div class="msg">Thank you for enrolling with IUEI. We acknowledge the receipt of your payment of
      &#8377;${fmtMoney(inv.total)} (${esc(amountInWords(inv.total))}) towards the one-time membership admission fee.</div>
    <table>
      ${row('Membership Fee', '&#8377;' + fmtMoney(inv.amount))}
      ${row('Total Paid', '&#8377;' + fmtMoney(inv.total))}
      ${row('Transaction ID', esc(inv.txnId))}
      ${row('Payment Date', esc(inv.payDate))}
      ${row('Payment Status', '&#10003; ' + esc(inv.payStatus), 'green')}
      ${row('Membership Status', esc(inv.memStatus), 'green')}
      ${row('Membership Number', esc(inv.memNo))}
    </table>
    <div class="foot">Team IUEI</div>
  </div>
</div></body></html>`;

      const { uri } = await Print.printToFileAsync({ html });
      const fileName = `IUEI_Invoice_${inv.txnId}.pdf`;
      const tempUri = FileSystem.cacheDirectory + fileName;
      await FileSystem.deleteAsync(tempUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: tempUri });
      await saveFileToDevice(tempUri, fileName, PDF_MIME);
    } catch (err) {
      logError('Invoice error:', err);
      Alert.alert('Invoice Failed', getSafeErrorMessage(err, 'Could not create the invoice.'));
    } finally {
      setInvoiceSaving(false);
    }
  };

  const membershipTotal = membershipPayments.reduce((s, p) => s + (p.amount ?? p.Amount ?? 0), 0);
  const fundraiseTotal = fundraisePayments.reduce((s, p) => s + (p.amount ?? p.Amount ?? 0), 0);

  const formatDate = (d) => {
    if (!d) return '';
    const date = new Date(d);
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  const hasAnyPayments = membershipPayments.length > 0 || fundraisePayments.length > 0;

  // ── No records at all: show a single empty state, no cards, no buttons ──
  if (!hasAnyPayments) {
    return (
      <View style={styles.root}>
        <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />
        <View style={styles.centered}>
          <MaterialCommunityIcons name="file-document-outline" size={48} color="#CBD5E1" />
          <Text style={{ marginTop: 12, fontSize: 16, fontWeight: '700', color: COLORS.dark }}>
            No payment history
          </Text>
          <Text style={{ marginTop: 4, fontSize: 14, color: COLORS.placeholder }}>
            You haven't made any payments yet.
          </Text>
        </View>
      </View>
    );
  }

  const selectedPayment = membershipPayments[selectedIndex];
  const inv = selectedPayment ? buildInvoiceData(selectedPayment, memberName) : null;

  // small helper for the label / value rows inside the modal
  const InvoiceRow = ({ label, value, valueColor, bold = true }) => (
    <View style={{
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
    }}>
      <Text style={{ fontSize: 13, color: '#64748B' }}>{label}</Text>
      <Text
        style={{
          fontSize: 13, fontWeight: bold ? '700' : '400', color: valueColor || '#0F172A',
          flexShrink: 1, textAlign: 'right', marginLeft: 12,
        }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View style={styles.root}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />

      <ScrollView contentContainerStyle={styles.body}>

        {/* ── Membership Payments Card ── */}
        {membershipPayments.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons name="card-account-details-outline" size={20} color={GOLD} />
              <Text style={styles.cardTitle}>Membership Payments</Text>
            </View>

            <View style={styles.tableHeaderRow}>
              <Text style={[styles.th, styles.colSno]}>S.No</Text>
              <Text style={[styles.th, styles.colName]}>Club Name</Text>
              <Text style={[styles.th, styles.colDate]}>Date</Text>
              <Text style={[styles.th, styles.colAmount]}>Amount</Text>
            </View>
            {membershipPayments.map((p, i) => (
              <View key={p.paymentId ?? p.PaymentId ?? i} style={styles.tableRow}>
                <Text style={[styles.td, styles.colSno]}>{p.sNo ?? p.SNo ?? i + 1}</Text>
                <View style={styles.colName}>
                  <Text style={styles.td} numberOfLines={1}>{p.clubName ?? p.ClubName}</Text>
                  <Text style={styles.tdSub} numberOfLines={1}>{p.paymentId ?? p.PaymentId}</Text>
                </View>
                <Text style={[styles.td, styles.colDate]}>{formatDate(p.paymentDate ?? p.PaymentDate)}</Text>
                <Text style={[styles.td, styles.colAmount]}>₹{(p.amount ?? p.Amount ?? 0).toLocaleString('en-IN')}</Text>
              </View>
            ))}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>₹{membershipTotal.toLocaleString('en-IN')}</Text>
            </View>
          </View>
        )}

        {/* ── Fundraise Payments Card ── */}
        {false && fundraisePayments.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons name="hand-heart-outline" size={20} color={GOLD} />
              <Text style={styles.cardTitle}>Fund Payments</Text>
            </View>

            <View style={styles.tableHeaderRow}>
              <Text style={[styles.th, styles.colSno]}>S.No</Text>
              <Text style={[styles.th, styles.colName]}>Fund Name</Text>
              <Text style={[styles.th, styles.colDate]}>Date</Text>
              <Text style={[styles.th, styles.colAmount]}>Amount</Text>
            </View>
            {fundraisePayments.map((p, i) => (
              <View key={p.paymentId ?? p.PaymentId ?? i} style={styles.tableRow}>
                <Text style={[styles.td, styles.colSno]}>{p.sNo ?? p.SNo ?? i + 1}</Text>
                <View style={styles.colName}>
                  <Text style={styles.td} numberOfLines={1}>{p.fundName ?? p.FundName}</Text>
                  <Text style={styles.tdSub} numberOfLines={1}>{p.paymentId ?? p.PaymentId}</Text>
                </View>
                <Text style={[styles.td, styles.colDate]}>{formatDate(p.paymentDate ?? p.PaymentDate)}</Text>
                <Text style={[styles.td, styles.colAmount]}>₹{(p.amount ?? p.Amount ?? 0).toLocaleString('en-IN')}</Text>
              </View>
            ))}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>₹{fundraiseTotal.toLocaleString('en-IN')}</Text>
            </View>
          </View>
        )}

        {/* ── Button 1: Excel ── */}
        <TouchableOpacity
          style={[styles.downloadBtn, exporting && { opacity: 0.7 }]}
          onPress={handleDownloadExcel}
          disabled={exporting}
          activeOpacity={0.85}
        >
          {exporting
            ? <ActivityIndicator size="small" color={COLORS.white} />
            : (
              <>
                <MaterialCommunityIcons name="microsoft-excel" size={18} color={COLORS.white} />
                <Text style={styles.downloadBtnText}>Download Excel Report</Text>
              </>
            )}
        </TouchableOpacity>

        {/* ── Button 2: Invoice (opens details) ── */}
        {membershipPayments.length > 0 && (
          <TouchableOpacity
            style={[styles.downloadBtn, { marginTop: 12 }]}
            onPress={openInvoice}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="receipt" size={18} color={COLORS.white} />
            <Text style={styles.downloadBtnText}>Invoice</Text>
          </TouchableOpacity>
        )}

      </ScrollView>

      {/* ───────────── Invoice details modal ───────────── */}
      <Modal
        visible={invoiceVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setInvoiceVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', maxHeight: '92%' }}>

            {/* Header */}
            <View style={{ backgroundColor: HEADER_NAVY, alignItems: 'center', paddingVertical: 16, paddingHorizontal: 12 }}>
              <TouchableOpacity
                onPress={() => setInvoiceVisible(false)}
                style={{ position: 'absolute', top: 10, right: 10, padding: 4, zIndex: 2 }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialCommunityIcons name="close" size={22} color="#fff" />
              </TouchableOpacity>
              <Image
                source={LOGO}
                style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' }}
                resizeMode="contain"
              />
              <Text style={{ marginTop: 8, fontSize: 15, fontWeight: '700', color: '#fff', textAlign: 'center' }}>
                Institution of Urban Engineers India
              </Text>
              <Text style={{ marginTop: 2, fontSize: 12, color: '#CBD5E1' }}>
                Tamil Nadu Headquarters, Chennai
              </Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 18 }}>

              {/* Payment picker – only when there is more than one payment */}
              {membershipPayments.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 12 }}
                  contentContainerStyle={{ paddingRight: 8 }}
                >
                  {membershipPayments.map((p, i) => {
                    const active = i === selectedIndex;
                    return (
                      <TouchableOpacity
                        key={p.paymentId ?? p.PaymentId ?? i}
                        onPress={() => setSelectedIndex(i)}
                        style={{
                          paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, marginRight: 8,
                          backgroundColor: active ? HEADER_NAVY : '#F1F5F9',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : '#475569' }}>
                          {formatDate(p.paymentDate ?? p.PaymentDate)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {inv && (
                <>
                  {/* Success banner */}
                  <View style={{ alignItems: 'center' }}>
                    <View style={{
                      width: 52, height: 52, borderRadius: 26, backgroundColor: '#DCFCE7',
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      <MaterialCommunityIcons name="check-circle-outline" size={34} color="#16A34A" />
                    </View>
                    <Text style={{ marginTop: 8, fontSize: 20, fontWeight: '800', color: '#15803D' }}>
                      Payment Successful!
                    </Text>
                    <Text style={{ fontSize: 12, color: '#64748B' }}>Membership payment receipt</Text>
                    <Text style={{ marginTop: 8, fontSize: 30, fontWeight: '800', color: '#0F172A' }}>
                      ₹{fmtMoney(inv.total)}
                    </Text>
                  </View>

                  {/* Greeting */}
                  <Text style={{ marginTop: 14, fontSize: 15, fontWeight: '700', color: HEADER_NAVY }}>
                    Dear {inv.name},
                  </Text>
                  <Text style={{ marginTop: 4, fontSize: 12, color: '#475569', lineHeight: 18 }}>
                    Thank you for enrolling with IUEI. We acknowledge the receipt of your payment of
                    {' '}₹{fmtMoney(inv.total)} ({amountInWords(inv.total)}) towards the one-time
                    membership admission fee.
                  </Text>

                  {/* Details */}
                  <View style={{ marginTop: 10 }}>
                    <InvoiceRow label="Membership Fee" value={`₹${fmtMoney(inv.amount)}`} />
                    <InvoiceRow label="Total Paid" value={`₹${fmtMoney(inv.total)}`} />
                    <InvoiceRow label="Transaction ID" value={inv.txnId} />
                    <InvoiceRow label="Payment Date" value={inv.payDate} />
                    <InvoiceRow label="Payment Status" value={`✓ ${inv.payStatus}`} valueColor="#16A34A" />
                    <InvoiceRow label="Membership Status" value={inv.memStatus} valueColor="#16A34A" />
                    <InvoiceRow label="Membership Number" value={inv.memNo} />
                  </View>

                  {/* Download PDF */}
                  <TouchableOpacity
                    onPress={() => handleDownloadInvoicePdf(inv)}
                    disabled={invoiceSaving}
                    activeOpacity={0.85}
                    style={{
                      marginTop: 18, backgroundColor: HEADER_NAVY, borderRadius: 10,
                      paddingVertical: 13, flexDirection: 'row', alignItems: 'center',
                      justifyContent: 'center', opacity: invoiceSaving ? 0.7 : 1,
                    }}
                  >
                    {invoiceSaving
                      ? <ActivityIndicator size="small" color="#fff" />
                      : (
                        <>
                          <MaterialCommunityIcons name="file-download-outline" size={18} color="#fff" />
                          <Text style={{ marginLeft: 8, fontSize: 14, fontWeight: '700', color: '#fff' }}>
                            Download Invoice (PDF)
                          </Text>
                        </>
                      )}
                  </TouchableOpacity>

                  <Text style={{ marginTop: 14, textAlign: 'center', fontSize: 13, fontWeight: '700', color: HEADER_NAVY }}>
                    Team IUEI
                  </Text>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default PaymentHistoryScreen;