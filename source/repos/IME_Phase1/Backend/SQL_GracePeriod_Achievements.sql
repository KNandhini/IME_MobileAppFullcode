-- ============================================================
-- Run in SSMS on db_a85a40_ime
-- Changes: GraceExpiryDate, tbl_AchievementAttachments table,
--          sp_CreateUser, sp_UserLogin, sp_GetAllAchievements,
--          sp_CreateAchievement
-- ============================================================

-- ── 1. GraceExpiryDate column ──────────────────────────────
IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'tbl_Members' AND COLUMN_NAME = 'GraceExpiryDate'
)
BEGIN
    ALTER TABLE tbl_Members ADD GraceExpiryDate DATETIME NULL;
    PRINT 'GraceExpiryDate added to tbl_Members.';
END
ELSE
    PRINT 'GraceExpiryDate already exists.';
GO

-- ── 2. tbl_AchievementAttachments table ───────────────────
IF OBJECT_ID(N'dbo.tbl_AchievementAttachments', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[tbl_AchievementAttachments] (
        AttachmentId  INT           IDENTITY(1,1) PRIMARY KEY,
        AchievementId INT           NOT NULL,
        FileName      NVARCHAR(255) NULL,
        FilePath      NVARCHAR(500) NULL,
        UploadedDate  DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_tbl_AchAttach_Achievement
            FOREIGN KEY (AchievementId) REFERENCES [dbo].[tbl_Achievements](AchievementId)
            ON DELETE CASCADE
    );
    PRINT 'tbl_AchievementAttachments table created.';
END
ELSE
    PRINT 'tbl_AchievementAttachments already exists.';
GO

-- ── 3. sp_CreateUser ──────────────────────────────────────
--   Added: @CountryId, @StateId, @ClubId params
--   Added: GraceExpiryDate = +3 days on member insert
--   Changed: IsActive = 1 so user can login during grace period
--   Returns: CountryName, StateName, ClubName via LEFT JOINs
IF COL_LENGTH('dbo.tbl_Members', 'PANNumber') IS NULL
    ALTER TABLE dbo.tbl_Members ADD PANNumber NVARCHAR(10) NULL;
GO

CREATE OR ALTER PROCEDURE sp_CreateUser
    @Email            NVARCHAR(255),
    @PasswordHash     NVARCHAR(500),
    @RoleId           INT,
    @FullName         NVARCHAR(200),
    @Address          NVARCHAR(500)  = NULL,
    @ContactNumber    NVARCHAR(20)   = NULL,
    @Gender           NVARCHAR(10)   = NULL,
    @Age              INT            = NULL,
    @DateOfBirth      DATE,
    @Place            NVARCHAR(100)  = NULL,
    @DesignationId    INT            = NULL,
    @ProfilePhotoPath NVARCHAR(500)  = NULL,
    @CountryId        INT            = NULL,
    @StateId          INT            = NULL,
    @ClubId           INT            = NULL,
    @PANNumber        NVARCHAR(10)   = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- ── Duplicate check (outside transaction) ──────────────────────────────
    DECLARE @ExistingUserId  INT          = NULL;
    DECLARE @ExistingMemId   INT          = NULL;
    DECLARE @ExistingStatus  NVARCHAR(50) = NULL;
    DECLARE @ExistingExpiry  DATETIME     = NULL;

    SELECT
        @ExistingUserId = u.UserId,
        @ExistingMemId  = m.MemberId,
        @ExistingStatus = m.MembershipStatus,
        @ExistingExpiry = m.GraceExpiryDate
    FROM tbl_Users u
    LEFT JOIN tbl_Members m ON m.UserId = u.UserId
    WHERE u.Email = @Email;

    IF @ExistingUserId IS NOT NULL
    BEGIN
        -- Pending payment, grace still valid — let them resume
        IF @ExistingStatus = 'Pending'
           AND (@ExistingExpiry IS NULL OR @ExistingExpiry > GETDATE())
        BEGIN
            -- Refresh grace window so they get another 3 days from now
            UPDATE tbl_Members
            SET GraceExpiryDate = DATEADD(DAY, 3, GETDATE())
            WHERE MemberId = @ExistingMemId;

            SELECT @ExistingUserId AS UserId, @ExistingMemId AS MemberId,
                   'PENDING_PAYMENT' AS Message,
                   NULL AS CountryName, NULL AS StateName, NULL AS ClubName;
            RETURN;
        END

        -- Pending payment, grace EXPIRED — still allow them to pay
        IF @ExistingStatus = 'Pending'
           AND @ExistingExpiry IS NOT NULL AND @ExistingExpiry <= GETDATE()
        BEGIN
            -- Reset grace window from now so they can complete payment
            UPDATE tbl_Members
            SET GraceExpiryDate = DATEADD(DAY, 3, GETDATE())
            WHERE MemberId = @ExistingMemId;

            UPDATE tbl_Users SET IsActive = 1 WHERE UserId = @ExistingUserId;

            SELECT @ExistingUserId AS UserId, @ExistingMemId AS MemberId,
                   'GRACE_EXPIRED' AS Message,
                   NULL AS CountryName, NULL AS StateName, NULL AS ClubName;
            RETURN;
        END

        -- Fully registered (Active) — genuine duplicate
        SELECT -1 AS UserId, -1 AS MemberId, 'Email already registered' AS Message,
               NULL AS CountryName, NULL AS StateName, NULL AS ClubName;
        RETURN;
    END

    -- ── New registration ───────────────────────────────────────────────────
    BEGIN TRANSACTION;
    BEGIN TRY
        -- UserId is IDENTITY — do not specify it; SQL Server assigns it
        INSERT INTO tbl_Users (Email, PasswordHash, RoleId, IsActive)
        VALUES (@Email, @PasswordHash, @RoleId, 1);

        DECLARE @NewUserId INT = SCOPE_IDENTITY();

        INSERT INTO tbl_Members (
            UserId, FullName, Address, ContactNumber, Gender, Age,
            DateOfBirth, Place, DesignationId, ProfilePhotoPath,
            MembershipStatus, CountryId, StateId, ClubId, GraceExpiryDate, PANNumber
        )
        VALUES (
            @NewUserId, @FullName, @Address, @ContactNumber, @Gender, @Age,
            @DateOfBirth, @Place, @DesignationId, @ProfilePhotoPath,
            'Pending', @CountryId, @StateId, @ClubId,
            DATEADD(DAY, 3, GETDATE()), @PANNumber
        );

        DECLARE @NewMemberId INT = SCOPE_IDENTITY();

        COMMIT TRANSACTION;

        SELECT
            @NewUserId   AS UserId,
            @NewMemberId AS MemberId,
            'Success'    AS Message,
            c.CountryName,
            s.StateName,
            cl.ClubName
        FROM (SELECT 1 AS x) base
        LEFT JOIN tbl_Countries c  ON c.CountryId = @CountryId
        LEFT JOIN tbl_States    s  ON s.StateId   = @StateId
        LEFT JOIN tbl_Clubs     cl ON cl.ClubId   = @ClubId;

    END TRY
    BEGIN CATCH
        ROLLBACK TRANSACTION;
        SELECT -1 AS UserId, -1 AS MemberId, ERROR_MESSAGE() AS Message,
               NULL AS CountryName, NULL AS StateName, NULL AS ClubName;
    END CATCH
END
GO

-- ── 4. sp_UserLogin ───────────────────────────────────────
--   Added: MembershipStatus, GraceExpiryDate to SELECT
CREATE OR ALTER PROCEDURE sp_UserLogin
    @Email        NVARCHAR(100),
    @PasswordHash NVARCHAR(255)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        u.UserId,
        u.Email,
        u.PasswordHash,
        u.RoleId,
        u.IsActive,
        r.RoleName,
        m.MemberId,
        m.FullName,
        m.ProfilePhotoPath,
        m.ProfilePhoto,
        m.ClubId,
        m.MembershipStatus,
        m.GraceExpiryDate,
        CASE
            WHEN m.MembershipStatus = 'Pending'
                 AND m.GraceExpiryDate IS NOT NULL
                 AND m.GraceExpiryDate < GETDATE() THEN 'GRACE_EXPIRED'
            WHEN m.MembershipStatus = 'Pending'    THEN 'PENDING_PAYMENT'
            ELSE 'OK'
        END AS LoginStatus
    FROM tbl_Users u
    LEFT JOIN tbl_Roles   r ON r.RoleId = u.RoleId
    LEFT JOIN tbl_Members m ON m.UserId = u.UserId
    WHERE u.Email        = @Email
      AND u.PasswordHash = @PasswordHash
      AND u.IsActive     = 1;
END;
GO

-- ── 5. sp_GetAllAchievements ──────────────────────────────
--   Added: MemberPhotoPath alias, AttachmentPath (first attachment)
CREATE OR ALTER PROCEDURE sp_GetAllAchievements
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
            SELECT TOP 1 FilePath
            FROM dbo.tbl_AchievementAttachments aa
            WHERE aa.AchievementId = a.AchievementId
            ORDER BY aa.AttachmentId
        ) AS AttachmentPath
    FROM dbo.tbl_Achievements a
    LEFT JOIN dbo.tbl_Members m ON m.MemberId = a.MemberId
    ORDER BY a.CreatedDate DESC;
