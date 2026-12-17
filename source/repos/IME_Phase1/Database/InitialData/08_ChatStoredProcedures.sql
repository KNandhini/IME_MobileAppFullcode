CREATE OR ALTER PROCEDURE dbo.sp_GetEligibleChatMemberIds
    @MemberId int = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT m.MemberId
    FROM dbo.tbl_Members m
    INNER JOIN dbo.tbl_Users u ON u.UserId = m.UserId
    WHERE u.RoleId IN (1, 2)
      AND (@MemberId IS NULL OR m.MemberId = @MemberId);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetOrCreateEligibleChatConversation
    @MyMemberId int,
    @OtherMemberId int
AS
BEGIN
    SET NOCOUNT ON;

    -- Require two distinct eligible members before looking up or creating a chat.
    IF (SELECT COUNT(*)
        FROM dbo.tbl_Members m
        INNER JOIN dbo.tbl_Users u ON u.UserId = m.UserId
        WHERE u.RoleId IN (1, 2)
          AND m.MemberId IN (@MyMemberId, @OtherMemberId)) = 2
    BEGIN
        EXEC dbo.sp_GetOrCreateConversation
            @MyMemberId = @MyMemberId,
            @OtherMemberId = @OtherMemberId;
    END;
END;
GO
