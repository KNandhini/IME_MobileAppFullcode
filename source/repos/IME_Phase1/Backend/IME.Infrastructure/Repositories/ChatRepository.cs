using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Core.Models;
using IME.Infrastructure.Data;
using IME.Infrastructure.Data.constants;

namespace IME.Infrastructure.Repositories;

public class ChatRepository : IChatRepository
{
    private const string EligibleMembers = """
        (SELECT m.MemberId FROM dbo.tbl_Members m
         INNER JOIN dbo.tbl_Users u ON u.UserId = m.UserId
         WHERE u.RoleId IN (1, 2))
        """;

    private const string EligibleConversations = $"""
        (SELECT chat.* FROM dbo.tbl_chat_conversations chat
         INNER JOIN {EligibleMembers} firstMember ON firstMember.MemberId = chat.Member1Id
         INNER JOIN {EligibleMembers} secondMember ON secondMember.MemberId = chat.Member2Id)
        """;

    public async Task<List<int>> GetEligibleMemberIdsAsync(int? memberId)
    {
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT MemberId FROM {EligibleMembers} AS m
            WHERE @MemberId IS NULL OR MemberId = @MemberId;
            """;
        command.Parameters.Add("@MemberId", System.Data.SqlDbType.Int).Value = (object?)memberId ?? DBNull.Value;
        using var reader = await command.ExecuteReaderAsync();
        var ids = new List<int>();
        while (await reader.ReadAsync()) ids.Add(reader.GetInt32(0));
        return ids;
    }

    private readonly DatabaseContext _dbContext;

    public ChatRepository(DatabaseContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<int> GetUnreadCountAsync(int memberId)
    {
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT COUNT(*)
            FROM dbo.tbl_chat_messages AS msg
            INNER JOIN {EligibleConversations} AS chat ON chat.ConversationId = msg.ConversationId
            WHERE (msg.IsRead = 0 OR msg.IsRead IS NULL) AND msg.SenderId <> @MemberId
              AND @MemberId IN (chat.Member1Id, chat.Member2Id);
            """;
        command.Parameters.AddWithValue("@MemberId", memberId);
        return (int)(await command.ExecuteScalarAsync())!;
    }

