import { logError } from '../utils/errorHandler';
import api from '../utils/api';
import { toSafeServiceError } from '../utils/errorHandler';

export const CHAT_POLL_INTERVAL_MS = 3000;

export const chatService = {
  getEligibleMemberIds: async memberId => {
    const response = await api.get('/chat/eligible-members', { params: { memberId } });
    return new Set(response.data.map(String));
  },

  waitForUpdate: async (signal) => {
    const response = await api.get('/chat/updates', { signal });
    return response.status === 200;
  },

  getUnreadCount: async () => {
    const response = await api.get('/chat/unread-count');
    return response.data;
  },

  markRead: async (conversationId, throughMessageId) => {
    await api.post(`/chat/conversation/${conversationId}/read`, JSON.stringify(throughMessageId), {
      headers: { 'Content-Type': 'application/json' },
    });
  },

  getOrCreateConversation: async (otherMemberId) => {
    try {
      const response = await api.get(`/chat/conversation/${otherMemberId}`);
      return response.data;
    } catch (error) {
      logError('getOrCreateConversation error:', error);
      return toSafeServiceError(error, { source: 'chatService' });
    }
  },

  getMessages: async (conversationId, pageNumber = 1, pageSize = 50, { beforeMessageId, afterMessageId, signal } = {}) => {
    const id = Number(conversationId);
    if (![id, pageNumber, pageSize].every(value => Number.isInteger(value) && value > 0 && value <= 2147483647)) {
      return { success: false, message: 'Invalid conversation or page.' };
    }

    try {
      const response = await api.get(`/chat/conversation/${id}/messages`, {
        params: { pageNumber, pageSize, beforeMessageId, afterMessageId },
        signal,
      });
      return response.data;
    } catch (error) {
      if (signal?.aborted) return { success: false };
      logError('getMessages error:', error);
      return toSafeServiceError(error, { source: 'chatService' });
    }
  },

  sendMessage: async (conversationId, messageText, sentDate) => {
    try {
      const response = await api.post(`/chat/conversation/${conversationId}/messages`, {
        messageText,
        sentDate: sentDate ?? new Date().toISOString(),
      });
      return response.data;
    } catch (error) {
      logError('sendMessage error:', error);
      return toSafeServiceError(error, { source: 'chatService' });
    }
  },

  getConversations: async () => {
    try {
      const response = await api.get('/chat/conversations');
      return response.data;
    } catch (error) {
      logError('getConversations error:', error);
      return toSafeServiceError(error, { source: 'chatService' });
    }
  },
};

