-- ============================================================
-- Chat feature: tables + stored procedures
-- Run once in SSMS on your IME database
-- ============================================================

-- ── tbl_chat_conversations ──────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_chat_conversations]') AND type = 'U')
BEGIN
    CREATE TABLE [dbo].[tbl_chat_conversations] (
        [ConversationId]  INT      IDENTITY(1,1) PRIMARY KEY,
        [Member1Id]       INT      NOT NULL,
        [Member2Id]       INT      NOT NULL,
        [CreatedDate]     DATETIME NOT NULL DEFAULT GETDATE(),
        [LastMessageDate] DATETIME NULL,
        CONSTRAINT UQ_Conversation   UNIQUE (Member1Id, Member2Id),
        CONSTRAINT FK_Conv_Member1   FOREIGN KEY (Member1Id) REFERENCES tbl_Members(MemberId),
        CONSTRAINT FK_Conv_Member2   FOREIGN KEY (Member2Id) REFERENCES tbl_Members(MemberId)
    );
    PRINT 'tbl_chat_conversations created.';
END
ELSE
    PRINT 'tbl_chat_conversations already exists.';
GO

-- ── tbl_chat_messages ───────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_chat_messages]') AND type = 'U')
BEGIN
    CREATE TABLE [dbo].[tbl_chat_messages] (
        [MessageId]      INT           IDENTITY(1,1) PRIMARY KEY,
        [ConversationId] INT           NOT NULL,
        [SenderId]       INT           NOT NULL,
        [MessageText]    NVARCHAR(MAX) NOT NULL,
        [SentDate]       DATETIME      NOT NULL DEFAULT GETDATE(),
        [IsRead]         BIT           NOT NULL DEFAULT 0,
        CONSTRAINT FK_Msg_Conv   FOREIGN KEY (ConversationId) REFERENCES tbl_chat_conversations(ConversationId) ON DELETE CASCADE,
        CONSTRAINT FK_Msg_Sender FOREIGN KEY (SenderId)       REFERENCES tbl_Members(MemberId)
    );
    PRINT 'tbl_chat_messages created.';
END
ELSE
    PRINT 'tbl_chat_messages already exists.';
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.tbl_chat_messages')
      AND name = N'IX_ChatMessages_Conversation_Message'
)
    CREATE INDEX IX_ChatMessages_Conversation_Message
        ON dbo.tbl_chat_messages (ConversationId, MessageId)
        INCLUDE (SenderId, SentDate, IsRead);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.tbl_chat_messages')
      AND name = N'IX_ChatMessages_Conversation_SentDate'
)
    CREATE INDEX IX_ChatMessages_Conversation_SentDate
        ON dbo.tbl_chat_messages (ConversationId, SentDate DESC, MessageId DESC)
        INCLUDE (SenderId, IsRead);
GO

-- ── sp_GetOrCreateConversation ──────────────────────────────
-- Given two member IDs, returns (or creates) their conversation.
-- Always stores Member1Id < Member2Id to guarantee uniqueness.
CREATE OR ALTER PROCEDURE dbo.sp_GetOrCreateConversation
    @MyMemberId    INT,
    @OtherMemberId INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @M1 INT = IIF(@MyMemberId < @OtherMemberId, @MyMemberId, @OtherMemberId);
    DECLARE @M2 INT = IIF(@MyMemberId < @OtherMemberId, @OtherMemberId, @MyMemberId);

    DECLARE @ConvId INT;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    SELECT @ConvId = ConversationId
    FROM dbo.tbl_chat_conversations WITH (UPDLOCK, HOLDLOCK)
    WHERE Member1Id = @M1 AND Member2Id = @M2;

    IF @ConvId IS NULL
    BEGIN
        INSERT INTO tbl_chat_conversations (Member1Id, Member2Id, CreatedDate)
        VALUES (@M1, @M2, GETDATE());
        SET @ConvId = SCOPE_IDENTITY();
    END
    COMMIT TRANSACTION;

    SELECT
        c.ConversationId,
        c.Member1Id,
        c.Member2Id,
        m1.FullName AS Member1Name,
        m2.FullName AS Member2Name,
        u1.Email    AS Member1Email,
        u2.Email    AS Member2Email,
        c.LastMessageDate
    FROM tbl_chat_conversations c
    INNER JOIN tbl_Members m1 ON m1.MemberId = c.Member1Id
    INNER JOIN tbl_Members m2 ON m2.MemberId = c.Member2Id
    LEFT  JOIN tbl_Users   u1 ON u1.UserId   = m1.UserId
    LEFT  JOIN tbl_Users   u2 ON u2.UserId   = m2.UserId
    WHERE c.ConversationId = @ConvId;
END;
GO