END;
GO

-- ── 6. sp_CreateAchievement ───────────────────────────────
--   Open to all users (role control is in the C# controller)
CREATE OR ALTER PROCEDURE sp_CreateAchievement
    @MemberId        INT,
    @Title           NVARCHAR(300),
    @PhotoPath       NVARCHAR(500) = NULL,
    @Description     NVARCHAR(MAX) = NULL,
    @AchievementDate DATE          = NULL,
    @CreatedBy       INT            = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MemberName NVARCHAR(200);
    SELECT @MemberName = FullName FROM dbo.tbl_Members WHERE MemberId = @MemberId;

    IF @MemberName IS NULL
        THROW 50001, 'Achievement member was not found.', 1;

    INSERT INTO dbo.tbl_Achievements
        (MemberId, MemberName, PhotoPath, Title, Description, AchievementDate, CreatedBy, CreatedDate)
    VALUES
        (@MemberId, @MemberName, @PhotoPath, @Title, @Description, @AchievementDate, @CreatedBy, GETDATE());

    SELECT SCOPE_IDENTITY() AS AchievementId;
END;
GO

-- ── 7. sp_UpdateAchievement ──────────────────────────────
CREATE OR ALTER PROCEDURE sp_UpdateAchievement
    @AchievementId   INT,
    @MemberId        INT,
    @Title           NVARCHAR(300),
    @Description     NVARCHAR(MAX) = NULL,
    @AchievementDate DATE          = NULL,
    @PhotoPath       NVARCHAR(500) = NULL   -- NULL = keep existing photo
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MemberName NVARCHAR(200);
    SELECT @MemberName = FullName FROM dbo.tbl_Members WHERE MemberId = @MemberId;

    IF @MemberName IS NULL
        THROW 50001, 'Achievement member was not found.', 1;

    UPDATE dbo.tbl_Achievements SET
        MemberId        = @MemberId,
        MemberName      = @MemberName,
        Title           = @Title,
        Description     = @Description,
        AchievementDate = @AchievementDate,
        PhotoPath       = COALESCE(@PhotoPath, PhotoPath),
        UpdatedDate     = GETDATE()
    WHERE AchievementId = @AchievementId;

    SELECT @@ROWCOUNT AS RowsAffected;
END;
GO

CREATE OR ALTER PROCEDURE sp_GetAchievementById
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
END;
GO

-- ── 8. sp_DeleteAchievement ──────────────────────────────
--   Delete attachment rows explicitly to support databases without ON DELETE CASCADE
CREATE OR ALTER PROCEDURE sp_DeleteAchievement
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
END;
GO

PRINT 'SQL_GracePeriod_Achievements applied successfully.';
