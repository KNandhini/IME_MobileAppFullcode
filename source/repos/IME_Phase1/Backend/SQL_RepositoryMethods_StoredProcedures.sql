-- Run in SQL Server Management Studio against db_a85a40_ime.
USE [db_a85a40_ime];
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAchievementAttachments
    @AchievementId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT AttachmentId, FileName, FilePath, UploadedDate
    FROM dbo.tbl_AchievementAttachments
    WHERE AchievementId = @AchievementId
    ORDER BY UploadedDate DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_AddAchievementAttachment
    @AchievementId INT,
    @FileName      NVARCHAR(255),
    @FilePath      NVARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.tbl_AchievementAttachments (AchievementId, FileName, FilePath)
    VALUES (@AchievementId, @FileName, @FilePath);

    SELECT CONVERT(INT, SCOPE_IDENTITY()) AS AttachmentId;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteAchievementAttachment
    @AttachmentId INT
AS
BEGIN
    SET NOCOUNT ON;

    DELETE FROM dbo.tbl_AchievementAttachments
    WHERE AttachmentId = @AttachmentId;

    SELECT @@ROWCOUNT AS RowsAffected;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteNews
    @NewsId INT
AS
BEGIN
    SET NOCOUNT ON;

    DELETE FROM dbo.News
    WHERE NewsId = @NewsId;

    SELECT @@ROWCOUNT AS RowsAffected;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetSupportAttachmentById
    @AttachmentId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT AttachmentId, FileName, FilePath, MediaType, SortOrder, UploadedDate
    FROM dbo.tbl_SupportAttachments
    WHERE AttachmentId = @AttachmentId;
END;
GO
