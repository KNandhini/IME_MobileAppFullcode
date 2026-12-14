-- ============================================================
-- Club v2 Alterations: MultiAdmin + LogoPath
-- Run this if you already executed SQL_Club_Setup.sql
-- ============================================================

-- Requires 05_DistrictMaster.sql. A region can cover many districts, while
-- each district is assigned to at most one region.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.tbl_club', 'U') IS NULL
       OR OBJECT_ID('dbo.tbl_DistrictMaster', 'U') IS NULL
       OR COL_LENGTH('dbo.tbl_DistrictMaster', 'StateId') IS NULL
        THROW 50020, 'Run SQL_Club_Setup.sql and 05_DistrictMaster.sql before this migration.', 1;

    IF OBJECT_ID('dbo.tbl_ClubDistrict', 'U') IS NULL
        CREATE TABLE dbo.tbl_ClubDistrict (
            ClubId INT NOT NULL,
            DistrictId INT NOT NULL,
            CONSTRAINT PK_tbl_ClubDistrict PRIMARY KEY (ClubId, DistrictId)
        );

    IF OBJECT_ID('dbo.FK_tbl_ClubDistrict_Club', 'F') IS NULL
        ALTER TABLE dbo.tbl_ClubDistrict WITH CHECK
            ADD CONSTRAINT FK_tbl_ClubDistrict_Club
            FOREIGN KEY (ClubId) REFERENCES dbo.tbl_club(ClubId);

    IF OBJECT_ID('dbo.FK_tbl_ClubDistrict_District', 'F') IS NULL
        ALTER TABLE dbo.tbl_ClubDistrict WITH CHECK
            ADD CONSTRAINT FK_tbl_ClubDistrict_District
            FOREIGN KEY (DistrictId) REFERENCES dbo.tbl_DistrictMaster(Id);

    IF COL_LENGTH('dbo.tbl_club', 'District') IS NOT NULL
    BEGIN
        EXEC sys.sp_executesql N'
            IF EXISTS (
                SELECT 1
                FROM dbo.tbl_club c
                LEFT JOIN dbo.tbl_DistrictMaster d
                  ON d.StateId = c.StateId
                 AND (
                     LOWER(LTRIM(RTRIM(d.District))) = LOWER(LTRIM(RTRIM(c.District)))
                     OR (
                         LOWER(LTRIM(RTRIM(d.District))) IN (N''kanchipuram'', N''kancheepuram'')
                         AND LOWER(LTRIM(RTRIM(c.District))) IN (N''kanchipuram'', N''kancheepuram'')
                     )
                 )
                WHERE NULLIF(LTRIM(RTRIM(c.District)), '''') IS NOT NULL
                  AND d.Id IS NULL
            )
            BEGIN
                SELECT c.ClubId, c.ClubName, c.StateId, c.District
                FROM dbo.tbl_club c
                LEFT JOIN dbo.tbl_DistrictMaster d
                  ON d.StateId = c.StateId
                 AND (
                     LOWER(LTRIM(RTRIM(d.District))) = LOWER(LTRIM(RTRIM(c.District)))
                     OR (
                         LOWER(LTRIM(RTRIM(d.District))) IN (N''kanchipuram'', N''kancheepuram'')
                         AND LOWER(LTRIM(RTRIM(c.District))) IN (N''kanchipuram'', N''kancheepuram'')
                     )
                 )
                WHERE NULLIF(LTRIM(RTRIM(c.District)), '''') IS NOT NULL
                  AND d.Id IS NULL;
                THROW 50021, ''Some club districts could not be matched to tbl_DistrictMaster. Resolve the listed rows first.'', 1;
            END;

            INSERT INTO dbo.tbl_ClubDistrict (ClubId, DistrictId)
            SELECT c.ClubId, d.Id
            FROM dbo.tbl_club c
            JOIN dbo.tbl_DistrictMaster d
              ON d.StateId = c.StateId
             AND (
                 LOWER(LTRIM(RTRIM(d.District))) = LOWER(LTRIM(RTRIM(c.District)))
                 OR (
                     LOWER(LTRIM(RTRIM(d.District))) IN (N''kanchipuram'', N''kancheepuram'')
                     AND LOWER(LTRIM(RTRIM(c.District))) IN (N''kanchipuram'', N''kancheepuram'')
                 )
             )
            WHERE NULLIF(LTRIM(RTRIM(c.District)), '''') IS NOT NULL
              AND NOT EXISTS (
                  SELECT 1 FROM dbo.tbl_ClubDistrict cd
                  WHERE cd.ClubId = c.ClubId AND cd.DistrictId = d.Id
              );

            ALTER TABLE dbo.tbl_club DROP COLUMN District;';
    END;

    IF EXISTS (
        SELECT DistrictId
        FROM dbo.tbl_ClubDistrict
        GROUP BY DistrictId
        HAVING COUNT(DISTINCT ClubId) > 1
    )
    BEGIN
        SELECT cd.DistrictId, dm.District, cd.ClubId, c.ClubName
        FROM dbo.tbl_ClubDistrict cd
        JOIN dbo.tbl_club c ON c.ClubId = cd.ClubId
        JOIN dbo.tbl_DistrictMaster dm ON dm.Id = cd.DistrictId
        WHERE cd.DistrictId IN (
            SELECT DistrictId
            FROM dbo.tbl_ClubDistrict
            GROUP BY DistrictId
            HAVING COUNT(DISTINCT ClubId) > 1
        )
        ORDER BY cd.DistrictId, c.ClubName;

        THROW 50022, 'Some districts are assigned to multiple regions. Resolve the listed rows before rerunning this migration.', 1;
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.key_constraints
        WHERE parent_object_id = OBJECT_ID('dbo.tbl_ClubDistrict')
          AND name = 'UQ_tbl_ClubDistrict_District'
    )
        ALTER TABLE dbo.tbl_ClubDistrict
            ADD CONSTRAINT UQ_tbl_ClubDistrict_District UNIQUE (DistrictId);

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- 1. Drop old INT AdminMemberId, add VARCHAR AdminMemberIds + AdminMemberNames + LogoPath
IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tbl_club' AND COLUMN_NAME='AdminMemberId' AND DATA_TYPE='int')
BEGIN
    ALTER TABLE tbl_club DROP COLUMN AdminMemberId;
END
GO

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tbl_club' AND COLUMN_NAME='AdminMemberIds')
    ALTER TABLE tbl_club ADD AdminMemberIds VARCHAR(500) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tbl_club' AND COLUMN_NAME='AdminMemberNames')
    ALTER TABLE tbl_club ADD AdminMemberNames VARCHAR(1000) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='tbl_club' AND COLUMN_NAME='LogoPath')
    ALTER TABLE tbl_club ADD LogoPath VARCHAR(500) NULL;
GO

-- 2. Recreate stored procedures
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
        ClubType, EstablishedDate, TotalMembers, AdminMemberIds, AdminMemberNames,
        RegistrationNumber, IsActive, IsDeleted, CreatedBy, CreatedDate
    ) VALUES (
        @ClubName, @ClubCode, @Description,
        @CountryId, @StateId, @City, @AddressLine1, @AddressLine2, @Pincode,
        @ContactPersonName, @ContactNumber, @AlternateNumber, @Email, @Website,
        @ClubType, @EstablishedDate, @TotalMembers, @AdminMemberIds, @AdminMemberNames,
        @RegistrationNumber, @IsActive, 0, @CreatedBy, GETDATE()
    );
    DECLARE @NewClubId int = CONVERT(int, SCOPE_IDENTITY());

    IF NULLIF(LTRIM(RTRIM(@DistrictIds)), '') IS NOT NULL
    BEGIN
        IF EXISTS (
            SELECT 1 FROM STRING_SPLIT(@DistrictIds, ',')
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
            SELECT 1 FROM STRING_SPLIT(@DistrictIds, ',')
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

IF OBJECT_ID('sp_UpdateClubLogo', 'P') IS NOT NULL DROP PROCEDURE sp_UpdateClubLogo;
GO
CREATE PROCEDURE sp_UpdateClubLogo
    @ClubId     INT,
    @LogoPath   VARCHAR(500),
    @ModifiedBy VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE tbl_club
    SET LogoPath = @LogoPath, ModifiedBy = @ModifiedBy, ModifiedDate = GETDATE()
    WHERE ClubId = @ClubId AND IsDeleted = 0;
    SELECT @@ROWCOUNT AS RowsAffected;
END
GO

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

-- sp_GetNextClubCode
IF OBJECT_ID('sp_GetNextClubCode', 'P') IS NOT NULL DROP PROCEDURE sp_GetNextClubCode;
GO
CREATE PROCEDURE sp_GetNextClubCode
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaxNum INT;
    SELECT @MaxNum = MAX(TRY_CAST(SUBSTRING(ClubCode, 5, LEN(ClubCode)) AS INT))
    FROM tbl_club
    WHERE IsDeleted = 0 AND ClubCode LIKE 'CLUB[0-9]%';
    SELECT 'CLUB' + RIGHT('000' + CAST(ISNULL(@MaxNum, 0) + 1 AS VARCHAR(10)), 3) AS NextCode;
END
GO
