IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Activities') AND name = 'ClubId')
    ALTER TABLE dbo.tbl_Activities ADD ClubId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Activities') AND name = 'Visibility')
    ALTER TABLE dbo.tbl_Activities ADD Visibility NVARCHAR(20) NOT NULL CONSTRAINT DF_tblActivities_Visibility DEFAULT 'All';
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Activities') AND name = 'Coordinator')
    ALTER TABLE dbo.tbl_Activities ADD Coordinator NVARCHAR(200) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Activities') AND name = 'Status')
    ALTER TABLE dbo.tbl_Activities ADD Status NVARCHAR(50) NOT NULL CONSTRAINT DF_tblActivities_Status DEFAULT 'Upcoming';
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Activities') AND name = 'RegistrationDeadline')
    ALTER TABLE dbo.tbl_Activities ADD RegistrationDeadline DATE NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_GOCircular') AND name = 'ClubId')
    ALTER TABLE dbo.tbl_GOCircular ADD ClubId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_GOCircular') AND name = 'Visibility')
    ALTER TABLE dbo.tbl_GOCircular ADD Visibility NVARCHAR(20) NOT NULL CONSTRAINT DF_tblGOCircular_Visibility DEFAULT 'All';
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tbl_Members') AND name = 'ClubId')
    ALTER TABLE dbo.tbl_Members ADD ClubId INT NULL;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAllActivities
    @PageNumber INT = 1,
    @PageSize INT = 20,
    @ClubId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Offset INT = (@PageNumber - 1) * @PageSize;

    SELECT
        a.ActivityId,
        a.ActivityName,
        a.Description,
        a.ActivityDate,
        a.Venue,
        a.Time,
        a.ChiefGuest,
        a.Coordinator,
        a.Status,
        a.RegistrationDeadline,
        a.ClubId,
        a.Visibility,
        a.CreatedBy,
        a.CreatedDate,
        (
            SELECT COUNT(*)
            FROM dbo.tbl_ActivityAttachments attachment
            WHERE attachment.ActivityId = a.ActivityId
        ) AS AttachmentCount
    FROM dbo.tbl_Activities a
    WHERE @ClubId IS NULL OR a.ClubId = @ClubId
    ORDER BY a.ActivityDate DESC
    OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetActivityById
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

CREATE OR ALTER PROCEDURE dbo.sp_CreateActivity
    @ActivityName NVARCHAR(200),
    @Description NVARCHAR(MAX) = NULL,
    @ActivityDate DATE = NULL,
    @Venue NVARCHAR(300) = NULL,
    @Time NVARCHAR(50) = NULL,
    @ChiefGuest NVARCHAR(200) = NULL,
    @Coordinator NVARCHAR(200) = NULL,
    @Status NVARCHAR(50) = 'Upcoming',
    @RegistrationDeadline DATE = NULL,
    @ClubId INT = NULL,
    @Visibility NVARCHAR(20) = 'All',
    @CreatedBy INT,
    @CreatedDate DATETIME = NULL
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

CREATE OR ALTER PROCEDURE dbo.sp_UpdateActivity
    @ActivityId INT,
    @ActivityName NVARCHAR(200),
    @Description NVARCHAR(MAX) = NULL,
    @ActivityDate DATE = NULL,
    @Venue NVARCHAR(300) = NULL,
    @Time NVARCHAR(50) = NULL,
    @ChiefGuest NVARCHAR(200) = NULL,
    @Coordinator NVARCHAR(200) = NULL,
    @Status NVARCHAR(50) = NULL,
    @RegistrationDeadline DATE = NULL,
    @Visibility NVARCHAR(20) = NULL,
    @UpdatedDate DATETIME = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.tbl_Activities
    SET ActivityName = @ActivityName,
        Description = @Description,
        ActivityDate = @ActivityDate,
        Venue = @Venue,
        Time = @Time,
        ChiefGuest = @ChiefGuest,
        Coordinator = ISNULL(@Coordinator, Coordinator),
        Status = ISNULL(@Status, Status),
        RegistrationDeadline = ISNULL(@RegistrationDeadline, RegistrationDeadline),
        Visibility = ISNULL(@Visibility, Visibility),
        UpdatedDate = COALESCE(@UpdatedDate, GETDATE())
    WHERE ActivityId = @ActivityId;

    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAllCirculars
    @ClubId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.CircularId,
        c.Title,
        c.Description,
        c.CircularNumber,
        c.PublishDate,
        c.ClubId,
        c.Visibility,
        c.CreatedDate,
        (
            SELECT COUNT(*)
            FROM dbo.tbl_GOCircularAttachments attachment
            WHERE attachment.CircularId = c.CircularId
        ) AS AttachmentCount
    FROM dbo.tbl_GOCircular c
    WHERE @ClubId IS NULL OR c.ClubId = @ClubId
    ORDER BY c.PublishDate DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_CreateCircular
    @Title NVARCHAR(300),
    @Description NVARCHAR(MAX) = NULL,
    @CircularNumber NVARCHAR(100) = NULL,
    @PublishDate DATE,
    @ClubId INT = NULL,
    @Visibility NVARCHAR(20) = 'All',
    @CreatedBy INT
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.tbl_GOCircular
        (Title, Description, CircularNumber, PublishDate, ClubId, Visibility, CreatedBy)
    VALUES
        (@Title, @Description, @CircularNumber, @PublishDate, @ClubId, @Visibility, @CreatedBy);

    SELECT SCOPE_IDENTITY() AS CircularId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdateCircular
    @CircularId INT,
    @Title NVARCHAR(300),
    @Description NVARCHAR(MAX) = NULL,
    @CircularNumber NVARCHAR(100) = NULL,
    @PublishDate DATE,
    @Visibility NVARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.tbl_GOCircular
    SET Title = @Title,
        Description = @Description,
        CircularNumber = @CircularNumber,
        PublishDate = @PublishDate,
        Visibility = ISNULL(@Visibility, Visibility),
        UpdatedDate = GETDATE()
    WHERE CircularId = @CircularId;

    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteCircular
    @CircularId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @RowsAffected INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.tbl_GOCircularAttachments
        WHERE CircularId = @CircularId;

        DELETE FROM dbo.tbl_GOCircular
        WHERE CircularId = @CircularId;

        SET @RowsAffected = @@ROWCOUNT;

        IF @RowsAffected > 0
            DELETE FROM dbo.tbl_Notifications
            WHERE ModuleName = 'Circular'
              AND ReferenceId = @CircularId;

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

CREATE OR ALTER PROCEDURE dbo.sp_GetCircularById
    @CircularId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.CircularId,
        c.Title,
        c.Description,
        c.CircularNumber,
        c.PublishDate,
        c.ClubId,
        c.Visibility,
        c.CreatedDate
    FROM dbo.tbl_GOCircular c
    WHERE c.CircularId = @CircularId;

    SELECT
        AttachmentId,
        CircularId,
        FileName,
        FilePath,
        UploadedDate
    FROM dbo.tbl_GOCircularAttachments
    WHERE CircularId = @CircularId;
END
GO
