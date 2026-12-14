-- Rename the three confirmed clubs in place and seed the remaining regions.
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @Rename TABLE (ClubId int PRIMARY KEY, OldName varchar(200), NewName varchar(200));
    INSERT INTO @Rename (ClubId, OldName, NewName) VALUES
        (2, 'Indian Municipal Engineers Welfare Association', 'North Region'),
        (6, 'Urban Infrastructure Development Forum', 'South Region'),
        (7, 'Smart City Engineers Forum', 'East Region');

    IF EXISTS (
        SELECT 1 FROM @Rename r
        LEFT JOIN dbo.tbl_club c WITH (UPDLOCK, HOLDLOCK) ON c.ClubId = r.ClubId
        WHERE c.ClubId IS NULL OR c.IsDeleted = 1 OR c.IsActive = 0
           OR c.ClubName NOT IN (r.OldName, r.NewName)
    )
        THROW 50001, 'The existing club IDs do not match the confirmed migration mapping.', 1;

    UPDATE c
    SET ClubName = r.NewName, ClubType = 'Regional', ModifiedDate = GETDATE()
    FROM dbo.tbl_club c
    JOIN @Rename r ON r.ClubId = c.ClubId
    WHERE c.ClubName <> r.NewName OR ISNULL(c.ClubType, '') <> 'Regional';

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE object_id = OBJECT_ID('dbo.tbl_club') AND name = 'UX_tbl_club_ClubName_NotDeleted'
    )
        CREATE UNIQUE INDEX UX_tbl_club_ClubName_NotDeleted
            ON dbo.tbl_club (ClubName) WHERE IsDeleted = 0;

    IF NOT EXISTS (SELECT 1 FROM dbo.tbl_club WITH (UPDLOCK, HOLDLOCK) WHERE ClubName = 'West Region' AND IsDeleted = 0)
        INSERT INTO dbo.tbl_club (ClubName, ClubCode, ClubType, IsActive, IsDeleted)
        VALUES ('West Region', 'REG-WEST', 'Regional', 1, 0);

    IF NOT EXISTS (SELECT 1 FROM dbo.tbl_club WITH (UPDLOCK, HOLDLOCK) WHERE ClubName = 'Central Region' AND IsDeleted = 0)
        INSERT INTO dbo.tbl_club (ClubName, ClubCode, ClubType, IsActive, IsDeleted)
        VALUES ('Central Region', 'REG-CENTRAL', 'Regional', 1, 0);

    IF (SELECT COUNT(*) FROM dbo.tbl_club
        WHERE ClubType = 'Regional' AND IsActive = 1 AND IsDeleted = 0
          AND ClubName IN ('North Region', 'South Region', 'East Region', 'West Region', 'Central Region')) <> 5
        THROW 50002, 'All five regional clubs must be active after migration.', 1;

    IF OBJECT_ID('dbo.tbl_ClubDistrict', 'U') IS NOT NULL
       AND OBJECT_ID('dbo.tbl_DistrictMaster', 'U') IS NOT NULL
    BEGIN
    EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_GetAllClubs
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
        STUFF((SELECT '','' + CONVERT(VARCHAR(12), cd.DistrictId)
               FROM dbo.tbl_ClubDistrict cd
               WHERE cd.ClubId = c.ClubId
               ORDER BY cd.DistrictId
               FOR XML PATH(''''), TYPE).value(''.'', ''NVARCHAR(MAX)''), 1, 1, '''') AS DistrictIds,
        STUFF((SELECT '', '' + dm.District
               FROM dbo.tbl_ClubDistrict cd
               JOIN dbo.tbl_DistrictMaster dm ON dm.Id = cd.DistrictId
               WHERE cd.ClubId = c.ClubId
               ORDER BY dm.District
               FOR XML PATH(''''), TYPE).value(''.'', ''NVARCHAR(MAX)''), 1, 2, '''') AS Districts,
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
      AND (@Search IS NULL OR @Search = ''''
           OR c.ClubName LIKE ''%'' + @Search + ''%''
           OR c.ClubCode LIKE ''%'' + @Search + ''%''
           OR c.City     LIKE ''%'' + @Search + ''%'')
    ORDER BY
        CASE WHEN c.ClubType = ''Regional'' THEN 0 ELSE 1 END,
        CASE WHEN c.ClubType = ''Regional'' THEN c.ClubId END,
        c.CreatedDate DESC, c.ClubId DESC
    OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;
END');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