    public async Task<bool> MarkReadAsync(int conversationId, int memberId, int throughMessageId)
    {
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            UPDATE msg
            SET IsRead = 1
            FROM dbo.tbl_chat_messages AS msg
            INNER JOIN {EligibleConversations} AS chat ON chat.ConversationId = msg.ConversationId
            WHERE msg.ConversationId = @ConversationId AND msg.MessageId <= @ThroughMessageId
              AND (msg.IsRead = 0 OR msg.IsRead IS NULL) AND msg.SenderId <> @MemberId
              AND @MemberId IN (chat.Member1Id, chat.Member2Id);
            """;
        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@ThroughMessageId", throughMessageId);
        return await command.ExecuteNonQueryAsync() > 0;
    }

    public async Task<ChatConversation?> GetOrCreateConversationAsync(int myMemberId, int otherMemberId)
    {
        var spName = SPNames.SP_GETORCREATECONVERSATION;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command    = _dbContext.CreateStoredProcCommand(spName, connection);
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            IF (SELECT COUNT(*) FROM {EligibleMembers} AS m
                WHERE m.MemberId IN (@MyMemberId, @OtherMemberId)) = 2
                EXEC dbo.sp_GetOrCreateConversation @MyMemberId = @MyMemberId, @OtherMemberId = @OtherMemberId;
            """;

        command.Parameters.AddWithValue("@MyMemberId",    myMemberId);
        command.Parameters.AddWithValue("@OtherMemberId", otherMemberId);

        using var reader = await command.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            return new ChatConversation
            {
                ConversationId  = reader.GetInt32(reader.GetOrdinal("ConversationId")),
                Member1Id       = reader.GetInt32(reader.GetOrdinal("Member1Id")),
                Member2Id       = reader.GetInt32(reader.GetOrdinal("Member2Id")),
                Member1Name     = reader.IsDBNull(reader.GetOrdinal("Member1Name"))  ? null : reader.GetString(reader.GetOrdinal("Member1Name")),
                Member2Name     = reader.IsDBNull(reader.GetOrdinal("Member2Name"))  ? null : reader.GetString(reader.GetOrdinal("Member2Name")),
                Member1Email    = reader.IsDBNull(reader.GetOrdinal("Member1Email")) ? null : reader.GetString(reader.GetOrdinal("Member1Email")),
                Member2Email    = reader.IsDBNull(reader.GetOrdinal("Member2Email")) ? null : reader.GetString(reader.GetOrdinal("Member2Email")),
                LastMessageDate = reader.IsDBNull(reader.GetOrdinal("LastMessageDate")) ? null : reader.GetDateTime(reader.GetOrdinal("LastMessageDate")),
            };
        }
        return null;
    }

    public async Task<List<ChatMessage>?> GetConversationMessagesAsync(
        int conversationId, int memberId, int pageNumber, int pageSize, int? beforeMessageId, int? afterMessageId)
    {
        var messages = new List<ChatMessage>();

        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        var cursorFilter = beforeMessageId.HasValue ? "AND msg.MessageId < @Cursor"
            : afterMessageId.HasValue ? "AND msg.MessageId > @Cursor" : "";
        var direction = afterMessageId.HasValue ? "ASC" : "DESC";
        command.CommandText = $"""
            SELECT c.ConversationId
            FROM {EligibleConversations} AS c
            WHERE c.ConversationId = @ConversationId AND @MemberId IN (c.Member1Id, c.Member2Id);

            SELECT page.*
            FROM (
                SELECT msg.MessageId, msg.ConversationId, msg.SenderId, member.FullName AS SenderName,
                    COALESCE(msg.MessageText, N'') AS MessageText, msg.SentDate,
                    CAST(COALESCE(msg.IsRead, 0) AS bit) AS IsRead
                FROM dbo.tbl_chat_messages AS msg
                INNER JOIN {EligibleConversations} AS c ON c.ConversationId = msg.ConversationId
                LEFT JOIN dbo.tbl_Members AS member ON member.MemberId = msg.SenderId
                WHERE msg.ConversationId = @ConversationId AND @MemberId IN (c.Member1Id, c.Member2Id)
                {cursorFilter}
                ORDER BY msg.MessageId {direction}
                OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
            ) AS page
            ORDER BY page.SentDate, page.MessageId;
            """;

        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@Offset", beforeMessageId.HasValue || afterMessageId.HasValue ? 0L : ((long)pageNumber - 1) * pageSize);
        if ((beforeMessageId ?? afterMessageId) is int cursor)
            command.Parameters.AddWithValue("@Cursor", cursor);
        command.Parameters.AddWithValue("@PageSize",       pageSize);

        using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync())
            return null;

        await reader.NextResultAsync();
        while (await reader.ReadAsync())
        {
            messages.Add(new ChatMessage
            {
                MessageId      = reader.GetInt32(reader.GetOrdinal("MessageId")),
                ConversationId = reader.GetInt32(reader.GetOrdinal("ConversationId")),
                SenderId       = reader.GetInt32(reader.GetOrdinal("SenderId")),
                SenderName     = reader.IsDBNull(reader.GetOrdinal("SenderName")) ? null : reader.GetString(reader.GetOrdinal("SenderName")),
                MessageText    = reader.GetString(reader.GetOrdinal("MessageText")),
                SentDate       = reader.GetDateTime(reader.GetOrdinal("SentDate")),
                IsRead         = reader.GetBoolean(reader.GetOrdinal("IsRead")),
            });
        }

        return messages;
    }

    public async Task<(int MessageId, DateTime SentDate, int? RecipientId)> SendMessageAsync(int conversationId, int senderId, string text, DateTime? sentDate = null)
    {
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT CASE WHEN Member1Id = @SenderId THEN Member2Id ELSE Member1Id END
            FROM {EligibleConversations} AS c
            WHERE ConversationId = @ConversationId AND @SenderId IN (Member1Id, Member2Id);

            IF @@ROWCOUNT = 0 RETURN;
            EXEC dbo.sp_SendChatMessage @ConversationId, @SenderId, @MessageText, @SentDate;
            """;

        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@SenderId",       senderId);
        command.Parameters.AddWithValue("@MessageText",    text);
        command.Parameters.AddWithValue("@SentDate",       (object?)(sentDate ?? DateTime.UtcNow));

        using var reader = await command.ExecuteReaderAsync();
        int? recipientId = await reader.ReadAsync() ? reader.GetInt32(0) : null;
        if (await reader.NextResultAsync() && await reader.ReadAsync())
        {
            return (
                reader.GetInt32(reader.GetOrdinal("MessageId")),
                reader.GetDateTime(reader.GetOrdinal("SentDate")),
                recipientId
            );
        }

        return (0, DateTime.UtcNow, null);
    }

    public async Task<List<ConversationDTO>> GetUserConversationsAsync(int memberId)
    {
        var list = new List<ConversationDTO>();

        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT c.ConversationId, other.MemberId AS OtherMemberId,
                other.FullName AS OtherMemberName, u.Email AS OtherMemberEmail,
                latest.SentDate AS LastMessageDate, latest.MessageText AS LastMessage,
                COALESCE(unread.UnreadCount, 0) AS UnreadCount,
                unread.MessageText AS LastUnreadMessage, unread.SentDate AS LastUnreadMessageDate
            FROM {EligibleConversations} AS c
            INNER JOIN dbo.tbl_Members AS other
                ON other.MemberId = CASE WHEN c.Member1Id = @MemberId THEN c.Member2Id ELSE c.Member1Id END
            LEFT JOIN dbo.tbl_Users AS u ON u.UserId = other.UserId
            CROSS APPLY (
                SELECT TOP (1) MessageText, SentDate, MessageId
                FROM dbo.tbl_chat_messages
                WHERE ConversationId = c.ConversationId
                ORDER BY SentDate DESC, MessageId DESC
            ) AS latest
            OUTER APPLY (
                SELECT TOP (1) MessageText, SentDate, COUNT(*) OVER () AS UnreadCount
                FROM dbo.tbl_chat_messages
                WHERE ConversationId = c.ConversationId AND SenderId <> @MemberId AND (IsRead = 0 OR IsRead IS NULL)
                ORDER BY SentDate DESC, MessageId DESC
            ) AS unread
            WHERE @MemberId IN (c.Member1Id, c.Member2Id)
            ORDER BY latest.SentDate DESC, latest.MessageId DESC;
            """;
        command.Parameters.AddWithValue("@MemberId", memberId);

        using var reader = await command.ExecuteReaderAsync();
        var unreadCount = reader.GetOrdinal("UnreadCount");
        var unreadMessage = reader.GetOrdinal("LastUnreadMessage");
        var unreadDate = reader.GetOrdinal("LastUnreadMessageDate");

        while (await reader.ReadAsync())
        {
            list.Add(new ConversationDTO
            {
                ConversationId   = reader.GetInt32(reader.GetOrdinal("ConversationId")),
                OtherMemberId    = reader.GetInt32(reader.GetOrdinal("OtherMemberId")),
                OtherMemberName  = reader.IsDBNull(reader.GetOrdinal("OtherMemberName"))  ? string.Empty : reader.GetString(reader.GetOrdinal("OtherMemberName")),
                OtherMemberEmail = reader.IsDBNull(reader.GetOrdinal("OtherMemberEmail")) ? null          : reader.GetString(reader.GetOrdinal("OtherMemberEmail")),
                LastMessageDate  = reader.IsDBNull(reader.GetOrdinal("LastMessageDate"))  ? null          : reader.GetDateTime(reader.GetOrdinal("LastMessageDate")),
                LastMessage      = reader.IsDBNull(reader.GetOrdinal("LastMessage"))      ? null          : reader.GetString(reader.GetOrdinal("LastMessage")),
                UnreadCount = reader.GetInt32(unreadCount),
                LastUnreadMessage = reader.IsDBNull(unreadMessage) ? null : reader.GetString(unreadMessage),
                LastUnreadMessageDate = reader.IsDBNull(unreadDate) ? null : reader.GetDateTime(unreadDate),
            });
        }

        return list;
    }
}
