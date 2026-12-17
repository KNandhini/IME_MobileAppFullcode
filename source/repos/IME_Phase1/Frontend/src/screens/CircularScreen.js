import { getSafeErrorMessage } from '../utils/errorHandler';
import { COLORS } from './theme';
import React, { useState, useEffect } from 'react';
import { View, FlatList, RefreshControl, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { circularService } from '../services/circularService';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { CircularScreenStyles as styles } from './screenStyles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ListSearchBar from '../components/ListSearchBar';
const NAVY = COLORS.primary;
const GOLD = COLORS.accent;

const CircularScreen = ({ navigation }) => {
  const [circulars,  setCirculars]  = useState([]);
  const [loading,    setLoading]    = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const { user } = useAuth();
  const isAdmin = user?.roleName === 'Admin';
const insets = useSafeAreaInsets();
  const query = search.trim().toLowerCase();
  const filteredCirculars = query
    ? circulars.filter((item) => [item.circularNumber, item.title, item.description, item.visibility]
        .some((value) => String(value ?? '').toLowerCase().includes(query)))
    : circulars;
  const loadCirculars = async () => {
    setLoading(true);
    try {
      const response = isAdmin
        ? await circularService.getByClub()
        : await circularService.getAll();
      if (response.success) setCirculars(response.data);
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { loadCirculars(); }, []);
  useFocusEffect(useCallback(() => { loadCirculars(); }, []));

  const onRefresh = () => { setRefreshing(true); loadCirculars(); };

  const deleteCircular = (id) => {
    Alert.alert('Delete Circular', 'Are you sure you want to delete this circular?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const res = await circularService.delete(id);
            if (res?.success) {
              Alert.alert('Deleted', res.message || 'Circular deleted successfully.');
              loadCirculars();
            } else {
              Alert.alert('Error', res?.message || 'Failed to delete circular.');
            }
          } catch (error) {
            Alert.alert(
              'Error',
              getSafeErrorMessage(error, 'Failed to delete circular.')
            );
          }
        },
      },
    ]);
  };

const renderCircular = ({ item }) => (
  <TouchableOpacity
    style={styles.card}
    onPress={() => navigation.navigate('CircularDetail', { item })}
    activeOpacity={0.85}
  >
    {/* ── Top row: chip + Edit/Delete ── */}
    <View style={styles.cardHeader}>

      {/* LEFT: circular number chip only */}
      {/*<View style={styles.leftBadges}>
        {item.circularNumber ? (
          <View style={styles.chip}>
            <Text style={styles.chipText}>{item.circularNumber}</Text>
          </View>
        ) : null}
      </View>*/} 
      <View style={[
      styles.visBadge,
      item.visibility === 'Club' ? styles.visBadgeClub : styles.visBadgeAll,
    ]}>
      <Text style={styles.visText}>
        {item.visibility === 'Club' ? 'My Club' : 'All Members'}
      </Text>
    </View>


      {/* RIGHT: admin actions */}
      {isAdmin && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={(e) => { e.stopPropagation(); navigation.navigate('AddCircular', { item }); }}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialCommunityIcons name="pencil-outline" size={22} color={NAVY} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={(e) => { e.stopPropagation(); deleteCircular(item.circularId); }}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialCommunityIcons name="delete-outline" size={22} color="#D9534F" />
          </TouchableOpacity>
        </View>
      )}
    </View>

    {/* ✅ Visibility badge — below chip, left-aligned */}
   
    {/* Title */}
    <Text style={styles.title}>{item.title}</Text>

    {/* Date row */}
    <View style={styles.dateRow}>
      <Text style={styles.date}>
        {item.publishDate
          ? new Date(item.publishDate).toLocaleDateString('en-IN')
          : ''}
      </Text>
      <TouchableOpacity
        onPress={(e) => { e.stopPropagation(); navigation.navigate('CircularDetail', { item }); }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.viewHint}>Tap to view ›</Text>
      </TouchableOpacity>
    </View>
  </TouchableOpacity>
);

  return (
  <KeyboardAvoidingView
    style={{ flex: 1 }}
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
  >
  <View style={styles.container}>
    <ListSearchBar value={search} onChangeText={setSearch} placeholder="Search circulars..." />
    {loading && circulars.length === 0 ? (
      <View style={styles.emptyContainer}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    ) : filteredCirculars.length === 0 ? (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No circulars available</Text>
      </View>
    ) : (
      <FlatList
        data={filteredCirculars}
        renderItem={renderCircular}
        keyExtractor={(item) => item.circularId.toString()}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      />
    )}

      {isAdmin && (
        <TouchableOpacity
          style={[styles.fab, { bottom: 24 + insets.bottom }]}
          onPress={() => navigation.navigate('AddCircular')}
          activeOpacity={0.85}
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>
      )}
    </View>
  </KeyboardAvoidingView>
  );
};

export default CircularScreen;