-- ── sp_GetConversationMessages ──────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_GetConversationMessages
    @ConversationId INT,
    @MemberId       INT,
    @PageNumber     INT = 1,
    @PageSize       INT = 50,
    @BeforeMessageId INT = NULL,
    @AfterMessageId  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @ConversationId <= 0 OR @MemberId <= 0 OR @PageNumber <= 0 OR @PageSize <= 0
        OR @BeforeMessageId <= 0 OR @AfterMessageId <= 0
        OR (@BeforeMessageId IS NOT NULL AND @AfterMessageId IS NOT NULL)
        THROW 50001, 'Invalid conversation, pagination, or cursor.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.tbl_chat_conversations
        WHERE ConversationId = @ConversationId
          AND @MemberId IN (Member1Id, Member2Id)
    )
        RETURN;

    SELECT @ConversationId AS ConversationId;

    DECLARE @Offset BIGINT = CASE
        WHEN @BeforeMessageId IS NOT NULL OR @AfterMessageId IS NOT NULL THEN 0
        ELSE (CONVERT(BIGINT, @PageNumber) - 1) * @PageSize
    END;

    SELECT page.*
    FROM (
        SELECT
            msg.MessageId,
            msg.ConversationId,
            msg.SenderId,
            m.FullName  AS SenderName,
            COALESCE(msg.MessageText, N'') AS MessageText,
            msg.SentDate,
            CAST(COALESCE(msg.IsRead, 0) AS BIT) AS IsRead
        FROM tbl_chat_messages msg
        LEFT JOIN tbl_Members m ON m.MemberId = msg.SenderId
        WHERE msg.ConversationId = @ConversationId
            AND (@BeforeMessageId IS NULL OR msg.MessageId < @BeforeMessageId)
            AND (@AfterMessageId IS NULL OR msg.MessageId > @AfterMessageId)
        ORDER BY CASE WHEN @AfterMessageId IS NOT NULL THEN msg.MessageId END ASC,
                 msg.MessageId DESC
        OFFSET @Offset ROWS
        FETCH NEXT @PageSize ROWS ONLY
    ) AS page
    ORDER BY page.SentDate, page.MessageId
    OPTION (RECOMPILE);
END;
GO

-- ── sp_SendChatMessage ──────────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_SendChatMessage
    @ConversationId INT,
    @SenderId       INT,
    @MessageText    NVARCHAR(MAX),
    @SentDate       DATETIME = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Now DATETIME = COALESCE(@SentDate, GETDATE());
    DECLARE @RecipientId INT;

    SELECT @RecipientId = CASE
        WHEN Member1Id = @SenderId THEN Member2Id
        WHEN Member2Id = @SenderId THEN Member1Id
    END
    FROM dbo.tbl_chat_conversations
    WHERE ConversationId = @ConversationId
      AND @SenderId IN (Member1Id, Member2Id);

    IF @RecipientId IS NULL
        RETURN;

    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.tbl_chat_messages (ConversationId, SenderId, MessageText, SentDate, IsRead)
        VALUES (@ConversationId, @SenderId, @MessageText, @Now, 0);

        DECLARE @MessageId INT = CONVERT(INT, SCOPE_IDENTITY());

        UPDATE dbo.tbl_chat_conversations
        SET LastMessageDate = @Now
        WHERE ConversationId = @ConversationId;

        COMMIT TRANSACTION;

        SELECT @MessageId AS MessageId, @Now AS SentDate, @RecipientId AS RecipientId;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END;
GO

-- ── sp_GetUserConversations ─────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_GetUserConversations
    @MemberId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.ConversationId,
        IIF(c.Member1Id = @MemberId, c.Member2Id, c.Member1Id)   AS OtherMemberId,
        IIF(c.Member1Id = @MemberId, m2.FullName, m1.FullName)   AS OtherMemberName,
        IIF(c.Member1Id = @MemberId, u2.Email, u1.Email)         AS OtherMemberEmail,
        last.SentDate AS LastMessageDate,
        last.MessageText AS LastMessage,
        COALESCE(unread.UnreadCount, 0) AS UnreadCount,
        unread.MessageText AS LastUnreadMessage,
        unread.SentDate AS LastUnreadMessageDate
    FROM tbl_chat_conversations c
    INNER JOIN tbl_Members m1 ON m1.MemberId = c.Member1Id
    INNER JOIN tbl_Members m2 ON m2.MemberId = c.Member2Id
    LEFT  JOIN tbl_Users   u1 ON u1.UserId   = m1.UserId
    LEFT  JOIN tbl_Users   u2 ON u2.UserId   = m2.UserId
    CROSS APPLY (
        SELECT TOP 1 MessageText, SentDate, MessageId
        FROM tbl_chat_messages
        WHERE ConversationId = c.ConversationId
        ORDER BY SentDate DESC, MessageId DESC
    ) last
    OUTER APPLY (
        SELECT TOP 1 MessageText, SentDate, COUNT(*) OVER () AS UnreadCount
        FROM tbl_chat_messages
        WHERE ConversationId = c.ConversationId AND SenderId <> @MemberId AND (IsRead = 0 OR IsRead IS NULL)
        ORDER BY SentDate DESC, MessageId DESC
    ) unread
    WHERE c.Member1Id = @MemberId OR c.Member2Id = @MemberId
    ORDER BY last.SentDate DESC, last.MessageId DESC;
END;
GO

-- ── sp_GetUnreadChatCount ──────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_GetUnreadChatCount
    @MemberId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT COUNT(*)
    FROM dbo.tbl_chat_messages AS msg
    INNER JOIN dbo.tbl_chat_conversations AS chat ON chat.ConversationId = msg.ConversationId
    WHERE (msg.IsRead = 0 OR msg.IsRead IS NULL)
      AND msg.SenderId <> @MemberId
      AND @MemberId IN (chat.Member1Id, chat.Member2Id);
END;
GO

-- ── sp_MarkChatMessagesRead ─────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_MarkChatMessagesRead
    @ConversationId   INT,
    @MemberId         INT,
    @ThroughMessageId INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE msg
    SET IsRead = 1
    FROM dbo.tbl_chat_messages AS msg
    INNER JOIN dbo.tbl_chat_conversations AS chat ON chat.ConversationId = msg.ConversationId
    WHERE msg.ConversationId = @ConversationId
      AND msg.MessageId <= @ThroughMessageId
      AND (msg.IsRead = 0 OR msg.IsRead IS NULL)
      AND msg.SenderId <> @MemberId
      AND @MemberId IN (chat.Member1Id, chat.Member2Id);

    SELECT @@ROWCOUNT AS RowsAffected;
END;
GO
