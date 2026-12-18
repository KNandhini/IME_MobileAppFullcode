import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, TouchableOpacity, View } from 'react-native';
import ChatAvatar, { getChatPhotoUri } from '../components/ChatAvatar';
import { AppText as Text, AppTextInput as TextInput } from '../components/IMEText';
import { useAuth } from '../context/AuthContext';
import { memberService } from '../services/memberService';
import { chatService } from '../services/chatService';
import { ChatsListScreenStyles as styles } from './screenStyles';
import { COLORS } from './theme';

const PAGE_SIZE = 100;
const PHOTO_BATCH_SIZE = 25;
const AVATAR_COLORS = [
  COLORS.dark, COLORS.accent, '#27AE60', '#8E44AD',
  '#E67E22', '#2980B9', '#C0392B', '#16A085',
];
const getId = member => member.memberId ?? member.MemberId ?? member.id ?? member.Id;
const getName = member => (member.name || member.memberName || member.fullName || '').trim() || member.email || 'Member';

export default function NewChatScreen({ navigation, route }) {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [photosById, setPhotosById] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const openingRef = useRef(false);
  const activeRef = useRef(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState(null);

  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const byId = new Map();
    let photoQueue = Promise.resolve();
    const load = async () => {
      try {
        const eligible = await chatService.getEligibleMemberIds();
        for (let page = 1; active; page += 1) {
          const result = await memberService.getAllMembers(page, PAGE_SIZE);
          if (!active) return;
          if (!result.success || !Array.isArray(result.data)) throw new Error('Could not load members.');
          const newIds = [];
          for (const member of result.data) {
            const id = getId(member);
            if (!eligible.has(String(id)) || id == null || String(id) === String(user?.memberId)) continue;
            if (!byId.has(String(id))) newIds.push(id);
            byId.set(String(id), member);
          }
          setMembers([...byId.values()]);
          photoQueue = photoQueue.then(async () => {
            for (let offset = 0; active && offset < newIds.length; offset += PHOTO_BATCH_SIZE) {
              const photos = await memberService.getMemberPhotosByIds(newIds.slice(offset, offset + PHOTO_BATCH_SIZE));
              if (!active || !photos.success || !Array.isArray(photos.data)) continue;
              const mapped = Object.fromEntries(
                photos.data.map(photo => [getId(photo), getChatPhotoUri(photo)])
              );
              setPhotosById(previous => ({ ...previous, ...mapped }));
            }
          });
          if (result.data.length < PAGE_SIZE) break;
        }
      } catch {
        if (active) setError('Could not load members.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [user?.memberId]);

  const getPhotoUri = member => photosById[getId(member)] || getChatPhotoUri(member);

  const openChat = async member => {
    if (openingRef.current) return;
    openingRef.current = true;
    setOpening(true);
    setOpenError(null);
    const id = getId(member);
    try {
      let conversationId = route.params?.conversations?.[id];
      if (!conversationId) {
        const result = await chatService.getOrCreateConversation(id);
        conversationId = result.success && result.data?.conversationId;
        if (!conversationId) throw new Error('Could not open chat.');
      }
      if (!activeRef.current) return;
      navigation.replace('Chat', {
        conversationId,
        otherMemberId: id,
        otherMemberName: getName(member),
        otherMemberEmail: member.email,
        otherMemberPhotoPath: getPhotoUri(member),
        fromChatsList: true,
      });
    } catch {
      if (activeRef.current) setOpenError('Could not open chat. Tap the member to try again.');
    } finally {
      openingRef.current = false;
      if (activeRef.current) setOpening(false);
    }
  };

  const rows = members.filter(member => getName(member).toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <View style={styles.container}>
      <View style={styles.chatSearchBox}>
        <TextInput style={styles.chatSearchInput} placeholder="Search members by name"
          placeholderTextColor={COLORS.placeholder} value={search} onChangeText={setSearch} autoCorrect={false} />
      </View>
      {opening && <ActivityIndicator color={COLORS.accent} />}
      {openError && <Text style={styles.emptyText}>{openError}</Text>}
      <FlatList
        data={rows}
        keyExtractor={member => String(getId(member))}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={loading ? null : <Text style={[styles.emptyText, { textAlign: 'center', marginTop: 24, paddingHorizontal: 16 }]}>{error || 'No matching members'}</Text>}
        ListFooterComponent={loading ? <ActivityIndicator color={COLORS.accent} /> : null}
        renderItem={({ item }) => {
          const name = getName(item);
          const color = AVATAR_COLORS[Number(getId(item)) % AVATAR_COLORS.length] ?? COLORS.dark;
          return (
            <TouchableOpacity style={styles.row} disabled={opening} onPress={() => openChat(item)}>
              <ChatAvatar
                uri={getPhotoUri(item)}
                name={name}
                style={[styles.avatar, { backgroundColor: color }]}
                initialStyle={styles.avatarLetter}
              />
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}
