CREATE OR ALTER PROCEDURE dbo.sp_CreateNotification
    @Title NVARCHAR(200),
    @Message NVARCHAR(500),
    @ModuleName NVARCHAR(50),
    @ReferenceId INT,
    @UserId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.tbl_Notifications (Title, Message, ModuleName, ReferenceId, UserId)
    VALUES (@Title, @Message, @ModuleName, @ReferenceId, @UserId);

    SELECT SCOPE_IDENTITY() AS NotificationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetUserNotifications
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT n.*
    FROM dbo.tbl_Notifications n
    WHERE (n.UserId = @UserId OR n.UserId IS NULL)
      AND (
          n.ModuleName IS NULL
          OR n.ModuleName NOT IN ('Activities', 'Circular', 'Achievements')
          OR (n.ModuleName = 'Activities' AND EXISTS (
              SELECT 1 FROM dbo.tbl_Activities a WHERE a.ActivityId = n.ReferenceId
          ))
          OR (n.ModuleName = 'Circular' AND EXISTS (
              SELECT 1 FROM dbo.tbl_GOCircular c WHERE c.CircularId = n.ReferenceId
          ))
          OR (n.ModuleName = 'Achievements' AND EXISTS (
              SELECT 1 FROM dbo.tbl_Achievements a WHERE a.AchievementId = n.ReferenceId
          ))
      )
    ORDER BY n.SentDate DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_MarkNotificationAsRead
    @NotificationId INT,
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.tbl_Notifications
    SET IsRead = 1
    WHERE NotificationId = @NotificationId
      AND (UserId = @UserId OR UserId IS NULL);

    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetUnreadNotificationCount
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT COUNT(*) AS UnreadCount
    FROM dbo.tbl_Notifications n
    WHERE (n.UserId = @UserId OR n.UserId IS NULL)
      AND n.IsRead = 0
      AND (
          n.ModuleName IS NULL
          OR n.ModuleName NOT IN ('Activities', 'Circular', 'Achievements')
          OR (n.ModuleName = 'Activities' AND EXISTS (
              SELECT 1 FROM dbo.tbl_Activities a WHERE a.ActivityId = n.ReferenceId
          ))
          OR (n.ModuleName = 'Circular' AND EXISTS (
              SELECT 1 FROM dbo.tbl_GOCircular c WHERE c.CircularId = n.ReferenceId
          ))
          OR (n.ModuleName = 'Achievements' AND EXISTS (
              SELECT 1 FROM dbo.tbl_Achievements a WHERE a.AchievementId = n.ReferenceId
          ))
      );
END
GO
