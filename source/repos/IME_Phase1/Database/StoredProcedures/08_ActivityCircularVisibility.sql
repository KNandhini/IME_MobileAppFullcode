-- 08_ActivityCircularVisibility.sql
-- Run once in SSMS: adds ClubId + Visibility to Activity/Circular tables
-- and updates all related stored procedures.
USE [db_a85a40_ime];
GO

-- ══ ALTER TABLES ══════════════════════════════════════════════════════════════

-- Activities
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Activities') AND name='ClubId')
    ALTER TABLE dbo.tbl_Activities ADD ClubId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Activities') AND name='Visibility')
    ALTER TABLE dbo.tbl_Activities ADD Visibility NVARCHAR(20) NOT NULL CONSTRAINT DF_tblActivities_Visibility DEFAULT 'All';
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Activities') AND name='Coordinator')
    ALTER TABLE dbo.tbl_Activities ADD Coordinator NVARCHAR(200) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Activities') AND name='Status')
    ALTER TABLE dbo.tbl_Activities ADD Status NVARCHAR(50) NOT NULL CONSTRAINT DF_tblActivities_Status DEFAULT 'Upcoming';
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Activities') AND name='RegistrationDeadline')
    ALTER TABLE dbo.tbl_Activities ADD RegistrationDeadline DATE NULL;
GO

-- GO Circular
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_GOCircular') AND name='ClubId')
    ALTER TABLE dbo.tbl_GOCircular ADD ClubId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_GOCircular') AND name='Visibility')
    ALTER TABLE dbo.tbl_GOCircular ADD Visibility NVARCHAR(20) NOT NULL CONSTRAINT DF_tblGOCircular_Visibility DEFAULT 'All';
GO

