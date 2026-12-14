-- ============================================================
-- Club Master Setup: Tables + Stored Procedures
-- Deploy 05_DistrictMaster.sql and then SQL_Club_AlterV2.sql before
-- using district-based region selection in the API.
-- ============================================================

-- 1. tbl_country
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'tbl_country')
BEGIN
    CREATE TABLE tbl_country (
        CountryId   INT IDENTITY(1,1) PRIMARY KEY,
        CountryName VARCHAR(100) NOT NULL
    );

    INSERT INTO tbl_country (CountryName) VALUES ('India'), ('USA'), ('UK'), ('Canada'), ('Australia');
END
GO

-- 2. tbl_state
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'tbl_state')
BEGIN
    CREATE TABLE tbl_state (
        StateId   INT IDENTITY(1,1) PRIMARY KEY,
        StateName VARCHAR(100) NOT NULL,
        CountryId INT NOT NULL,
        CONSTRAINT FK_state_country FOREIGN KEY (CountryId) REFERENCES tbl_country(CountryId)
    );

    -- India states (CountryId = 1)
    INSERT INTO tbl_state (StateName, CountryId) VALUES
        ('Andhra Pradesh', 1), ('Arunachal Pradesh', 1), ('Assam', 1), ('Bihar', 1),
        ('Chhattisgarh', 1), ('Goa', 1), ('Gujarat', 1), ('Haryana', 1),
        ('Himachal Pradesh', 1), ('Jharkhand', 1), ('Karnataka', 1), ('Kerala', 1),
        ('Madhya Pradesh', 1), ('Maharashtra', 1), ('Manipur', 1), ('Meghalaya', 1),
        ('Mizoram', 1), ('Nagaland', 1), ('Odisha', 1), ('Punjab', 1),
        ('Rajasthan', 1), ('Sikkim', 1), ('Tamil Nadu', 1), ('Telangana', 1),
        ('Tripura', 1), ('Uttar Pradesh', 1), ('Uttarakhand', 1), ('West Bengal', 1),
        ('Delhi', 1), ('Jammu and Kashmir', 1), ('Ladakh', 1),
        ('Andaman and Nicobar Islands', 1), ('Chandigarh', 1),
        ('Dadra and Nagar Haveli', 1), ('Lakshadweep', 1), ('Puducherry', 1);
END
GO

-- 3. tbl_club
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'tbl_club')
BEGIN
    CREATE TABLE tbl_club (
        ClubId             INT IDENTITY(1,1) PRIMARY KEY,
        ClubName           VARCHAR(200)  NOT NULL,
        ClubCode           VARCHAR(50)   NULL,
        Description        VARCHAR(MAX)  NULL,
        -- Location
        CountryId          INT           NULL,
        StateId            INT           NULL,
        City               VARCHAR(100)  NULL,
        AddressLine1       VARCHAR(255)  NULL,
        AddressLine2       VARCHAR(255)  NULL,
        Pincode            VARCHAR(20)   NULL,
        -- Contact
        ContactPersonName  VARCHAR(150)  NULL,
        ContactNumber      VARCHAR(20)   NULL,
        AlternateNumber    VARCHAR(20)   NULL,
        Email              VARCHAR(150)  NULL,
        Website            VARCHAR(255)  NULL,
        -- Club Info
        ClubType           VARCHAR(100)  NULL,
        EstablishedDate    DATE          NULL,
        TotalMembers       INT           NULL DEFAULT 0,
        AdminMemberIds     VARCHAR(500)  NULL,
        AdminMemberNames   VARCHAR(1000) NULL,
        RegistrationNumber VARCHAR(100)  NULL,
        LogoPath           VARCHAR(500)  NULL,
        -- Status
        IsActive           BIT           NOT NULL DEFAULT 1,
        IsDeleted          BIT           NOT NULL DEFAULT 0,
        CreatedBy          VARCHAR(100)  NULL,
        CreatedDate        DATETIME      NOT NULL DEFAULT GETDATE(),
        ModifiedBy         VARCHAR(100)  NULL,
        ModifiedDate       DATETIME      NULL,
        CONSTRAINT FK_club_country FOREIGN KEY (CountryId) REFERENCES tbl_country(CountryId),
        CONSTRAINT FK_club_state   FOREIGN KEY (StateId)   REFERENCES tbl_state(StateId)
    );
