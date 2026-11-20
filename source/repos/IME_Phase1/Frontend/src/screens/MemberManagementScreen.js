import { COLORS } from './theme';
import React, { useState, useCallback, useMemo, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, FlatList, RefreshControl, Alert, Image, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { Card, Searchbar, Chip, FAB } from 'react-native-paper';
import { memberService } from '../services/memberService';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MemberManagementScreenStyles as styles } from './screenStyles';
import { getSafeErrorMessage } from '../utils/errorHandler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── same helper used in AchievementsScreen ────────────────────────────────────
const blobToDataUri = (blob) => {
  if (!blob) return null;
  if (typeof blob === 'string' && blob.startsWith('data:')) return blob;
  return `data:image/jpeg;base64,${blob}`;
};

const FILTER_STATUSES = ['All', 'Active', 'Pending', 'Inactive'];

const MemberManagementScreen = ({ navigation }) => {
  const [members, setMembers] = useState([]);
  // loading starts true (not false) so the very first render — before
  // useFocusEffect fires and the fetch actually starts — shows the loading
  // spinner instead of briefly falling through to the FlatList's
  // ListEmptyComponent ("No members found") while data is still empty.
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const insets = useSafeAreaInsets();
  // ── photoMap: memberId → data-URI (same pattern as AchievementsScreen) ──────
  const [photoMap, setPhotoMap] = useState({});

  const loadVersion = useRef(0);

  const loadMembers = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    const pageSize = 100;
    const memberList = new Map();
    try {
      for (let page = 1; ; page += 1) {
        const response = await memberService.getAllMembers(page, pageSize);
        if (version !== loadVersion.current) return;
        if (!response.success) {
          Alert.alert('Error', getSafeErrorMessage(response));
          return;
        }
        const rows = response.data ?? [];
        rows.forEach(member => memberList.set(member.memberId, member));
        if (rows.length < pageSize) break;
      }
      setMembers([...memberList.values()]);
      setPhotoMap({});
    } catch (error) {
      if (version === loadVersion.current) Alert.alert('Error', getSafeErrorMessage(error));
      return;
    } finally {
      if (version === loadVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }

    // Load photos after showing the list and keep each response small.
    const ids = [...memberList.keys()];
    const batchSize = 25;
    for (let offset = 0; offset < ids.length && version === loadVersion.current; offset += batchSize) {
      const response = await memberService.getMemberPhotosByIds(ids.slice(offset, offset + batchSize));
      if (version !== loadVersion.current) return;
      if (!response.success) continue;
      const photos = {};
      for (const photo of response.data ?? []) {
        const uri = blobToDataUri(photo.profilePhotoBase64) || photo.profilePhotoPath;
        if (uri) photos[photo.memberId] = uri;
      }
      setPhotoMap(previous => ({ ...previous, ...photos }));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadMembers();
    return () => { loadVersion.current += 1; };
  }, [loadMembers]));

  const getEffectiveStatus = (member) => {
    if (member.membershipStatus === 'Active') return 'Active';
    if (member.membershipStatus === 'Pending') {
      if (!member.graceExpiryDate) return 'Pending';
      return new Date(member.graceExpiryDate) >= new Date() ? 'Pending' : 'Inactive';
    }
    return member.membershipStatus || 'Unknown';
  };

  // useMemo instead of useState+useEffect: this recomputes filteredMembers
  // SYNCHRONOUSLY, in the same render pass as members/searchQuery/filterStatus
  // changing — not one render later. That's what removes the "No members
  // found" flash: there's no longer a frame where `members` already has data
  // but `filteredMembers` hasn't caught up yet.
  const filteredMembers = useMemo(() => {
    let filtered = members.map((m) => ({
      ...m,
      effectiveStatus: getEffectiveStatus(m),
    }));

    if (filterStatus !== 'All') {
      filtered = filtered.filter((m) => m.effectiveStatus === filterStatus);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.fullName?.toLowerCase().includes(query) ||
          m.email?.toLowerCase().includes(query) ||
          m.contactNumber?.includes(query)
      );
    }
    return filtered;
  }, [members, searchQuery, filterStatus]);

  const onRefresh = () => {
    setRefreshing(true);
    // Also gate the empty-state message during pull-to-refresh, so a slow
    // refresh that momentarily has no data doesn't flash "No members found"
    // either — mirrors the same fix applied to the initial load above.
    setLoading(true);
    loadMembers();
  };

  const handleDeleteMember = (memberId, memberName) => {
    Alert.alert(
      'Delete Member',
      `Are you sure you want to permanently delete ${memberName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              const response = await memberService.deleteMember(memberId);
              if (response.success) {
                Alert.alert('Success', 'Member deleted');
                loadMembers();
              } else {
                Alert.alert('Error', getSafeErrorMessage(response));
              }
            } catch {
              Alert.alert('Error', 'Failed to delete member');
            }
          },
        },
      ]
    );
  };

  // ── Active = green, Inactive = red, Pending/Unknown stay light ──
  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return '#2E7D32';     // green
      case 'Pending': return '#FFF3E0';    // light amber
      case 'Inactive': return '#D32F2F';   // red
      default: return '#EEEEEE';
    }
  };

  const getStatusTextColor = (status) => {
    switch (status) {
      case 'Active': return COLORS.white;     // white on green
      case 'Pending': return '#EF6C00';
      case 'Inactive': return COLORS.white;   // white on red
      default: return '#424242';
    }
  };

  const renderMember = ({ item }) => {
    // ── Resolve photo: blob map first, then profilePhotoPath URL ─────────────
    const id = item.memberId ?? item.MemberId;
    const photoUri = id ? (photoMap[id] ?? null) : null;

    const fallbackUri = item.profilePhotoPath
      ? { uri: item.profilePhotoPath }
      : null;

    const photoSource = photoUri ? { uri: photoUri } : fallbackUri;

    return (
      <Card style={[styles.card, { position: 'relative' }]}>
        <Card.Content>

          {/* ── TOP ROW: status badge (left) — Edit/Delete (right) ── */}
          <View style={styles.cardTopRow}>
            <View
              style={[
                styles.cornerBadge,
                { backgroundColor: getStatusColor(item.effectiveStatus) },
              ]}
            >
              <Text style={[styles.cornerBadgeText, { color: getStatusTextColor(item.effectiveStatus) }]}>
                {item.effectiveStatus || 'Unknown'}
              </Text>
            </View>

            <View style={styles.cardActions}>
              <TouchableOpacity
                onPress={async () => {
    const res = await memberService.getProfile(item.memberId);

    if (res.success) {
        navigation.navigate('MemberEdit', {
            member: res.data,
        });
    }
}}
                style={styles.iconBotton}
                hitSlop={{ top: 8, bottom: 6, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons
                  name="pencil-outline"
                  size={22}
                  color={COLORS.dark}
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  handleDeleteMember(item.memberId, item.fullName)
                }
                style={styles.iconBotton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons
                  name="delete-outline"
                  size={22}
                  color="#F44336"
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.memberHeader}>
            {photoSource ? (
              <Image source={photoSource} style={styles.photo} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoPlaceholderText}>
                  {item.fullName ? item.fullName.charAt(0).toUpperCase() : '?'}
                </Text>
              </View>
            )}
            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{item.fullName}</Text>
              <Text style={styles.memberEmail}>{item.email}</Text>
              <Text style={styles.memberPhone}>{item.contactNumber}</Text>
            </View>
          </View>

        </Card.Content>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search members..."
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={[styles.searchBar, { backgroundColor: COLORS.white }]}
      />

      <View style={styles.filters}>
  {FILTER_STATUSES.map((status) => (
    <TouchableOpacity key={status} onPress={() => setFilterStatus(status)}>
      <Chip
        selected={filterStatus === status}
        style={[styles.chip, filterStatus === status && styles.chipSelected]}
        textStyle={[
          styles.chipText,
          filterStatus === status && styles.chipTextSelected,
        ]}
        selectedColor={filterStatus === status ? '#FFFFFF' : undefined}
      >
        {status}
      </Chip>
    </TouchableOpacity>
  ))}
</View>

      {/* Always render the SAME FlatList — never swap between a separate
          spinner view and the FlatList. Swapping component trees means the
          FlatList effectively remounts the instant `loading` flips to false,
          and if there's even a one-frame gap before `data` paints, its
          ListEmptyComponent flashes "No members found" in that gap. Keeping
          one stable FlatList and only changing what ListEmptyComponent
          renders (spinner vs message) removes that remount entirely. */}
      <FlatList
  data={filteredMembers}
  renderItem={renderMember}
  keyExtractor={(item) => item.memberId.toString()}
  contentContainerStyle={[styles.list, { flexGrow: 1 }]}
  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
  ListEmptyComponent={
    loading ? (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    ) : (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No members found</Text>
      </View>
    )
  }
/>

      {/* ── Add Admin ── */}
      <FAB
        icon="account-plus"
        label="Add Admin"
        style={[styles.fab, { bottom: 24 + insets.bottom }]}
        color={COLORS.fabIcon}
        onPress={() => navigation.navigate('AdminSignup')}
      />
    </View>
  );
};

export default MemberManagementScreen;
