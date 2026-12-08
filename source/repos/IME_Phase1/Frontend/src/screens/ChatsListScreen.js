import React, { useContext, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StatusBar, TouchableOpacity, View } from 'react-native';
import ChatAvatar, { getChatPhotoUri } from '../components/ChatAvatar';
import GradientHeader from '../components/GradientHeader';
import { AppText as Text, AppTextInput as TextInput } from '../components/IMEText';
import { ChatListContext } from '../context/ChatListContext';
import { memberService } from '../services/memberService';
import { ChatsListScreenStyles as styles } from './screenStyles';
import { COLORS } from './theme';

const AVATAR_COLORS = [
  COLORS.dark, COLORS.accent, '#27AE60', '#8E44AD',
  '#E67E22', '#2980B9', '#C0392B', '#16A085',
];

const formatTime = date => date
  ? new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(date) ? date : date + 'Z')
    .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  : '';

const ChatsListScreen = ({ navigation }) => {
  const { conversations, loading, refresh } = useContext(ChatListContext);
  const [refreshing, setRefreshing] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [photosById, setPhotosById] = useState({});

  const conversationMemberIds = conversations.map(item => item.otherMemberId).sort().join(',');
  useEffect(() => {
    if (!conversationMemberIds) return;
    let active = true;

    const loadPhotos = async () => {
      const ids = conversationMemberIds.split(',');
      for (let offset = 0; active && offset < ids.length; offset += 25) {
        const result = await memberService.getMemberPhotosByIds(ids.slice(offset, offset + 25));
        if (active && result.success) {
          const photos = Object.fromEntries(
            (result.data ?? []).map(photo => [photo.memberId, getChatPhotoUri(photo)])
          );
          setPhotosById(previous => ({ ...previous, ...photos }));
        }
      }
    };

    loadPhotos();
    return () => { active = false; };
  }, [conversationMemberIds]);

  const rows = useMemo(() => {
    const query = chatSearch.trim().toLowerCase();
    return conversations.filter(chat => (chat.otherMemberName || '').toLowerCase().includes(query));
  }, [chatSearch, conversations]);

  const refreshList = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const renderItem = ({ item, index }) => {
    const unread = item.unreadCount > 0;
    const time = formatTime(item.lastMessageDate);
    const preview = item.lastMessage;

    return (
      <TouchableOpacity
        style={[styles.row, unread && styles.unreadRow]}
        onPress={() => navigation.navigate('Chat', {
          conversationId: item.conversationId ?? null,
          otherMemberName: item.otherMemberName,
          otherMemberEmail: item.otherMemberEmail,
          otherMemberId: item.otherMemberId,
          otherMemberPhotoPath: photosById[item.otherMemberId],
          fromChatsList: true,
        })}
        activeOpacity={0.75}
      >
        <ChatAvatar
          uri={photosById[item.otherMemberId]}
          name={item.otherMemberName}
          style={[styles.avatar, { backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] }]}
          initialStyle={styles.avatarLetter}
        />
        <View style={styles.info}>
          <View style={styles.topRow}>
            <Text style={[styles.name, unread && styles.unreadText]} numberOfLines={1}>
              {item.otherMemberName}
            </Text>
            {!!time && <Text style={[styles.time, unread && styles.unreadTime]}>{time}</Text>}
          </View>
          <View style={styles.topRow}>
            <Text style={[styles.preview, unread && styles.unreadText]} numberOfLines={1}>
              {preview}
            </Text>
            {unread && (
              <View style={styles.unreadBadge} accessibilityLabel={item.unreadCount + ' unread messages'}>
                <Text style={styles.unreadBadgeText}>{item.unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />
      <GradientHeader style={styles.header}>
        <Text style={styles.headerTitle}>Chats</Text>
      </GradientHeader>
      <View style={styles.chatSearchBox}>
        <TextInput
          style={styles.chatSearchInput}
          placeholder="Search chats by name"
          accessibilityLabel="Search chats"
          placeholderTextColor={COLORS.placeholder}
          value={chatSearch}
          onChangeText={setChatSearch}
          autoCorrect={false}
        />
      </View>
      <FlatList
        data={rows}
        keyExtractor={item => String(item.conversationId)}
        contentContainerStyle={{ paddingBottom: 76 }}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        onRefresh={refreshList}
        refreshing={refreshing}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            {loading
              ? <ActivityIndicator size="large" color={COLORS.accent} />
              : <Text style={styles.emptyText}>{chatSearch ? 'No matching chats' : 'No conversations yet'}</Text>}
          </View>
        }
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="New chat"
        onPress={() => navigation.navigate('NewChat', {
          conversations: Object.fromEntries(conversations.map(chat => [chat.otherMemberId, chat.conversationId])),
        })}
        style={styles.newChatButton}
      >
        <Text style={styles.newChatIcon}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

export default ChatsListScreen;