END
GO

IF OBJECT_ID('dbo.tbl_ClubDistrict', 'U') IS NULL
   AND OBJECT_ID('dbo.tbl_DistrictMaster', 'U') IS NOT NULL
BEGIN
    CREATE TABLE dbo.tbl_ClubDistrict (
        ClubId INT NOT NULL,
        DistrictId INT NOT NULL,
        CONSTRAINT PK_tbl_ClubDistrict PRIMARY KEY (ClubId, DistrictId),
        CONSTRAINT FK_tbl_ClubDistrict_Club FOREIGN KEY (ClubId) REFERENCES dbo.tbl_club(ClubId),
        CONSTRAINT FK_tbl_ClubDistrict_District FOREIGN KEY (DistrictId) REFERENCES dbo.tbl_DistrictMaster(Id)
    );
END
GO

-- ============================================================
-- STORED PROCEDURES
-- ============================================================

-- sp_GetAllClubs
IF OBJECT_ID('sp_GetAllClubs', 'P') IS NOT NULL DROP PROCEDURE sp_GetAllClubs;
GO
CREATE PROCEDURE sp_GetAllClubs
    @PageNumber INT = 1,
    @PageSize   INT = 50,
    @Search     VARCHAR(200) = NULL,
    @IsActive   BIT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Offset INT = (@PageNumber - 1) * @PageSize;

    SELECT
        c.ClubId, c.ClubName, c.ClubCode, c.Description,
        c.CountryId, cn.CountryName,
        c.StateId,   st.StateName,
        c.City,
        STUFF((SELECT ',' + CONVERT(VARCHAR(12), cd.DistrictId)
               FROM dbo.tbl_ClubDistrict cd
               WHERE cd.ClubId = c.ClubId
               ORDER BY cd.DistrictId
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, '') AS DistrictIds,
        STUFF((SELECT ', ' + dm.District
               FROM dbo.tbl_ClubDistrict cd
               JOIN dbo.tbl_DistrictMaster dm ON dm.Id = cd.DistrictId
               WHERE cd.ClubId = c.ClubId
               ORDER BY dm.District
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Districts,
        c.AddressLine1, c.AddressLine2, c.Pincode,
        c.ContactPersonName, c.ContactNumber, c.AlternateNumber, c.Email, c.Website,
        c.ClubType, c.EstablishedDate, c.TotalMembers,
        c.AdminMemberIds, c.AdminMemberNames,
        c.RegistrationNumber, c.LogoPath,
        c.IsActive, c.IsDeleted,
        c.CreatedBy, c.CreatedDate, c.ModifiedBy, c.ModifiedDate
    FROM tbl_club c
    LEFT JOIN tbl_country cn ON cn.CountryId = c.CountryId
    LEFT JOIN tbl_state   st ON st.StateId   = c.StateId
    WHERE c.IsDeleted = 0
      AND (@IsActive IS NULL OR c.IsActive = @IsActive)
      AND (@Search IS NULL OR @Search = ''
           OR c.ClubName LIKE '%' + @Search + '%'
           OR c.ClubCode LIKE '%' + @Search + '%'
           OR c.City     LIKE '%' + @Search + '%')
    ORDER BY c.CreatedDate DESC
    OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;
END
GO

-- sp_GetClubById
IF OBJECT_ID('sp_GetClubById', 'P') IS NOT NULL DROP PROCEDURE sp_GetClubById;
GO
CREATE PROCEDURE sp_GetClubById
    @ClubId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        c.ClubId, c.ClubName, c.ClubCode, c.Description,
        c.CountryId, cn.CountryName,
        c.StateId,   st.StateName,
        c.City,
        STUFF((SELECT ',' + CONVERT(VARCHAR(12), cd.DistrictId)
               FROM dbo.tbl_ClubDistrict cd
               WHERE cd.ClubId = c.ClubId
               ORDER BY cd.DistrictId
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, '') AS DistrictIds,
        STUFF((SELECT ', ' + dm.District
               FROM dbo.tbl_ClubDistrict cd
               JOIN dbo.tbl_DistrictMaster dm ON dm.Id = cd.DistrictId
               WHERE cd.ClubId = c.ClubId
               ORDER BY dm.District
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Districts,
        c.AddressLine1, c.AddressLine2, c.Pincode,
        c.ContactPersonName, c.ContactNumber, c.AlternateNumber, c.Email, c.Website,
        c.ClubType, c.EstablishedDate, c.TotalMembers,
        c.AdminMemberIds, c.AdminMemberNames,
        c.RegistrationNumber, c.LogoPath,
        c.IsActive, c.IsDeleted,
        c.CreatedBy, c.CreatedDate, c.ModifiedBy, c.ModifiedDate
    FROM tbl_club c
    LEFT JOIN tbl_country cn ON cn.CountryId = c.CountryId
    LEFT JOIN tbl_state   st ON st.StateId   = c.StateId
    WHERE c.ClubId = @ClubId AND c.IsDeleted = 0;
END
GO

IF OBJECT_ID('sp_GetClubsByDistrict', 'P') IS NOT NULL DROP PROCEDURE sp_GetClubsByDistrict;
GO
CREATE PROCEDURE sp_GetClubsByDistrict
    @DistrictId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        c.ClubId, c.ClubName, c.ClubCode, c.Description,
        c.CountryId, cn.CountryName,
        c.StateId, st.StateName,
        c.City,
        STUFF((SELECT ',' + CONVERT(VARCHAR(12), cd2.DistrictId)
               FROM dbo.tbl_ClubDistrict cd2
               WHERE cd2.ClubId = c.ClubId
               ORDER BY cd2.DistrictId
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, '') AS DistrictIds,
        STUFF((SELECT ', ' + dm2.District
               FROM dbo.tbl_ClubDistrict cd2
               JOIN dbo.tbl_DistrictMaster dm2 ON dm2.Id = cd2.DistrictId
               WHERE cd2.ClubId = c.ClubId
               ORDER BY dm2.District
               FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Districts,
        c.AddressLine1, c.AddressLine2, c.Pincode,
        c.ContactPersonName, c.ContactNumber, c.AlternateNumber, c.Email, c.Website,
        c.ClubType, c.EstablishedDate, c.TotalMembers,
        c.AdminMemberIds, c.AdminMemberNames,
        c.RegistrationNumber, c.LogoPath,
        c.IsActive, c.IsDeleted,
        c.CreatedBy, c.CreatedDate, c.ModifiedBy, c.ModifiedDate
    FROM dbo.tbl_club c
    LEFT JOIN dbo.tbl_country cn ON cn.CountryId = c.CountryId
    LEFT JOIN dbo.tbl_state st ON st.StateId = c.StateId
    WHERE c.IsDeleted = 0 AND c.IsActive = 1
      AND EXISTS (
          SELECT 1 FROM dbo.tbl_ClubDistrict cd
          WHERE cd.ClubId = c.ClubId AND cd.DistrictId = @DistrictId
      )
    ORDER BY c.ClubName;
END
GO

-- sp_CreateClub
IF OBJECT_ID('sp_CreateClub', 'P') IS NOT NULL DROP PROCEDURE sp_CreateClub;
GO
CREATE PROCEDURE sp_CreateClub
    @ClubName           VARCHAR(200),
    @ClubCode           VARCHAR(50)   = NULL,
    @Description        VARCHAR(MAX)  = NULL,
    @CountryId          INT           = NULL,
    @StateId            INT           = NULL,
    @City               VARCHAR(100)  = NULL,
    @DistrictIds        VARCHAR(MAX)  = NULL,
    @AddressLine1       VARCHAR(255)  = NULL,
    @AddressLine2       VARCHAR(255)  = NULL,
    @Pincode            VARCHAR(20)   = NULL,
    @ContactPersonName  VARCHAR(150)  = NULL,
    @ContactNumber      VARCHAR(20)   = NULL,
    @AlternateNumber    VARCHAR(20)   = NULL,
    @Email              VARCHAR(150)  = NULL,
    @Website            VARCHAR(255)  = NULL,
    @ClubType           VARCHAR(100)  = NULL,
    @EstablishedDate    DATE          = NULL,
    @TotalMembers       INT           = 0,
    @AdminMemberIds     VARCHAR(500)  = NULL,
    @AdminMemberNames   VARCHAR(1000) = NULL,
    @RegistrationNumber VARCHAR(100)  = NULL,
    @IsActive           BIT           = 1,
    @CreatedBy          VARCHAR(100)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

    INSERT INTO tbl_club (
        ClubName, ClubCode, Description,
        CountryId, StateId, City, AddressLine1, AddressLine2, Pincode,
        ContactPersonName, ContactNumber, AlternateNumber, Email, Website,
        ClubType, EstablishedDate, TotalMembers, AdminMemberIds, AdminMemberNames, RegistrationNumber,
        IsActive, IsDeleted, CreatedBy, CreatedDate
    ) VALUES (
        @ClubName, @ClubCode, @Description,
        @CountryId, @StateId, @City, @AddressLine1, @AddressLine2, @Pincode,
        @ContactPersonName, @ContactNumber, @AlternateNumber, @Email, @Website,
        @ClubType, @EstablishedDate, @TotalMembers, @AdminMemberIds, @AdminMemberNames, @RegistrationNumber,
        @IsActive, 0, @CreatedBy, GETDATE()
    );
    DECLARE @NewClubId int = CONVERT(int, SCOPE_IDENTITY());

    IF NULLIF(LTRIM(RTRIM(@DistrictIds)), '') IS NOT NULL
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM STRING_SPLIT(@DistrictIds, ',')
            WHERE TRY_CONVERT(int, LTRIM(RTRIM(value))) IS NULL
        )
            THROW 50010, 'DistrictIds must contain valid integer IDs.', 1;

        IF EXISTS (
            SELECT 1
            FROM STRING_SPLIT(@DistrictIds, ',') ids
            LEFT JOIN dbo.tbl_DistrictMaster d
              ON d.Id = TRY_CONVERT(int, LTRIM(RTRIM(ids.value)))
            WHERE d.Id IS NULL OR @StateId IS NULL OR d.StateId <> @StateId
        )
            THROW 50011, 'Every district must belong to the selected state.', 1;

        INSERT INTO dbo.tbl_ClubDistrict (ClubId, DistrictId)
        SELECT DISTINCT @NewClubId, TRY_CONVERT(int, LTRIM(RTRIM(value)))
        FROM STRING_SPLIT(@DistrictIds, ',');
    END;

    COMMIT TRANSACTION;
    SELECT @NewClubId AS NewClubId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END
GO

-- sp_UpdateClub
IF OBJECT_ID('sp_UpdateClub', 'P') IS NOT NULL DROP PROCEDURE sp_UpdateClub;
GO
CREATE PROCEDURE sp_UpdateClub
    @ClubId             INT,
    @ClubName           VARCHAR(200),
    @ClubCode           VARCHAR(50)   = NULL,
    @Description        VARCHAR(MAX)  = NULL,
    @CountryId          INT           = NULL,
    @StateId            INT           = NULL,
    @City               VARCHAR(100)  = NULL,
    @DistrictIds        VARCHAR(MAX)  = NULL,
    @AddressLine1       VARCHAR(255)  = NULL,
    @AddressLine2       VARCHAR(255)  = NULL,
    @Pincode            VARCHAR(20)   = NULL,
    @ContactPersonName  VARCHAR(150)  = NULL,
    @ContactNumber      VARCHAR(20)   = NULL,
    @AlternateNumber    VARCHAR(20)   = NULL,
    @Email              VARCHAR(150)  = NULL,
    @Website            VARCHAR(255)  = NULL,
    @ClubType           VARCHAR(100)  = NULL,
    @EstablishedDate    DATE          = NULL,
    @TotalMembers       INT           = 0,
    @AdminMemberIds     VARCHAR(500)  = NULL,
    @AdminMemberNames   VARCHAR(1000) = NULL,
    @RegistrationNumber VARCHAR(100)  = NULL,
    @IsActive           BIT           = 1,
    @ModifiedBy         VARCHAR(100)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

    UPDATE tbl_club SET
        ClubName           = @ClubName,
        ClubCode           = @ClubCode,
        Description        = @Description,
        CountryId          = @CountryId,
        StateId            = @StateId,
        City               = @City,
        AddressLine1       = @AddressLine1,
        AddressLine2       = @AddressLine2,
        Pincode            = @Pincode,
        ContactPersonName  = @ContactPersonName,
        ContactNumber      = @ContactNumber,
        AlternateNumber    = @AlternateNumber,
        Email              = @Email,
        Website            = @Website,
        ClubType           = @ClubType,
        EstablishedDate    = @EstablishedDate,
        TotalMembers       = @TotalMembers,
        AdminMemberIds     = @AdminMemberIds,
        AdminMemberNames   = @AdminMemberNames,
        RegistrationNumber = @RegistrationNumber,
        IsActive           = @IsActive,
        ModifiedBy         = @ModifiedBy,
        ModifiedDate       = GETDATE()
    WHERE ClubId = @ClubId AND IsDeleted = 0;
    DECLARE @RowsAffected int = @@ROWCOUNT;

    IF @RowsAffected > 0 AND NULLIF(LTRIM(RTRIM(@DistrictIds)), '') IS NOT NULL
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM STRING_SPLIT(@DistrictIds, ',')
            WHERE TRY_CONVERT(int, LTRIM(RTRIM(value))) IS NULL
        )
            THROW 50010, 'DistrictIds must contain valid integer IDs.', 1;

        IF EXISTS (
            SELECT 1
            FROM STRING_SPLIT(@DistrictIds, ',') ids
            LEFT JOIN dbo.tbl_DistrictMaster d
              ON d.Id = TRY_CONVERT(int, LTRIM(RTRIM(ids.value)))
            WHERE d.Id IS NULL OR @StateId IS NULL OR d.StateId <> @StateId
        )
            THROW 50011, 'Every district must belong to the selected state.', 1;

        DELETE FROM dbo.tbl_ClubDistrict WHERE ClubId = @ClubId;
        INSERT INTO dbo.tbl_ClubDistrict (ClubId, DistrictId)
        SELECT DISTINCT @ClubId, TRY_CONVERT(int, LTRIM(RTRIM(value)))
        FROM STRING_SPLIT(@DistrictIds, ',');
    END
    ELSE IF @RowsAffected > 0
        DELETE FROM dbo.tbl_ClubDistrict WHERE ClubId = @ClubId;
        COMMIT TRANSACTION;
        SELECT @RowsAffected AS RowsAffected;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END
GO

-- sp_DeleteClub (soft delete)
IF OBJECT_ID('sp_DeleteClub', 'P') IS NOT NULL DROP PROCEDURE sp_DeleteClub;
GO
CREATE PROCEDURE sp_DeleteClub
    @ClubId     INT,
    @ModifiedBy VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE tbl_club
    SET IsDeleted = 1, IsActive = 0, ModifiedBy = @ModifiedBy, ModifiedDate = GETDATE()
    WHERE ClubId = @ClubId;
    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

-- sp_GetCountries
IF OBJECT_ID('sp_GetCountries', 'P') IS NOT NULL DROP PROCEDURE sp_GetCountries;
GO
CREATE PROCEDURE sp_GetCountries
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CountryId, CountryName FROM tbl_country ORDER BY CountryName;
END
GO

-- sp_GetStatesByCountry
IF OBJECT_ID('sp_GetStatesByCountry', 'P') IS NOT NULL DROP PROCEDURE sp_GetStatesByCountry;
GO
CREATE PROCEDURE sp_GetStatesByCountry
    @CountryId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT StateId, StateName FROM tbl_state WHERE CountryId = @CountryId ORDER BY StateName;
END
GO
