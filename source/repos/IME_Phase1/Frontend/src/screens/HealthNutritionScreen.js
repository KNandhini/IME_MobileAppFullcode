import React, { useState, useCallback, useRef } from 'react';
import { View, FlatList, RefreshControl, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canManagePodcasts, healthNutritionService } from '../services/healthNutritionService';
import { HealthNutritionScreenStyles as styles } from './screenStyles';
import ListSearchBar from '../components/ListSearchBar';

const NAVY = '#1E3A5F';
const GOLD = '#D4A017';
const PAGE_SIZE = 20;

const ATTACHMENT_ICON = {
  image: 'image-outline',
  audio: 'music-circle-outline',
  video: 'video-outline',
  pdf: 'file-pdf-box',
  other: 'file-download-outline',
};

// Preview only: no topic metadata is written to the server.
const topics = [
  { name: 'Health & Nutrition', icon: 'heart-pulse', bg: '#DEF4E9', ink: '#12634F', match: /health|nutri|diet|fitness|food|wellness|exercise|yoga|diabet|medical/i },
  { name: 'Financial Management', icon: 'chart-line', bg: '#E1EDFF', ink: '#224F9C', match: /financ|pension|invest|saving|budget|money|insurance|wealth|tax/i },
  { name: 'Life After 60', icon: 'weather-sunset', bg: '#FFEAD5', ink: '#93451B', match: /after (?:sixty|60)|60\+|senior|retir|ageing|aging|elder/i },
  { name: 'All Episodes', icon: 'headphones', bg: '#ECE5FF', ink: '#5A409A' },
];

