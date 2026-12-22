CREATE OR ALTER PROCEDURE dbo.sp_GetAllAchievements
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        a.AchievementId,
        a.MemberId,
        COALESCE(m.FullName, a.MemberName) AS MemberName,
        a.PhotoPath,
        a.Title,
        a.Description,
        a.AchievementDate,
        a.CreatedDate,
        (
            SELECT TOP 1 aa.FilePath
            FROM dbo.tbl_AchievementAttachments aa
            WHERE aa.AchievementId = a.AchievementId
            ORDER BY aa.AttachmentId
        ) AS AttachmentPath
    FROM dbo.tbl_Achievements a
    LEFT JOIN dbo.tbl_Members m ON m.MemberId = a.MemberId
    ORDER BY a.AchievementDate DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAchievementById
    @AchievementId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        a.AchievementId,
        a.MemberId,
        COALESCE(m.FullName, a.MemberName) AS MemberName,
        a.Title,
        a.Description,
        a.AchievementDate,
        a.PhotoPath,
        a.CreatedDate
    FROM dbo.tbl_Achievements a
    LEFT JOIN dbo.tbl_Members m ON m.MemberId = a.MemberId
    WHERE a.AchievementId = @AchievementId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_CreateAchievement
    @MemberId INT,
    @Title NVARCHAR(300),
    @PhotoPath NVARCHAR(500) = NULL,
    @Description NVARCHAR(MAX) = NULL,
    @AchievementDate DATE = NULL,
    @CreatedBy INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MemberName NVARCHAR(200);
    SELECT @MemberName = FullName
    FROM dbo.tbl_Members
    WHERE MemberId = @MemberId;

    IF @MemberName IS NULL
        THROW 50001, 'Achievement member was not found.', 1;

    INSERT INTO dbo.tbl_Achievements
        (MemberId, MemberName, PhotoPath, Title, Description, AchievementDate, CreatedBy, CreatedDate)
    VALUES
        (@MemberId, @MemberName, @PhotoPath, @Title, @Description, @AchievementDate, @CreatedBy, GETDATE());

    SELECT SCOPE_IDENTITY() AS AchievementId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdateAchievement
    @AchievementId INT,
    @MemberId INT,
    @Title NVARCHAR(300),
    @Description NVARCHAR(MAX) = NULL,
    @AchievementDate DATE = NULL,
    @PhotoPath NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MemberName NVARCHAR(200);
    SELECT @MemberName = FullName
    FROM dbo.tbl_Members
    WHERE MemberId = @MemberId;

    IF @MemberName IS NULL
        THROW 50001, 'Achievement member was not found.', 1;

    UPDATE dbo.tbl_Achievements
    SET MemberId = @MemberId,
        MemberName = @MemberName,
        Title = @Title,
        Description = @Description,
        AchievementDate = @AchievementDate,
        PhotoPath = COALESCE(@PhotoPath, PhotoPath),
        UpdatedDate = GETDATE()
    WHERE AchievementId = @AchievementId;

    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteAchievement
    @AchievementId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @RowsAffected INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.tbl_AchievementAttachments
        WHERE AchievementId = @AchievementId;

        DELETE FROM dbo.tbl_Achievements
        WHERE AchievementId = @AchievementId;

        SET @RowsAffected = @@ROWCOUNT;

        IF @RowsAffected > 0
        BEGIN
            DELETE FROM dbo.tbl_Notifications
            WHERE ModuleName = 'Achievements'
              AND ReferenceId = @AchievementId;
        END

        COMMIT TRANSACTION;

        SELECT @RowsAffected AS RowsAffected;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END
GO
