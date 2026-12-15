using IME.Core.DTOs;
using IME.Core.Models;

namespace IME.Core.Interfaces;

public interface IChatRepository
{
    Task<List<int>> GetEligibleMemberIdsAsync(int? memberId);
    Task<ChatConversation?> GetOrCreateConversationAsync(int myMemberId, int otherMemberId);
    Task<List<ChatMessage>?> GetConversationMessagesAsync(int conversationId, int memberId, int pageNumber, int pageSize, int? beforeMessageId, int? afterMessageId);
    Task<(int MessageId, DateTime SentDate, int? RecipientId)> SendMessageAsync(int conversationId, int senderId, string text, DateTime? sentDate = null);
    Task<int> GetUnreadCountAsync(int memberId);
    Task<bool> MarkReadAsync(int conversationId, int memberId, int throughMessageId);
    Task<List<ConversationDTO>> GetUserConversationsAsync(int memberId);
}