-- Add ClubId to Members table (if it doesn't already exist)
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.tbl_Members') AND name='ClubId')
    ALTER TABLE dbo.tbl_Members ADD ClubId INT NULL;
GO

-- ══ sp_GetAllActivities ═══════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_GetAllActivities
    @PageNumber INT = 1,
    @PageSize   INT = 20,
    @ClubId     INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Offset INT = (@PageNumber - 1) * @PageSize;
    SELECT
        a.ActivityId, a.ActivityName, a.Description, a.ActivityDate,
        a.Venue, a.Time, a.ChiefGuest, a.Coordinator, a.Status, a.RegistrationDeadline,
        a.ClubId, a.Visibility, a.CreatedBy, a.CreatedDate,
        (SELECT COUNT(*) FROM dbo.tbl_ActivityAttachments
         WHERE ActivityId = a.ActivityId) AS AttachmentCount
    FROM dbo.tbl_Activities a
    WHERE @ClubId IS NULL OR a.ClubId = @ClubId
    ORDER BY a.ActivityDate DESC
    OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;
END
GO

-- ══ sp_GetActivityById ═══════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_GetActivityById
    @ActivityId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT *
    FROM dbo.tbl_Activities
    WHERE ActivityId = @ActivityId;

    SELECT AttachmentId, ActivityId, FileName, FilePath, FileSize, UploadedDate
    FROM dbo.tbl_ActivityAttachments
    WHERE ActivityId = @ActivityId;
END
GO

-- ══ sp_CreateActivity ═════════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_CreateActivity
    @ActivityName         NVARCHAR(200),
    @Description          NVARCHAR(MAX)  = NULL,
    @ActivityDate         DATE           = NULL,
    @Venue                NVARCHAR(300)  = NULL,
    @Time                 NVARCHAR(50)   = NULL,
    @ChiefGuest           NVARCHAR(200)  = NULL,
    @Coordinator          NVARCHAR(200)  = NULL,
    @Status               NVARCHAR(50)   = 'Upcoming',
    @RegistrationDeadline DATE           = NULL,
    @ClubId               INT            = NULL,
    @Visibility           NVARCHAR(20)   = 'All',
    @CreatedBy            INT,
    @CreatedDate          DATETIME       = NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.tbl_Activities
        (ActivityName, Description, ActivityDate, Venue, Time, ChiefGuest,
         Coordinator, Status, RegistrationDeadline, ClubId, Visibility, CreatedBy, CreatedDate)
    VALUES
        (@ActivityName, @Description, @ActivityDate, @Venue, @Time, @ChiefGuest,
         @Coordinator, @Status, @RegistrationDeadline, @ClubId, @Visibility, @CreatedBy,
         COALESCE(@CreatedDate, GETDATE()));
    SELECT SCOPE_IDENTITY() AS ActivityId;
END
GO

-- ══ sp_UpdateActivity ═════════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_UpdateActivity
    @ActivityId           INT,
    @ActivityName         NVARCHAR(200),
    @Description          NVARCHAR(MAX)  = NULL,
    @ActivityDate         DATE           = NULL,
    @Venue                NVARCHAR(300)  = NULL,
    @Time                 NVARCHAR(50)   = NULL,
    @ChiefGuest           NVARCHAR(200)  = NULL,
    @Coordinator          NVARCHAR(200)  = NULL,
    @Status               NVARCHAR(50)   = NULL,
    @RegistrationDeadline DATE           = NULL,
    @Visibility           NVARCHAR(20)   = NULL,
    @UpdatedDate          DATETIME       = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.tbl_Activities
    SET ActivityName         = @ActivityName,
        Description          = @Description,
        ActivityDate         = @ActivityDate,
        Venue                = @Venue,
        Time                 = @Time,
        ChiefGuest           = @ChiefGuest,
        Coordinator          = ISNULL(@Coordinator, Coordinator),
        Status               = ISNULL(@Status, Status),
        RegistrationDeadline = ISNULL(@RegistrationDeadline, RegistrationDeadline),
        Visibility           = ISNULL(@Visibility, Visibility),
        UpdatedDate          = COALESCE(@UpdatedDate, GETDATE())
    WHERE ActivityId = @ActivityId;
    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

-- ══ sp_GetAllCirculars ════════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_GetAllCirculars
    @ClubId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        c.CircularId, c.Title, c.Description, c.CircularNumber, c.PublishDate,
        c.ClubId, c.Visibility, c.CreatedDate,
        (SELECT COUNT(*) FROM dbo.tbl_GOCircularAttachments WHERE CircularId = c.CircularId) AS AttachmentCount
    FROM dbo.tbl_GOCircular c
    WHERE @ClubId IS NULL OR c.ClubId = @ClubId
    ORDER BY c.PublishDate DESC;
END
GO

-- ══ sp_CreateCircular ═════════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_CreateCircular
    @Title          NVARCHAR(300),
    @Description    NVARCHAR(MAX)  = NULL,
    @CircularNumber NVARCHAR(100)  = NULL,
    @PublishDate    DATE,
    @ClubId         INT            = NULL,
    @Visibility     NVARCHAR(20)   = 'All',
    @CreatedBy      INT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.tbl_GOCircular (Title, Description, CircularNumber, PublishDate, ClubId, Visibility, CreatedBy)
    VALUES (@Title, @Description, @CircularNumber, @PublishDate, @ClubId, @Visibility, @CreatedBy);
    SELECT SCOPE_IDENTITY() AS CircularId;
END
GO

-- ══ sp_UpdateCircular (new) ═══════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_UpdateCircular
    @CircularId     INT,
    @Title          NVARCHAR(300),
    @Description    NVARCHAR(MAX)  = NULL,
    @CircularNumber NVARCHAR(100)  = NULL,
    @PublishDate    DATE,
    @Visibility     NVARCHAR(20)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.tbl_GOCircular
    SET Title          = @Title,
        Description    = @Description,
        CircularNumber = @CircularNumber,
        PublishDate    = @PublishDate,
        Visibility     = ISNULL(@Visibility, Visibility),
        UpdatedDate    = GETDATE()
    WHERE CircularId = @CircularId;
    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

-- ══ sp_DeleteCircular ════════════════════════════════════════════════════════
CREATE OR ALTER PROCEDURE sp_DeleteCircular
    @CircularId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @RowsAffected INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.tbl_GOCircularAttachments WHERE CircularId = @CircularId;
        DELETE FROM dbo.tbl_GOCircular WHERE CircularId = @CircularId;
        SET @RowsAffected = @@ROWCOUNT;

        IF @RowsAffected > 0
            DELETE FROM dbo.tbl_Notifications
            WHERE ModuleName = 'Circular' AND ReferenceId = @CircularId;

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

-- ══ sp_GetCircularById (updated to return new fields) ════════════════════════
CREATE OR ALTER PROCEDURE sp_GetCircularById
    @CircularId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT c.CircularId, c.Title, c.Description, c.CircularNumber,
           c.PublishDate, c.ClubId, c.Visibility, c.CreatedDate
    FROM dbo.tbl_GOCircular c
    WHERE c.CircularId = @CircularId;

    SELECT a.AttachmentId, a.CircularId, a.FileName, a.FilePath, a.UploadedDate
    FROM dbo.tbl_GOCircularAttachments a
    WHERE a.CircularId = @CircularId;
END
GO

-- ══ sp_GetFeed (updated to support visibility filtering) ═════════════════════
-- @ViewerUserId = NULL → show all (backwards compatible)
-- @ViewerUserId set → filter Visibility='Club' items to matching club only
CREATE OR ALTER PROCEDURE sp_GetFeed
    @PageNumber   INT = 1,
    @PageSize     INT = 10,
    @ViewerUserId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Offset      INT = (@PageNumber - 1) * @PageSize;
    DECLARE @ViewerClubId INT = NULL;

    -- Resolve viewer's club
    IF @ViewerUserId IS NOT NULL
        SELECT @ViewerClubId = ClubId FROM dbo.tbl_Members WHERE UserId = @ViewerUserId;

    SELECT * FROM (

        -- ── Member Posts (always visible) ────────────────────────
        SELECT
            p.PostId AS Id,
            'Post'   AS [Type],
            p.MemberId,
            COALESCE(m.FullName, 'IME Member') AS MemberName,
            u.Email,
            CAST(NULL AS NVARCHAR(255))        AS Title,
            p.Content                          AS Description,
            CASE WHEN EXISTS(SELECT 1 FROM tbl_PostMedia pm WHERE pm.PostId = p.PostId)
                 THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasImage,
            CAST(NULL AS NVARCHAR(500))        AS ImagePath,
            p.CreatedDate                      AS PostedDate
        FROM dbo.tbl_Posts p
        LEFT JOIN dbo.tbl_Members m ON m.MemberId = p.MemberId
        LEFT JOIN dbo.tbl_Users   u ON u.UserId   = m.UserId

        UNION ALL

        -- ── Activities (visibility-filtered) ─────────────────────
        SELECT
            a.ActivityId AS Id,
            'Activity'   AS [Type],
            a.CreatedBy  AS MemberId,
            COALESCE(m.FullName, 'IME Admin') AS MemberName,
            u.Email,
            a.ActivityName AS Title,
            a.Description,
            CAST(0 AS BIT) AS HasImage,
            CAST(NULL AS NVARCHAR(500)) AS ImagePath,
            COALESCE(CAST(a.ActivityDate AS DATETIME), a.CreatedDate) AS PostedDate
        FROM dbo.tbl_Activities a
        LEFT JOIN dbo.tbl_Members m ON m.UserId = a.CreatedBy
        LEFT JOIN dbo.tbl_Users   u ON u.UserId = a.CreatedBy
        WHERE a.Visibility = 'All'
           OR (@ViewerClubId IS NOT NULL AND a.Visibility = 'Club' AND a.ClubId = @ViewerClubId)

        UNION ALL

        -- ── News (always visible) ─────────────────────────────────
        SELECT
            n.NewsId  AS Id,
            'News'    AS [Type],
            n.CreatedBy AS MemberId,
            COALESCE(m.FullName, 'IME Admin') AS MemberName,
            u.Email,
            n.Title,
            n.ShortDescription AS Description,
            CASE WHEN n.CoverImagePath IS NOT NULL             THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasImage,
            n.CoverImagePath   AS ImagePath,
            CAST(n.PublishDate AS DATETIME) AS PostedDate
        FROM dbo.tbl_News n
        LEFT JOIN dbo.tbl_Members m ON m.UserId = n.CreatedBy
        LEFT JOIN dbo.tbl_Users   u ON u.UserId = n.CreatedBy

        UNION ALL

        -- ── Circulars (visibility-filtered) ──────────────────────
        SELECT
            c.CircularId AS Id,
            'Circular'   AS [Type],
            c.CreatedBy  AS MemberId,
            'IME Admin'  AS MemberName,
            CAST(NULL AS NVARCHAR(255)) AS Email,
            c.Title,
            c.Description,
            CAST(0 AS BIT) AS HasImage,
            CAST(NULL AS NVARCHAR(500)) AS ImagePath,
            CAST(c.PublishDate AS DATETIME) AS PostedDate
        FROM dbo.tbl_GOCircular c
        WHERE c.Visibility = 'All'
           OR (@ViewerClubId IS NOT NULL AND c.Visibility = 'Club' AND c.ClubId = @ViewerClubId)

    ) AS Feed
    ORDER BY Feed.PostedDate DESC
    OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;
END
GO

-- ══ sp_UserLogin (updated to return ClubId) ═══════════════════════════════════
-- NOTE: Only run this if your sp_UserLogin does NOT already return ClubId.
-- This preserves the existing ProfilePhoto (binary) and GraceExpiryDate columns.
CREATE OR ALTER PROCEDURE sp_UserLogin
    @Email        NVARCHAR(255),
    @PasswordHash NVARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        u.UserId, u.Email, u.RoleId, r.RoleName,
        m.MemberId, m.FullName, m.ProfilePhoto,
        m.ClubId,
        u.IsActive,
        m.MembershipStatus,
        m.GraceExpiryDate,
        CASE
            WHEN m.GraceExpiryDate IS NOT NULL AND m.GraceExpiryDate < GETDATE() THEN 'GRACE_EXPIRED'
            WHEN m.MembershipStatus = 'Active'  THEN 'Active'
            WHEN m.MembershipStatus = 'Pending' THEN 'Pending'
            ELSE m.MembershipStatus
        END AS LoginStatus
    FROM dbo.tbl_Users u
    INNER JOIN dbo.tbl_Roles r ON u.RoleId = r.RoleId
    LEFT JOIN dbo.tbl_Members m ON u.UserId = m.UserId
    WHERE u.Email = @Email AND u.PasswordHash = @PasswordHash AND u.IsActive = 1;

    IF @@ROWCOUNT > 0
        UPDATE dbo.tbl_Users SET LastLoginDate = GETDATE() WHERE Email = @Email;
END
GO
