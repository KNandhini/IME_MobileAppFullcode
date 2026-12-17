import { logError } from '../utils/errorHandler';
import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React, { useState, useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { View, FlatList, RefreshControl, Image, TouchableOpacity, ScrollView, ActivityIndicator, Modal, Platform, KeyboardAvoidingView, Animated, Alert, StatusBar } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '../components/IMEText';
import { supportService } from '../services/supportService';
import { memberService } from '../services/memberService';
import { feedService } from '../services/feedService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
// At the top of AddSupportScreen, import:
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { clubService } from '../services/clubService';
import { BASE_URL } from '../utils/api';  // ✅ add this
import api from '../utils/api';
import { SupportScreenDd as dd, SupportScreenDp as dp, SupportScreenFld as fld, SupportScreenInp as inp, SupportScreenAtt as att, SupportScreenFs as fs, SupportScreenS as s } from './screenStyles';
import ListSearchBar from '../components/ListSearchBar';
import { getSafeErrorMessage } from '../utils/errorHandler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DOBField from '../components/DOBField';
import * as FileSystem from 'expo-file-system/legacy';
// ── Constants ─────────────────────────────────────────────────────────────────
// Categories are loaded from API (tbl_SupportCategory). These are fallbacks only.
const FALLBACK_CATEGORIES = [
  { label: 'Technical', value: 1 },
  { label: 'Legal', value: 2 },
  { label: 'Health', value: 3 },
  { label: 'Financial', value: 4 },
  { label: 'Higher Education', value: 5 },
];
const PRIMARY = '#000000';
const ACCENT = '#2E86DE';
// Temporary: support categories under development
// Existing functionality is kept and can be enabled later.
const UNDER_DEVELOPMENT_SUPPORTS = [
  'Technical',
  'Legal',
  'Health',
  'Financial',
  'Higher Education',
];

const isUnderDevelopment = (categoryName) =>
  UNDER_DEVELOPMENT_SUPPORTS.includes(
    String(categoryName || '').trim()
  );
// Explicit error-state override — applied on top of whatever the shared
// stylesheet provides (dd.triggerError / dp.triggerError / inp.errored) so
// every required field is guaranteed to show the red highlight, not just
// the ones where the shared style happens to be wired up correctly.
const ERROR_STYLE = {
  borderWidth: 1.5,
  borderColor: COLORS.danger,
  backgroundColor: '#FEF2F2',
};

const getUserId = async () => {
  const userData = await AsyncStorage.getItem('userData');

  if (!userData) return null;

  const parsed = JSON.parse(userData);

  return parsed.userId || parsed.memberId || null;
};
const getUserRole = async () => {
  const userData = await AsyncStorage.getItem('userData');
  if (!userData) return null;

  const parsed = JSON.parse(userData);

  // adjust based on your API response
  return parsed.roleName || parsed.role || null;
};
const API_BASE = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');

// filePath from the server is a raw disk path like "Uploads\Clubs-11\xyz.jpg" —
// convert it into a URL the app can actually load/display.
const toPublicUrl = (filePath) => {
  if (!filePath) return null;
  if (filePath.startsWith('http')) return filePath;
  const idx = filePath.indexOf('Uploads\\');
  if (idx === -1) return filePath;
  const relative = filePath.substring(idx).replace(/\\/g, '/');
  return `${API_BASE}/${relative}`;
};

// ✅ FIX: Resolve an attachment's URL the same way SupportDetailScreen does —
// prefer the raw filePath (converted to a proper URL), fall back to the
// service helper (by attachmentId) only if filePath isn't present on the record.
const getAttachmentSrc = (a) =>
  toPublicUrl(a.filePath) ?? supportService.getAttachmentUrl(a.attachmentId);

const TITLE_ALLOWED = /^[a-zA-Z0-9 \-.,]*$/;

const getInitial = (name) => (name || '?').charAt(0).toUpperCase();

const formatDate = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// ── Scrollable Dropdown ───────────────────────────────────────────────────────
// Uses a full-screen Modal so the list is always scrollable regardless of
// position in the form.
function Dropdown({ label, options, value, onChange, placeholder = 'Select…', error, loading }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (

    <View style={dd.wrapper}>
      <Text style={dd.label}>{label}</Text>

      <TouchableOpacity
        style={[dd.trigger, !!error && dd.triggerError, !!error && ERROR_STYLE]}
        onPress={() => !loading && setOpen(true)}
        activeOpacity={0.8}
      >
        {loading ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}

        <Text style={[dd.triggerText, !selected && dd.placeholder]}>
          {loading ? 'Loading…' : selected ? selected.label : placeholder}
        </Text>

        <Text style={dd.chevron}>▼</Text>
      </TouchableOpacity>

      {!!error && <Text style={dd.errorText}>{error}</Text>}

      {/* FULL SCREEN MODAL */}
      <Modal visible={open} transparent animationType="slide">
        <TouchableOpacity style={dd.overlay} onPress={() => setOpen(false)} />

        <View style={dd.sheet}>
          <View style={dd.sheetHeader}>
            <Text style={dd.sheetTitle}>{label}</Text>
            <TouchableOpacity onPress={() => setOpen(false)}>
              <Text style={dd.sheetClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={options}
            keyExtractor={(o) => String(o.value)}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[dd.option, item.value === value && dd.optionActive]}
                onPress={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
              >
                <Text style={[dd.optionText, item.value === value && dd.optionTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            )}
            style={{ flexGrow: 1 }}
            contentContainerStyle={{ paddingBottom: 40 }}
            showsVerticalScrollIndicator={true}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            maxToRenderPerBatch={20}
          />
        </View>
      </Modal>
    </View>
  );
}


// ── Field wrapper ─────────────────────────────────────────────────────────────
function Field({ label, required, children, error, hint, charCount, maxChars }) {
  const over = maxChars != null && charCount > maxChars;
  return (
    <View style={fld.wrapper}>
      <View style={fld.labelRow}>
        <Text style={fld.label}>
          {label}{required && <Text style={fld.req}> *</Text>}
        </Text>
        {maxChars != null && (
          <Text style={[fld.counter, over && fld.counterOver]}>
            {charCount ?? 0}/{maxChars}
          </Text>
        )}
      </View>
      {children}
      {!!hint && !error && <Text style={fld.hint}>{hint}</Text>}
      {!!error && <Text style={fld.error}>{error}</Text>}
    </View>
  );
}


// ── Styled TextInput ──────────────────────────────────────────────────────────
function StyledInput({ hasError, multiline, style, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      style={[
        inp.base,
        multiline && inp.multiline,
        focused && inp.focused,
        hasError && inp.errored,
        hasError && ERROR_STYLE,
        style,
      ]}
      placeholderTextColor={COLORS.placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      {...props}
    />
  );
}


// ── Attachment pill ───────────────────────────────────────────────────────────
function AttachmentPill({ name, onRemove }) {
  const isPdf = name?.toLowerCase().endsWith('.pdf');
  return (
    <View style={att.pill}>
      <Text style={att.icon}>{isPdf ? '📄' : '🎬'}</Text>
      <Text style={att.name} numberOfLines={1}>{name}</Text>
      <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={att.remove}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}


// ── Full-screen Add Support Form ──────────────────────────────────────────────
function AddSupportScreen({ visible, onClose, onSubmit, editItem, preloadedMembers = [], preloadedMembersLoading = false }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const [clubs, setClubs] = useState([]);
  const [clubsLoading, setClubsLoading] = useState(false);
  const [members, setMembers] = useState(preloadedMembers);
  const [membersLoading, setMembersLoading] = useState(preloadedMembersLoading);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [errors, setErrors] = useState({});
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [fileViewer, setFileViewer] = useState({ visible: false, uri: null, type: null });
  //const [imgError, setImgError] = useState(false);
  // const [canManageSupport, setCanManageSupport] = useState(false);
  // Form state uses DB column names directly
  const [form, setForm] = useState({
    //  personName            : null,   // FK → member
    title: '',     // Title  nvarchar(400)
    amount: '',     // Amount (extra column)
    description: '',     // Description nvarchar(max)
    categoryId: null,   // CategoryId int → tbl_SupportCategory
    supportDate: '',     // SupportDate date
    clubId: null,   // ✅ ADD
    companyOrIndividual: null,   // CompanyOrIndividual nvarchar(400) — driven by category type
    // companyName is only used when category type = Company; stored into companyOrIndividual
    companyName: '',
    createdBy: 0,
  });

  // Bounds for the Support Date picker — same wide-range pattern as
  // ActivityFormScreen's activityMinDate/activityMaxDate.
  const today = new Date();
  const supportMinDate = new Date(today.getFullYear() - 100, 0, 1);
  const supportMaxDate = new Date(today.getFullYear() + 80, 11, 31);
// Attachment size cap — matches the "Max 50 MB each" hint shown to the user.
const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024; // 50 MB

const formatMB = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

// Resolve a picked asset's size in bytes, whichever field the picker
// happened to populate (DocumentPicker uses `size`, ImagePicker usually
// gives `fileSize`, but neither is guaranteed on every platform/version —
// fall back to asking the filesystem directly for the real size).
const getAssetSize = async (asset) => {
  if (typeof asset.size === 'number') return asset.size;
  if (typeof asset.fileSize === 'number') return asset.fileSize;
  try {
    const info = await FileSystem.getInfoAsync(asset.uri, { size: true });
    if (info?.exists && typeof info.size === 'number') return info.size;
  } catch (e) {
    console.warn('Could not determine file size for', asset?.uri, e);
  }
  return null; // unknown — let it through rather than block a valid pick
};

// Splits picked assets into { accepted, rejected }, checking each one's
// real size against MAX_ATTACHMENT_BYTES.
const partitionBySize = async (assets) => {
  const accepted = [];
  const rejected = [];
  for (const asset of assets) {
    const size = await getAssetSize(asset);
    if (size != null && size > MAX_ATTACHMENT_BYTES) {
      rejected.push({ name: asset.fileName || asset.name || 'file', size });
    } else {
      accepted.push(asset);
    }
  }
  return { accepted, rejected };
};

const warnIfRejected = (rejected) => {
  if (rejected.length === 0) return;
  const list = rejected.map(r => `• ${r.name} (${formatMB(r.size)})`).join('\n');
  Alert.alert(
    'File too large',
    `The following file${rejected.length > 1 ? 's' : ''} exceed${rejected.length > 1 ? '' : 's'} the 50 MB limit and ${rejected.length > 1 ? 'were' : 'was'} not added:\n\n${list}`
  );
};
  // 3. Load clubs function
  const loadClubs = async () => {
    setClubsLoading(true);
    try {
      const res = await clubService.getAll(1, 50, '', true); // active clubs only
      if (res?.success && res?.data) {
        setClubs(
          (res.data ?? []).map((c) => ({
            label: c.clubName,
            value: c.clubId,
          }))
        );
      }
    } catch (e) {
      logError('Load clubs error:', e);
    } finally {
      setClubsLoading(false);
    }
  };

  // 4. Call loadClubs inside the visible useEffect (alongside loadCategories)
  useEffect(() => {
    if (visible) {
      // ... existing animations ...
      if (preloadedMembers.length === 0) loadMembers();
      loadCategories();
      loadClubs();   // ✅ ADD
    }
  }, [visible]);
  const loadMembers = async () => {
    setMembersLoading(true);
    try {
      const res = await memberService.getAllMembers(1, 100);
      if (res?.success) {
        setMembers(
          (res.data ?? []).map((m) => ({
            label: m.fullName ?? '',
            value: m.memberId,
          }))
        );
      }
    } catch (e) {
      logError('Load members error:', e);
    } finally {
      setMembersLoading(false);
    }
  };

  const loadCategories = async () => {
    setCategoriesLoading(true);
    try {
      const res = await supportService.getCategories();
      if (res?.success || res?.length) {
        setCategories(
          (res ?? [])
            .filter((c) => c.isActive)
            .map((c) => ({
              label: c.categoryName,
              value: c.categoryId,
              isCompany: c.categoryType?.toLowerCase() === 'company',
            }))
        );
      } else {
        setCategories(FALLBACK_CATEGORIES.map((c) => ({ ...c, isCompany: false })));
      }
    } catch (e) {
      logError('Load categories error:', e);
      setCategories(FALLBACK_CATEGORIES.map((c) => ({ ...c, isCompany: false })));
    } finally {
      setCategoriesLoading(false);
    }
  };

  const setField = (key, val) => {
    setForm((p) => ({ ...p, [key]: val }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: null }));
  };

  // Keep local members in sync with parent's preloaded list
  useEffect(() => {
    if (preloadedMembers.length > 0) {
      setMembers(preloadedMembers);
      setMembersLoading(false);
    }
  }, [preloadedMembers]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      ]).start();
      if (preloadedMembers.length === 0) loadMembers();
      loadCategories();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 40, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  // ✅ FIX: only gate on `categories` — the member dropdown is no longer used in
  // this form (replaced by `clubId`/`clubs`). Previously this required
  // `members.length` too, and if the member list ever came back empty this
  // effect never ran, so `existingAttachments` (and the rest of the edit form)
  // never populated at all.
  useEffect(() => {
    if (editItem && visible && categories.length) {
      const loadDetail = async () => {
        try {
          const detail = await supportService.getById(editItem.supportId);
          const data = detail?.data ?? detail;
          setForm({
            //  personName: data.personName || '',
            title: data.title || '',
            amount: data.amount != null ? String(data.amount) : 0,
            description: data.description || '',
            categoryId: categories.find(c => c.label === data.categoryName)?.value || null,
            clubId: data.clubId ?? null,   // ✅ ADD
            supportDate: data.supportDate ? data.supportDate.substring(0, 10) : '',
            companyOrIndividual: data.companyOrIndividual === 'Individual' ? 'Individual' : 'Company',
            companyName: data.companyOrIndividual !== 'Individual' ? (data.companyName || '') : '',
            createdBy: 0,
          });
          setExistingAttachments(data.attachments || []);
        } catch (e) {
          logError('Load detail error:', e);
        }
      };
      loadDetail();
    }
  }, [editItem, visible, categories]);

  const handleTitleChange = (val) => {
    if (!TITLE_ALLOWED.test(val)) return;
    if (val.length > 50) return;
    setField('title', val);
  };

  const handleDescriptionChange = (val) => {
    if (val.length > 500) return;
    setField('description', val);
  };

  const handleCompanyNameChange = (val) => {
    if (val.length > 150) return;
    setField('companyName', val);
  };

  // Derived: is selected category a "Company" type?
  const selectedCategory = categories.find((c) => c.value === form.categoryId);
  const isCompanyType = selectedCategory?.isCompany ?? false;

  const validate = () => {
    const e = {};
    // if (!form.personName)                                       e.memberId    = 'Please select a person';
    if (!form.title.trim()) e.title = 'Title is required';
    if (!form.categoryId) e.categoryId = 'Please select a category';
    if (!form.supportDate) e.supportDate = 'Date is required';
    // ✅ ADD THIS
    if (!form.companyOrIndividual)
      e.companyOrIndividual = 'Please select type';
    if (form.companyOrIndividual === 'Company' && !form.companyName.trim())
      e.companyName = 'Company name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    const payload = {
      ...form,
      supportId: editItem?.supportId || null,
    };
    handleClose();
    await onSubmit(payload, attachments);
  };

  const handleClose = () => {
    setForm({ personName: null, clubId: null, title: '', amount: '', description: '', categoryId: null, clubId: null, supportDate: '', companyOrIndividual: null, companyName: '' });
    setAttachments([]);
    setErrors({});
    setExistingAttachments([]);
    onClose();
  };

const handlePickAttachment = async () => {
  const totalExisting = existingAttachments.length;
  const totalNew = attachments.length;
  const totalUsed = totalExisting + totalNew;
  const slotsLeft = 5 - totalUsed;

  if (slotsLeft <= 0) {
    Alert.alert('Limit reached', 'Max 5 attachments per support entry.');
    return;
  }

  Alert.alert('Attach File', 'Choose file type', [
    {
      text: 'PDF / Document',
      onPress: async () => {
        const result = await DocumentPicker.getDocumentAsync({
          type: [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ],
          copyToCacheDirectory: true,
          multiple: true,
        });

        if (!result.canceled && result.assets?.length > 0) {
          // ✅ Check size before slicing to slots
          const { accepted, rejected } = await partitionBySize(result.assets);
          warnIfRejected(rejected);

          const picked = accepted.slice(0, slotsLeft).map(asset => ({
            uri: asset.uri,
            fileName: asset.name,
            mimeType: asset.mimeType || 'application/pdf',
            type: 'document',
          }));
          setAttachments(prev => [...prev, ...picked]);

          if (accepted.length > slotsLeft) {
            Alert.alert('Limit applied', `Only ${slotsLeft} file(s) added. Max 5 total.`);
          }
        }
      },
    },
    {
      text: 'Photo / Video',
      onPress: async () => {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Allow access to your photo library.');
          return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'],
          allowsMultipleSelection: true,
          selectionLimit: slotsLeft,
          quality: 0.85,
        });

        if (!result.canceled && result.assets?.length > 0) {
          // ✅ Videos especially can exceed 50MB — check every asset
          const { accepted, rejected } = await partitionBySize(result.assets);
          warnIfRejected(rejected);

          const picked = accepted.slice(0, slotsLeft).map(asset => ({
            uri: asset.uri,
            fileName: asset.fileName || `media_${Date.now()}`,
            mimeType: asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
            type: asset.type === 'video' ? 'video' : 'image',
          }));
          setAttachments(prev => [...prev, ...picked]);

          if (accepted.length > slotsLeft) {
            Alert.alert('Limit applied', `Only ${slotsLeft} file(s) added. Max 5 total.`);
          }
        }
      },
    },
    { text: 'Cancel', style: 'cancel' },
  ]);
};

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="none" transparent={false} statusBarTranslucent onRequestClose={handleClose}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerStart} />
      <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
        <Animated.View style={[{ flex: 1 }, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

          {/* ── Navigation Bar with Cancel / Add buttons ── */}
          <GradientHeader style={fs.navbar}>
            <TouchableOpacity onPress={handleClose} style={fs.navSideBtn}>
              <Text style={fs.navCancelText}>Cancel</Text>
            </TouchableOpacity>
            <View style={fs.navCenter}>
              <Text style={fs.navTitle}>{editItem ? 'Edit Support' : 'New Support'}</Text>
            </View>
            <TouchableOpacity onPress={handleSubmit} style={fs.navSideBtn}>
              <Text style={fs.navSubmitText}>{editItem ? 'Update' : 'Save'}</Text>
            </TouchableOpacity>
          </GradientHeader>
          <View style={fs.accentBar} />

          {/* ── Form Body ── */}
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}
          >
            <ScrollView
              style={fs.scroll}
              contentContainerStyle={fs.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >

              {/* MEMBER — scrollable dropdown */}
              {/*   <Dropdown
  label="Person Name *"
  options={members}
  value={form.personName}
  onChange={(v) => {
    const selected = members.find(m => m.value === v);
    setField('personName', selected?.label || '');
  }}

                placeholder="Select member…"
                error={errors.memberId}
                loading={membersLoading}
              />*/}
              <Dropdown
                label="Club"
                options={clubs}
                value={form.clubId}
                onChange={(v) => setField('clubId', v)}
                placeholder="Select club…"
                loading={clubsLoading}
              />
              {/* <Dropdown
  label="Support Person *"
  options={members}
  value={
    members.find(m => m.label === form.personName)?.value || null
  }
  onChange={(v) => {
    const selected = members.find(m => m.value === v);
    setField('personName', selected?.label || '');
  }}
  placeholder="Select member…"
  error={errors.memberId}
  loading={membersLoading}
/>*/}

              {/* TITLE */}
              <Field
                label="Title"
                required
                error={errors.title}
                hint="Only letters, digits and  –  .  ,  allowed"
                charCount={form.title.length}
                maxChars={50}
              >
                <StyledInput
                  placeholder="Enter a short title"
                  value={form.title}
                  onChangeText={handleTitleChange}
                  hasError={!!errors.title}
                  maxLength={50}
                  returnKeyType="next"
                />
              </Field>

              {/* AMOUNT */}
              <Field label="Amount">
                <StyledInput
                  placeholder="0"
                  value={form.amount ? Number(form.amount.replace(/,/g, '')).toLocaleString('en-IN') : ''}
                  onChangeText={(v) => {
                    const raw = v.replace(/,/g, '').replace(/[^0-9]/g, '');
                    setField('amount', raw);
                  }}
                  keyboardType="number-pad"
                  returnKeyType="next"
                />
              </Field>

              {/* DESCRIPTION */}
              <Field
                label="Description"
                error={errors.description}
                charCount={form.description.length}
                maxChars={500}
              >
                <StyledInput
                  placeholder="Describe the support in detail…"
                  value={form.description}
                  onChangeText={handleDescriptionChange}
                  hasError={!!errors.description}
                  multiline
                  maxLength={500}
                />
              </Field>

              {/* CATEGORY — fetched from API (tbl_SupportCategory) */}
              <Dropdown
                label="Support Category *"
                options={categories}
                value={form.categoryId}
                onChange={(v) => {
                  setField('categoryId', v);
                  // Reset company name when category changes
                  setField('companyName', '');
                }}
                placeholder="Select category…"
                error={errors.categoryId}
                loading={categoriesLoading}
              />

              {/* SUPPORT DATE — same dd/mm/yyyy typing + wheel-list picker
                  used across the app (ActivityFormScreen's Activity Date) */}
              <DOBField
                label="Support Date"
                required
                value={form.supportDate ? new Date(form.supportDate) : null}
                minDate={supportMinDate}
                maxDate={supportMaxDate}
                error={errors.supportDate}
                FieldComponent={Field}
                InputComponent={StyledInput}
                onChange={(d) => setField('supportDate', formatDate(d))}
              />
              <Dropdown
                label="Type *"
                options={[
                  { label: 'Individual', value: 'Individual' },
                  { label: 'Company', value: 'Company' }
                ]}
                value={form.companyOrIndividual}
                onChange={(v) => setField('companyOrIndividual', v)}
                error={errors.companyOrIndividual}
              />

              {/* COMPANY NAME — shown only when user selects Company */}
              {form.companyOrIndividual === 'Company' && (
                <Field
                  label="Company Name"
                  required
                  error={errors.companyName}
                  charCount={form.companyName.length}
                  maxChars={400}
                >
                  <StyledInput
                    placeholder="Enter company name"
                    value={form.companyName}
                    onChangeText={handleCompanyNameChange}
                    hasError={!!errors.companyName}
                    maxLength={400}
                    returnKeyType="next"
                  />
                </Field>
              )}

              {/* ATTACHMENTS */}
              <Field label="Attachments">
                <View style={fs.attachGrid}>

                  {/* EXISTING attachments */}
                  {existingAttachments.map((a) => {
                    // ✅ FIX: use getAttachmentSrc (prefers filePath, same as
                    // SupportDetailScreen) instead of relying solely on
                    // supportService.getAttachmentUrl(a.attachmentId).
                    const uri = getAttachmentSrc(a);
                    const type = a.mediaType?.trim();
                    return (
                      <View key={`ex-${a.attachmentId}`} style={fs.gridThumb}>
                        <TouchableOpacity style={{ flex: 1 }} onPress={() => {
                          if (type === 'image') setFileViewer({ visible: true, uri, type });
                          else Linking.openURL(uri);
                        }}>
                          {type === 'image' ? (
                            <Image
                              source={{ uri }}
                              style={fs.gridImg}
                              resizeMode="cover"
                              onError={(e) =>
                                console.warn('Attachment image failed to load:', a.fileName, uri, e.nativeEvent?.error)
                              }
                            />
                          ) : (
                            <View style={fs.gridDoc}>
                              <Text style={fs.gridDocIcon}>{type === 'video' ? '🎬' : '📄'}</Text>
                              <Text style={fs.gridDocName} numberOfLines={2}>{a.fileName}</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity style={fs.gridRemove} onPress={() => {
                          Alert.alert('Delete', `Delete "${a.fileName}"?`, [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete', style: 'destructive', onPress: async () => {
                                try {
                                  await supportService.deleteAttachment(a.attachmentId);
                                  setExistingAttachments(prev => prev.filter(x => x.attachmentId !== a.attachmentId));
                                } catch { Alert.alert('Error', 'Failed to delete'); }
                              }
                            },
                          ]);
                        }}>
                          <Text style={fs.gridRemoveText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  {/* NEW attachments */}
                  {attachments.map((a, i) => (
                    <View key={i} style={fs.gridThumb}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => {
                        if (a.type === 'image') setFileViewer({ visible: true, uri: a.uri, type: 'image' });
                        else Linking.openURL(a.uri);
                      }}>
                        {a.type === 'image' ? (
                          <Image source={{ uri: a.uri }} style={fs.gridImg} resizeMode="cover" />
                        ) : (
                          <View style={fs.gridDoc}>
                            <Text style={fs.gridDocIcon}>{a.type === 'video' ? '🎬' : '📄'}</Text>
                            <Text style={fs.gridDocName} numberOfLines={2}>{a.fileName}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity style={fs.gridRemove} onPress={() => setAttachments(p => p.filter((_, idx) => idx !== i))}>
                        <Text style={fs.gridRemoveText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}

                  {/* Add More button */}
                  {(existingAttachments.length + attachments.length) < 10 && (
                    <TouchableOpacity style={fs.gridAddBtn} onPress={handlePickAttachment} activeOpacity={0.8}>
                      <Text style={fs.gridAddIcon}>📷</Text>
                      <Text style={fs.gridAddText}>Add More ({existingAttachments.length + attachments.length}/10)</Text>
                    </TouchableOpacity>
                  )}

                </View>
                <Text style={fs.attachHint}>JPG, PNG, GIF, WEBP, MP4, MOV, AVI, MKV · Max 50 MB each</Text>
              </Field>

            </ScrollView>
          </KeyboardAvoidingView>
        </Animated.View>
      </SafeAreaView>

      {/* Image viewer Modal */}
      <Modal visible={fileViewer.visible} transparent animationType="fade" onRequestClose={() => setFileViewer({ visible: false, uri: null, type: null })}>
        <View style={fs.viewerOverlay}>
          <TouchableOpacity style={fs.viewerClose} onPress={() => setFileViewer({ visible: false, uri: null, type: null })}>
            <Text style={fs.viewerCloseText}>✕</Text>
          </TouchableOpacity>
          {fileViewer.uri && (
            <Image source={{ uri: fileViewer.uri }} style={fs.viewerImage} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </Modal>
  );
}



// ── Support Card ──────────────────────────────────────────────────────────────
function SupportCard({ item, userRole, onEdit, onDelete, onPress, canManageSupport, }) {
  const [imgError, setImgError] = useState(false);

  return (
    <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.85}>

      {/* ── TOP ROW: badge + action buttons ── */}
      <View style={s.cardTopRow}>
        <View style={s.badge}>
          <Text style={s.badgeText}>{item.categoryName}</Text>
        </View>

        {userRole === 'Admin' && canManageSupport && (
          <View style={s.cardActions}>
            <TouchableOpacity onPress={(e) => { e.stopPropagation(); onEdit(item); }} style={s.iconBotton}>
              <MaterialCommunityIcons
                name="pencil-outline"
                size={22}
                color={COLORS.dark}
              />
            </TouchableOpacity>

            <TouchableOpacity onPress={(e) => { e.stopPropagation(); onDelete(item); }} style={s.iconBotton}>
              <MaterialCommunityIcons
                name="delete-outline"
                size={22}
                color={COLORS.danger}
              />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── CONTENT ROW: photo + text ── */}
      <View style={s.cardRow}>
        {item.image && !imgError ? (
          <Image
            source={{ uri: item.image }}
            style={s.photo}
            onError={() => setImgError(true)}
          />
        ) : (
          <View
            style={[
              s.photoPlaceholder,
              { backgroundColor: categoryColor(item.categoryId) }
            ]}
          >
            <Text style={s.photoPlaceholderText}>
              {(item.clubName || "S")
                .split(" ")
                .map(w => w[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </View>
        )}

        <View style={s.textContainer}>
          <Text style={s.title} numberOfLines={2}>{item.title}</Text>
          <Text style={s.clubName}>{item.clubName}</Text>
          <Text style={s.description} numberOfLines={2}>{item.description}</Text>

          <View style={s.metaRow}>
            {item.amount != null && (
              <Text style={s.amount}>₹{Number(item.amount).toLocaleString('en-IN')}</Text>
            )}
            {!!item.companyOrIndividual && (
              <Text style={s.company}>{item.companyOrIndividual}</Text>
            )}
            {!!item.supportDate && (
              <Text style={s.date}>{item.supportDate?.substring(0, 10)}</Text>
            )}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 4 }}>
            <Text style={s.viewHint || { color: '#3B82F6', fontSize: 12, fontWeight: '600' }}>
              Tap to view ›
            </Text>
          </View>
        </View>
      </View>

    </TouchableOpacity>
  );
}
function categoryColor(id) {
  const palette = [COLORS.primary, COLORS.secondary, COLORS.accent, COLORS.dark];
  return palette[Math.abs(Number(id) || 0) % palette.length];
}

// ── Tab Content ───────────────────────────────────────────────────────────────
//function SupportTabContent({ categoryId, isActive, refresh, userRole, setRefreshSignal, onEdit, navigation, canManageSupport, }) {
function SupportTabContent({
  categoryId,
  categoryName,
  isActive,
  refresh,
  userRole,
  setRefreshSignal,
  onEdit,
  navigation,
  canManageSupport,
  underDevelopment,
}) {  
const [supportList, setSupportList] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const query = search.trim().toLowerCase();
  const filteredSupportList = query
    ? supportList.filter((item) => [item.title, item.clubName, item.description, item.categoryName, item.companyOrIndividual]
      .some((value) => String(value ?? '').toLowerCase().includes(query)))
    : supportList;

 // useEffect(() => {
 //   if (isActive) loadSupport();
 // }, [isActive, categoryId]);

 useEffect(() => {
  if (isActive && !underDevelopment) {
    loadSupport();
  }
}, [isActive, categoryId, underDevelopment]);

  useEffect(() => {
    if (refresh > 0 && isActive) loadSupport();
  }, [refresh]);

  const loadSupport = async () => {
    setLoading(true);
    try {

      // ✅ Fetch support + clubs in parallel (removed members fetch)
      const [response, clubsRes] = await Promise.all([
        supportService.getByCategory(categoryId),
        clubService.getAll(1, 200, '', true),
      ]);

      // ✅ Build club logo map keyed by clubId
      const clubLogoMap = {};
      if (clubsRes?.success && clubsRes?.data) {
        (clubsRes.data ?? []).forEach((c) => {
          if (c.logoPath) {
            clubLogoMap[c.clubId] = toPublicUrl(c.logoPath);   // ✅ FIXED — no more double "Uploads"
          }
        });
      }

      // ✅ Normalize support list
      const list = Array.isArray(response)
        ? response
        : response?.data ?? [];

      // ✅ Merge club logo into each item using clubId
      const enrichedList = list.map((item) => ({
        ...item,
        image: clubLogoMap[item.clubId] ?? null,  // 👈 clubId instead of personName
      }));

      setSupportList(enrichedList);

    } catch (error) {
      logError('Failed to load support:', error);
      setSupportList([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ✅ Delete with confirmation + refresh
  const handleDelete = (item) => {
    Alert.alert(
      'Confirm Delete',
      `Delete "${item.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await supportService.delete(item.supportId);
              setRefreshSignal((prev) => prev + 1); // ✅ refresh list
            } catch (e) {
              Alert.alert('Error', 'Delete failed. Please try again.');
            }
          },
        },
      ]
    );
  };

  const onRefresh = () => { setRefreshing(true); loadSupport(); };
if (underDevelopment) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 30,
backgroundColor: COLORS.background,      }}
    >
      <MaterialCommunityIcons
        name="hand-heart-outline"
        size={70}
        color={ACCENT}
      />

      <Text
        style={{
          fontSize: 24,
          fontWeight: '700',
         color: PRIMARY,
          marginTop: 20,
          textAlign: 'center',
        }}
      >
        Under Development
      </Text>

      <Text
        style={{
          fontSize: 16,
          color: '#666',
          marginTop: 10,
          textAlign: 'center',
          lineHeight: 24,
        }}
      >
        {categoryName} Support is currently under development.
        {'\n'}
        Please check back later.
      </Text>
    </View>
  );
}
  if (loading && !refreshing) {
    return (
      <View style={s.centered}>
        <ActivityIndicator size="large" color={COLORS.accent} />
        <Text style={s.loadingText}>Loading…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ListSearchBar value={search} onChangeText={setSearch} placeholder="Search support..." />
      <FlatList
        data={filteredSupportList}
        renderItem={({ item }) => (
          <SupportCard
            item={item}
            userRole={userRole}
            canManageSupport={canManageSupport}
            onEdit={onEdit}
            onDelete={handleDelete}
            onPress={() =>
              navigation?.navigate('SupportDetail', {
                supportId: item.supportId,
                item,
              })
            }
          />
        )}
        keyExtractor={(item) => item.supportId?.toString() ?? Math.random().toString()}
        contentContainerStyle={s.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
        ListEmptyComponent={
          <View style={s.centered}>
            <Text style={s.emptyIcon}>📂</Text>
            <Text style={s.emptyTitle}>Nothing here yet</Text>
            <Text style={s.emptyText}>Tap + to add a support entry</Text>
          </View>
        }
      />
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function SupportScreen({ navigation }) {
  const [categories, setCategories] = useState([]);
  const [tabsLoaded, setTabsLoaded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [formVisible, setFormVisible] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [editItem, setEditItem] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [memberList, setMemberList] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [canManageSupport, setCanManageSupport] = useState(false);
  const insets = useSafeAreaInsets();
  const loadUserRole = async () => {
    const role = await getUserRole();
    setUserRole(role);

    try {
      const raw = await AsyncStorage.getItem('userData');

      if (raw) {
        const userData = JSON.parse(raw);

        // Hide Edit/Delete/FAB if occupation is Unemployed
        const occupation = (userData.occupation || "").trim().toLowerCase();

        setCanManageSupport(occupation !== "unemployed");
      } else {
        setCanManageSupport(false);
      }
    } catch (e) {
      console.log(e);
      setCanManageSupport(false);
    }
  };

  const loadMemberList = async () => {
    setMembersLoading(true);
    try {
      const res = await memberService.getAllMembers(1, 100);
      if (res?.success) {
        setMemberList(
          (res.data ?? []).map((m) => ({ label: m.fullName ?? '', value: m.memberId }))
        );
      }
    } catch (e) {
      logError('Load members error:', e);
    } finally {
      setMembersLoading(false);
    }
  };

  const loadTabs = async () => {
    try {
      const res = await supportService.getCategories();
      if (res?.success || res?.length) {
        setCategories(res?.filter((c) => c.isActive));
      } else {
        setCategories(FALLBACK_CATEGORIES.map((c) => ({ categoryId: c.value, categoryName: c.label, isActive: true })));
      }
    } catch {
      setCategories(FALLBACK_CATEGORIES.map((c) => ({ categoryId: c.value, categoryName: c.label, isActive: true })));
    } finally {
      setTabsLoaded(true);
    }
  };

  useEffect(() => {
    loadTabs();
    loadUserRole();
    loadMemberList();
  }, []);

  const handleSubmit = async (formData, attachments = []) => {
    setSubmitting(true);
    try {
      const userId = await getUserId();
      const payload = {
        //personName          : formData.personName,
        title: formData.title,
        amount: parseFloat(formData.amount) || 0,
        description: formData.description,
        categoryId: formData.categoryId,
        supportDate: formData.supportDate,
        clubId: formData.clubId ?? null,   // ✅ ADD

        companyOrIndividual: formData.companyOrIndividual,
        companyName: formData.companyOrIndividual === 'Company' ? formData.companyName : null,
        createdBy: userId,
      };

      let res;
      if (formData.supportId) {
        res = await supportService.update(formData.supportId, payload, attachments);
      } else {
        res = await supportService.create(payload, attachments);
      }

      if (res?.success || res?.supportId || res?.data) {
        const tabIndex = categories.findIndex((c) => c.categoryId === formData.categoryId);
        if (tabIndex !== -1) setActiveIndex(tabIndex);
        setRefreshSignal((prev) => prev + 1);

        // Post to home feed (fire-and-forget)
        const feedContent = `Support: ${formData.title}${formData.clubName ? ` – ${formData.clubName}` : ''}${formData.description ? `\n${formData.description}` : ''}`;
        feedService.createPost(feedContent).catch((e) => logError('Feed post failed:', e));
      } else {
        Alert.alert('Error', getSafeErrorMessage(res));
      }
    } catch (e) {
      logError('Submit error:', e);
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };
  if (!tabsLoaded) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.centered}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />

      {/* ── Health & Nutrition card ── */}
      <TouchableOpacity
        style={s.healthCard}
        onPress={() => navigation.navigate('HealthNutrition')}
        activeOpacity={0.85}
      >
        <Text style={s.healthCardTitle}>🎙️ Podcast</Text>
        <Text style={s.healthCardSubtitle}>
          Explore available podcast episodes and audio resources
        </Text>
      </TouchableOpacity>

      {/* ── Tab Bar — driven by tbl_SupportCategory ── */}
      <View style={s.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabBarContent}>
          {categories.map((cat, index) => {
            const isActive = activeIndex === index;
            return (
              <TouchableOpacity
                key={cat.categoryId}
                style={[s.tab, isActive && s.tabActive]}
              //  onPress={() => setActiveIndex(index)}
              onPress={() => {
  setActiveIndex(index);
}}
                activeOpacity={0.7}
              >
                <Text style={[s.tabLabel, isActive && s.tabLabelActive]}>{cat.categoryName}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Content ── */}
      <View style={s.content}>
        {categories.map((cat, index) => (
          <View key={cat.categoryId} style={[s.tabPanel, { display: activeIndex === index ? 'flex' : 'none' }]}>
        {/*   <SupportTabContent
              categoryId={cat.categoryId}
              isActive={activeIndex === index}
              refresh={activeIndex === index ? refreshSignal : 0}
              userRole={userRole}
              canManageSupport={canManageSupport}
              setRefreshSignal={setRefreshSignal}
              navigation={navigation} 
               */}
              <SupportTabContent
  categoryId={cat.categoryId}
  categoryName={cat.categoryName}
  isActive={activeIndex === index}
  refresh={activeIndex === index ? refreshSignal : 0}
  userRole={userRole}
  canManageSupport={canManageSupport}
  setRefreshSignal={setRefreshSignal}
  navigation={navigation}
  underDevelopment={isUnderDevelopment(cat.categoryName)}
   onEdit={(item) => {
                setEditItem(item);
                setFormVisible(true);
             
              }}
            />
          </View>
        ))}
      </View>

      {/* ── Full-screen Form Modal ── */}
      <AddSupportScreen
        visible={formVisible}
        onClose={() => {
          setFormVisible(false);
          setEditItem(null);
        }}
        onSubmit={handleSubmit}
        editItem={editItem}
        preloadedMembers={memberList}
        preloadedMembersLoading={membersLoading}
      />

      {/* ── FAB — Material Design bottom-right ── */}
    {/*  {userRole === 'Admin' && canManageSupport && (
        <TouchableOpacity style={[s.fab, { bottom: 3 + insets.bottom }]} onPress={() => setFormVisible(true)} activeOpacity={0.85}>
          <Text style={s.fabText}>+</Text>
        </TouchableOpacity>
      )}
*/}
{userRole === 'Admin' &&
  canManageSupport &&
  !isUnderDevelopment(categories[activeIndex]?.categoryName) && (
    <TouchableOpacity
      style={[s.fab, { bottom: 3 + insets.bottom }]}
      onPress={() => setFormVisible(true)}
      activeOpacity={0.85}
    >
      <Text style={s.fabText}>+</Text>
    </TouchableOpacity>
)}
      {/* ── Saving overlay ── */}
      {submitting && (
        <View style={s.loadingOverlay}>
          <ActivityIndicator size="large" color={COLORS.white} />
          <Text style={s.loadingOverlayText}>Saving…</Text>
        </View>
      )}

    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────