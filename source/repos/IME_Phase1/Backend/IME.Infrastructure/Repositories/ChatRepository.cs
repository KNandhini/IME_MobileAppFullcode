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
        var spName = SPNames.SP_GETUNREADCHATCOUNT;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@MemberId", memberId);
        return Convert.ToInt32(await command.ExecuteScalarAsync());
    }

    public async Task<bool> MarkReadAsync(int conversationId, int memberId, int throughMessageId)
    {
        var spName = SPNames.SP_MARKCHATMESSAGESREAD;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@ThroughMessageId", throughMessageId);
        return Convert.ToInt32(await command.ExecuteScalarAsync()) > 0;
    }

    public async Task<ChatConversation?> GetOrCreateConversationAsync(int myMemberId, int otherMemberId)
    {
        var spName = SPNames.SP_GETORCREATECONVERSATION;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command    = _dbContext.CreateStoredProcCommand(spName, connection);
        using var commands = connection.CreateCommand();
        command.CommandText = $"""
            IF (SELECT COUNT(*) FROM {EligibleMembers} AS m
                WHERE m.MemberId IN (@MyMemberId, @OtherMemberId)) = 2
                EXEC dbo.spName @MyMemberId = @MyMemberId, @OtherMemberId = @OtherMemberId;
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
        var spName = SPNames.SP_GETCONVERSATIONMESSAGES;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@PageNumber", pageNumber);
        command.Parameters.AddWithValue("@PageSize", pageSize);
        command.Parameters.AddWithValue("@BeforeMessageId", (object?)beforeMessageId ?? DBNull.Value);
        command.Parameters.AddWithValue("@AfterMessageId", (object?)afterMessageId ?? DBNull.Value);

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
        var spName = SPNames.SP_SENDCHATMESSAGE;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@ConversationId", conversationId);
        command.Parameters.AddWithValue("@SenderId",       senderId);
        command.Parameters.AddWithValue("@MessageText",    text);
        command.Parameters.AddWithValue("@SentDate",       sentDate ?? DateTime.UtcNow);

        using var reader = await command.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            return (
                reader.GetInt32(reader.GetOrdinal("MessageId")),
                reader.GetDateTime(reader.GetOrdinal("SentDate")),
                reader.IsDBNull(reader.GetOrdinal("RecipientId"))
                    ? null
                    : reader.GetInt32(reader.GetOrdinal("RecipientId"))
            );
        }

        return (0, DateTime.UtcNow, null);
    }

    public async Task<List<ConversationDTO>> GetUserConversationsAsync(int memberId)
    {
        var list = new List<ConversationDTO>();
        var spName = SPNames.SP_GETUSERCONVERSATIONS;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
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