const preview = StyleSheet.create({
  heading: { color: '#152B49', fontWeight: '700', fontSize: 18, marginTop: 17, marginBottom: 10 },
  hero: { backgroundColor: '#132E51', borderRadius: 20, padding: 18, overflow: 'hidden' },
  waves: { position: 'absolute', right: -8, top: 0, bottom: 0, width: '34%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  eyebrow: { color: '#FFDC86', fontSize: 10, letterSpacing: 1.6, fontWeight: '700' },
  heroTitle: { color: '#FFF', fontSize: 21, fontWeight: '700', marginVertical: 9, width: '69%' },
  action: { backgroundColor: '#FFDA85', alignSelf: 'flex-start', borderRadius: 22, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: { width: '48.6%', padding: 11, borderRadius: 16, borderWidth: 2, minHeight: 112 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 15, fontWeight: '700', marginVertical: 5 },
  count: { fontSize: 12, marginTop: 'auto' },
  episode: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: '#fff', borderRadius: 15, marginBottom: 9 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  meta: { color: '#53657C', fontSize: 12, marginTop: 4 },
});

const HealthNutritionScreen = ({ navigation }) => {
  const [items, setItems] = useState([]);
  const [topic, setTopic] = useState(topics[3]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const { user } = useAuth();
  const isAdmin = canManagePodcasts(user);
  const insets = useSafeAreaInsets();

  const loadEpisodes = useCallback(async () => {
    const current = ++request.current;
    setFailed(false);
    try {
      const rows = [];
      let page = 1;
      let pages = 1;
      do {
        const res = await healthNutritionService.getAll({ pageNumber: page, pageSize: PAGE_SIZE });
        if (current !== request.current) return;
        if (!res?.success || !Array.isArray(res.data?.items)) throw new Error('Load failed');
        rows.push(...res.data.items);
        pages = res.data.totalPages || 1;
        page += 1;
      } while (page <= pages);
      setItems(rows);
    } catch {
      if (current === request.current) setFailed(true);
    } finally {
      if (current === request.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadEpisodes();
    return () => { request.current += 1; };
  }, [loadEpisodes]));

  const textFor = item => [item.title, item.description].join(' ');
  const results = items.filter(item =>
    [textFor(item), item.postedUser].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const byTopic = category => category.match
    ? results.filter(item => category.match.test(textFor(item)))
    : results;
  const visible = byTopic(topic);
  const featured = visible.find(item => ['audio', 'video'].includes(item.attachmentType));
  const open = item => navigation.navigate('HealthNutritionDetail', { id: item.id });

  const handleDelete = (item) => {
    if (!isAdmin) return;
    Alert.alert('Delete Post', `Delete "${item.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await healthNutritionService.delete(item.id);
            loadEpisodes();
          } catch (e) {
            Alert.alert('Error', 'Failed to delete. Please try again.');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }) => (
    <View style={preview.episode}>
      <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => open(item)}>
        <View style={[preview.disc, { backgroundColor: topic.bg }]}>
          <MaterialCommunityIcons name={ATTACHMENT_ICON[item.attachmentType] || ATTACHMENT_ICON.other} size={25} color={topic.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: NAVY, fontSize: 16, fontWeight: '700' }} numberOfLines={2}>{item.title}</Text>
          <Text style={preview.meta} numberOfLines={1}>{[item.postedUser, item.postedBy && new Date(item.postedBy).toLocaleDateString('en-IN')].filter(Boolean).join('  ·  ')}</Text>
        </View>
      </TouchableOpacity>
      <View style={{ alignItems: 'flex-end', gap: 10 }}>
        {isAdmin && (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <TouchableOpacity accessibilityLabel="Edit episode" hitSlop={6} onPress={() => navigation.navigate('HealthNutritionForm', { item })}>
              <MaterialCommunityIcons name="pencil-outline" size={20} color={NAVY} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityLabel="Delete episode" hitSlop={6} onPress={() => handleDelete(item)}>
              <MaterialCommunityIcons name="delete-outline" size={20} color="#BE3343" />
            </TouchableOpacity>
          </View>
        )}
        <TouchableOpacity accessibilityRole="link" hitSlop={{ top: 5, bottom: 6, left: 8, right: 8 }} onPress={() => open(item)}>
          <Text style={{ color: '#225CA8', fontSize: 12, fontWeight: '700' }}>View &#8594;</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <ListSearchBar value={search} onChangeText={setSearch} placeholder="Search podcasts..." />
      <FlatList
        data={visible}
        renderItem={renderItem}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={[styles.list, { paddingBottom: 100 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadEpisodes(); }} />}
        ListHeaderComponent={
          <View>
            {failed && <Text style={styles.emptyText}>Could not refresh episodes. Pull down to retry.</Text>}
            {featured && !search.trim() && (
              <TouchableOpacity style={preview.hero} onPress={() => open(featured)} activeOpacity={0.88}>
                <View style={preview.waves}>
                  {[18, 36, 64, 42, 72, 100, 56, 34, 65, 85, 52, 24, 43, 58, 30, 14].map((height, i) => (
                    <View key={i} style={{ height, width: 3, borderRadius: 2, backgroundColor: i % 4 ? '#6DBEC7' : '#F6CF7B' }} />
                  ))}
                </View>
                <Text style={preview.eyebrow}>FEATURED EPISODE</Text>
                <Text style={preview.heroTitle} numberOfLines={3}>{featured.title}</Text>
                <View style={preview.action}>
                  <MaterialCommunityIcons name="play" size={18} color={NAVY} />
                  <Text style={{ color: NAVY, fontWeight: '700' }}>Open episode</Text>
                </View>
              </TouchableOpacity>
            )}
            <Text style={preview.heading}>Explore by topic</Text>
            <View style={preview.grid}>
              {topics.map(category => {
                const selected = category === topic;
                const count = byTopic(category).length;
                return (
                  <TouchableOpacity key={category.name} accessibilityRole="button" accessibilityState={{ selected }}
                    onPress={() => setTopic(category)}
                    style={[preview.tile, { backgroundColor: category.bg, borderColor: selected ? category.ink : 'transparent' }]}>
                    <View style={preview.row}>
                      <MaterialCommunityIcons name={category.icon} size={26} color={category.ink} />
                      <MaterialCommunityIcons name={selected ? 'check-circle' : 'arrow-top-right'} size={18} color={category.ink} />
                    </View>
                    <Text style={[preview.label, { color: category.ink }]}>{category.name}</Text>
                    <Text style={[preview.count, { color: category.ink }]}>{count} {count === 1 ? 'episode' : 'episodes'}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={preview.heading}>{search.trim() ? 'Search results' : topic.match ? topic.name : 'Latest episodes'}</Text>
          </View>
        }
        ListEmptyComponent={loading ? <ActivityIndicator color={GOLD} /> : !failed ? (
          <Text style={styles.emptyText}>{search.trim() ? 'No matching episodes.' : 'No episodes here yet.'}</Text>
        ) : null}
      />

      {isAdmin && (
        <TouchableOpacity
          style={[styles.fab, { bottom: 20 + insets.bottom }]}
          onPress={() => navigation.navigate('HealthNutritionForm')}
          activeOpacity={0.85}
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

export default HealthNutritionScreen;