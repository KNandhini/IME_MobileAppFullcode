import ChatAvatar, { getChatPhotoUri } from '../components/ChatAvatar';
import { memberService } from '../services/memberService';
import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppState, BackHandler, View, FlatList, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, StatusBar } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '../components/IMEText';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { chatService, CHAT_POLL_INTERVAL_MS } from '../services/chatService';
import { ChatScreenStyles as styles } from './screenStyles';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const MESSAGE_PAGE_SIZE = 25;
const messageTime = date => new Date(date && !/(?:Z|[+-]\d\d:\d\d)$/i.test(date) ? date + 'Z' : date);
const newestFirst = (left, right) => {
  if (left.messageId < 0 || right.messageId < 0) return left.messageId - right.messageId;
  return messageTime(right.sentDate) - messageTime(left.sentDate) || right.messageId - left.messageId;
};

const ChatScreen = ({ navigation, route }) => {
  const {
    conversationId:   initialConversationId,
    otherMemberName,
    otherMemberEmail,
    otherMemberId,
    otherMemberPhotoPath,
  } = route.params || {};
  const { user } = useAuth();
  const focused = useIsFocused();

  const returnToChats = useCallback(() => {
    const state = navigation.getState();
    const previous = state.routes[state.index - 1];
    if (navigation.canGoBack() && previous?.name === 'MainTabs' && route.params?.fromChatsList) {
      navigation.goBack();
    } else {
      navigation.popTo('MainTabs', { screen: 'ChatsTab' });
    }
  }, [navigation, route.params?.fromChatsList]);

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToChats();
      return true;
    });
    return () => subscription.remove();
  }, [returnToChats]));
  const [memberPhoto, setMemberPhoto] = useState(null);
  const photoUri = (memberPhoto?.id === otherMemberId && memberPhoto?.uri) ||
    getChatPhotoUri({ profilePhotoPath: otherMemberPhotoPath });

  useEffect(() => {
    if (!otherMemberId || otherMemberPhotoPath) return;
    let cancelled = false;
    memberService.getMemberPhotosByIds([otherMemberId]).then(result => {
      if (cancelled || !result.success) return;
      const photo = result.data?.find(item => String(item.memberId) === String(otherMemberId));
      setMemberPhoto({ id: otherMemberId, uri: getChatPhotoUri(photo) });
    });
    return () => { cancelled = true; };
  }, [otherMemberId, otherMemberPhotoPath]);

  // ✅ Hooks must be called INSIDE the component body, never at module top-level.
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8) + 8;

  // Local, mutable copy — becomes a real id once the conversation is created
  // (brand-new chats start with conversationId === null).
  const [conversationId, setConversationId] = useState(initialConversationId || null);

  const [messages,    setMessages]    = useState([]);
  const [inputText,   setInputText]   = useState('');
  const [sending,     setSending]     = useState(false);
  // Only show the spinner if we actually have a conversation to fetch.
  const [initialLoad, setInitialLoad] = useState(!!initialConversationId);
  const [loadError, setLoadError] = useState(null);

  const flatListRef = useRef(null);
  const latestIdRef = useRef(0);
  const oldestIdRef = useRef(null);
  const hasOlderRef = useRef(false);
  const olderPendingRef = useRef(false);
  const readThroughRef = useRef(0);
  const pendingReadRef = useRef(false);
  const displayedThroughRef = useRef(0);
  const markVisibleReadRef = useRef(null);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    for (const { item } of viewableItems) {
      displayedThroughRef.current = Math.max(displayedThroughRef.current, item.messageId);
    }
    markVisibleReadRef.current?.();
  }, []);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const mergeMessages = received => {
    setMessages(previous => {
      const byId = new Map(previous.map(message => [message.messageId, message]));
      received.forEach(message => byId.set(message.messageId, message));
      return [...byId.values()].sort(newestFirst);
    });
  };

  useFocusEffect(useCallback(() => {
    if (!conversationId) return;
    let active = true;
    let pending;
    let listener;
    const requests = new AbortController();
    const sync = () => {
      if (!active || !isChatVisible()) return;
      if (pending) return pending;
      pending = (async () => {
        do {
          const afterMessageId = latestIdRef.current || undefined;
          const result = await chatService.getMessages(conversationId, 1, MESSAGE_PAGE_SIZE, {
            afterMessageId,
            signal: requests.signal,
          });
          if (!active || !isChatVisible()) return;
          if (!result.success || !Array.isArray(result.data)) {
            setLoadError(result.message || 'Could not load messages.');
            return;
          }
          setLoadError(null);
          const batch = result.data;
          if (batch.length) {
            const ids = batch.map(message => message.messageId);
            latestIdRef.current = Math.max(...ids);
            if (oldestIdRef.current == null) {
              oldestIdRef.current = Math.min(...ids);
              hasOlderRef.current = !afterMessageId && batch.length === MESSAGE_PAGE_SIZE;
            }
            mergeMessages(batch);
          }
          if (!afterMessageId || batch.length < MESSAGE_PAGE_SIZE) return;
        } while (active && isChatVisible());
      })().finally(() => {
        pending = undefined;
        if (active) setInitialLoad(false);
      });
      return pending;
    };

    const listen = async () => {
      if (!active || listener || !isChatVisible()) return;
      const controller = new AbortController();
      listener = controller;
      try {
        while (active && !controller.signal.aborted && isChatVisible()) {
          if (await chatService.waitForUpdate(controller.signal)) {
            await pending;
            if (!controller.signal.aborted) await sync();
          }
        }
      } catch {
        // The fallback timer reconnects after a network failure.
      } finally {
        if (listener === controller) listener = undefined;
      }
    };

    const start = () => {
      sync();
      listen();
      markMessagesRead();
    };
    start();
    const timer = setInterval(start, CHAT_POLL_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') start();
      else listener?.abort();
    });
    return () => {
      active = false;
      requests.abort();
      listener?.abort();
      subscription.remove();
      clearInterval(timer);
    };
  }, [conversationId, navigation]));

  const loadOlder = async () => {
    if (!conversationId || !hasOlderRef.current || olderPendingRef.current) return;
    olderPendingRef.current = true;
    setLoadingOlder(true);
    try {
      const result = await chatService.getMessages(conversationId, 1, MESSAGE_PAGE_SIZE, {
        beforeMessageId: oldestIdRef.current,
      });
      if (!result.success || !Array.isArray(result.data)) return;
      hasOlderRef.current = result.data.length === MESSAGE_PAGE_SIZE;
      if (result.data.length) {
        oldestIdRef.current = Math.min(...result.data.map(message => message.messageId));
        mergeMessages(result.data);
      }
    } finally {
      olderPendingRef.current = false;
      setLoadingOlder(false);
    }
  };
  const isChatVisible = () =>
    navigation.isFocused() && AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

  const markMessagesRead = async () => {
    const throughMessageId = displayedThroughRef.current;
    if (!conversationId || !isChatVisible() || pendingReadRef.current || throughMessageId <= readThroughRef.current) return;

    pendingReadRef.current = true;
    try {
      await chatService.markRead(conversationId, throughMessageId);
      readThroughRef.current = throughMessageId;
    } catch {
      // Retry on the next conversation refresh.
    } finally {
      pendingReadRef.current = false;
    }
  };

  useEffect(() => {
    markVisibleReadRef.current = markMessagesRead;
    if (focused && !initialLoad) markMessagesRead();
  }, [conversationId, focused, initialLoad]);

  const scrollToBottom = () => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const handleSend = async () => {
  const text = inputText.trim();
  if (!text || sending) return;

  setInputText('');
  setSending(true);

  const clientTime = new Date().toISOString();

  // Optimistic update with client local time
  const tempId = Date.now() * -1;
  const optimistic = {
    messageId:      tempId,
    conversationId,
    senderId:       user?.memberId ?? 0,
    senderName:     user?.fullName ?? 'Me',
    messageText:    text,
    sentDate:       clientTime,
    isRead:         false,
    isOwn:          true,
  };
  setMessages(prev => [optimistic, ...prev]);
  setTimeout(() => scrollToBottom(), 50);

  try {
    let activeConversationId = conversationId;

    // First message of a brand-new chat -> get-or-create the conversation now.
    if (!activeConversationId) {
      if (!otherMemberId) {
        throw new Error('Missing otherMemberId — cannot start conversation');
      }
      const createRes = await chatService.getOrCreateConversation(otherMemberId);
      if (!createRes.success || !createRes.data?.conversationId) {
        throw new Error('Could not start conversation');
      }
      activeConversationId = createRes.data.conversationId;
      setConversationId(activeConversationId);
    }

    const res = await chatService.sendMessage(activeConversationId, text, clientTime);
    if (res.success) {
      // Replace optimistic message with real one
      setMessages(previous => {
        const saved = previous.find(message => message.messageId === res.data?.messageId);
        const remaining = previous.filter(message => message.messageId !== tempId);
        if (saved) return remaining;
        return [...remaining, {
          ...optimistic,
          conversationId: activeConversationId,
          messageId: res.data?.messageId ?? tempId,
          sentDate: res.data?.sentDate ?? clientTime,
        }].sort(newestFirst);
      });
    } else {
      // Remove failed optimistic message
      setMessages(prev => prev.filter(m => m.messageId !== tempId));
    }
  } catch (_) {
    setMessages(prev => prev.filter(m => m.messageId !== tempId));
  } finally {
    setSending(false);
  }
};

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = messageTime(dateStr);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const renderMessage = useCallback(({ item }) => {
    const isOwn    = item.isOwn;
    const timeText = formatTime(item.sentDate);

    return (
      <View style={[styles.msgRow, isOwn ? styles.msgRowOwn : styles.msgRowOther]}>
        <View style={[styles.bubble, isOwn ? styles.bubbleOwn : styles.bubbleOther]}>
          <Text style={[styles.bubbleText, isOwn ? styles.bubbleTextOwn : styles.bubbleTextOther]}>
            {item.messageText}
          </Text>
          <Text style={[styles.timeText, isOwn ? styles.timeOwn : styles.timeOther]}>
            {timeText}
          </Text>
        </View>
      </View>
    );
  }, []);

  return (
    // SafeAreaView (default edges) — matches the working LawBotScreen/Chat.js pattern.
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />

      {/* Header */}
      <GradientHeader style={styles.header}>
        <TouchableOpacity onPress={returnToChats} style={styles.backBtn}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <ChatAvatar
          uri={photoUri}
          name={otherMemberName}
          style={styles.headerAvatar}
          initialStyle={styles.headerAvatarLetter}
        />
        <View style={styles.headerInfo}>
          <Text style={styles.headerName}>{otherMemberName || 'Chat'}</Text>
        </View>
      </GradientHeader>

      {/* Messages + input bar share one KeyboardAvoidingView so they move
          together above the keyboard, same as LawBotScreen/Chat.js. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {initialLoad ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.accent} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => String(item.messageId)}
            renderItem={renderMessage}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            inverted={messages.length > 0}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.25}
            maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 60 }}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            ListFooterComponent={loadingOlder ? <ActivityIndicator color={COLORS.accent} /> : null}
            style={{ flex: 1 }}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>
                  {loadError || (conversationId ? 'Say hello! 👋' : 'Say hello to start the conversation')}
                </Text>
              </View>
            }
          />
        )}

        {/* Input bar */}
        <View style={[styles.inputBar, { paddingBottom: bottomPad }]}>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Type a message…"
            placeholderTextColor="#aaa"
            multiline
            maxLength={2000}
            returnKeyType="default"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!inputText.trim() || sending) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!inputText.trim() || sending}
            activeOpacity={0.8}
          >
            {sending
              ? <ActivityIndicator size="small" color={COLORS.white} />
              : <Text style={styles.sendIcon}>➤</Text>
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default ChatScreen;
