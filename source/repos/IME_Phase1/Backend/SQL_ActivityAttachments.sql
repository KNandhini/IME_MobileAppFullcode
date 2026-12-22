-- ============================================================
-- Activity Attachments — Table + Stored Procedures
-- Run this in SSMS on your IME database
-- ============================================================

-- ── 1. tbl_ActivityAttachments table ────────────────────────
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_ActivityAttachments]') AND type = 'U')
BEGIN
    CREATE TABLE [dbo].[tbl_ActivityAttachments] (
        [AttachmentId]  INT            IDENTITY(1,1) PRIMARY KEY,
        [ActivityId]    INT            NOT NULL,
        [FileName]      NVARCHAR(255)  NULL,
        [FilePath]      NVARCHAR(500)  NULL,
        [FileSize]      BIGINT         NULL,
        [UploadedDate]  DATETIME       NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_tbl_ActivityAttachments_Activity
            FOREIGN KEY ([ActivityId]) REFERENCES [dbo].[tbl_Activities]([ActivityId]) ON DELETE CASCADE
    );
    CREATE INDEX IX_tbl_ActivityAttachments_ActivityId
        ON dbo.tbl_ActivityAttachments (ActivityId);
    PRINT 'tbl_ActivityAttachments table created.';
END
ELSE
    PRINT 'tbl_ActivityAttachments table already exists.';
GO

-- ── 2. sp_AddActivityAttachment ─────────────────────────────
CREATE OR ALTER PROCEDURE sp_AddActivityAttachment
    @ActivityId  INT,
    @FileName    NVARCHAR(255),
    @FilePath    NVARCHAR(500),
    @FileSize    BIGINT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.tbl_ActivityAttachments (ActivityId, FileName, FilePath, FileSize)
    VALUES (@ActivityId, @FileName, @FilePath, @FileSize);
    SELECT SCOPE_IDENTITY() AS AttachmentId;
END;
GO

-- ── 3. sp_GetActivityAttachments ────────────────────────────
CREATE OR ALTER PROCEDURE sp_GetActivityAttachments
    @ActivityId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        a.AttachmentId,
        a.ActivityId,
        a.FileName,
        a.FilePath,
        a.FileSize,
        a.UploadedDate
    FROM dbo.tbl_ActivityAttachments a
    WHERE a.ActivityId = @ActivityId
    ORDER BY a.UploadedDate DESC;
END;
GO

-- ── 4. sp_DeleteActivityAttachment ──────────────────────────
CREATE OR ALTER PROCEDURE sp_DeleteActivityAttachment
    @AttachmentId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT FilePath FROM dbo.tbl_ActivityAttachments
    WHERE AttachmentId = @AttachmentId;

    DELETE FROM dbo.tbl_ActivityAttachments
    WHERE AttachmentId = @AttachmentId;

    SELECT @@ROWCOUNT AS RowsAffected;
END;
GO

-- ── Verify ───────────────────────────────────────────────────
SELECT 'tbl_ActivityAttachments ready' AS Status;
GO
