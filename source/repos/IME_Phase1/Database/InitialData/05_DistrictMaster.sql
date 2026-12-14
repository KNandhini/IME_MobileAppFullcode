-- Code uses the Government of India's Local Government Directory district codes.
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.tbl_state', 'U') IS NULL
        THROW 50000, 'dbo.tbl_state must exist before the district master is initialized.', 1;

    DECLARE @TamilNaduStateId int;
    SELECT @TamilNaduStateId = StateId
    FROM dbo.tbl_state
    WHERE StateName = N'Tamil Nadu';

    IF @TamilNaduStateId IS NULL
        THROW 50000, 'Tamil Nadu is missing from dbo.tbl_state.', 1;

    IF OBJECT_ID('dbo.tbl_DistrictMaster', 'U') IS NULL
        CREATE TABLE dbo.tbl_DistrictMaster (
            Id int IDENTITY(1,1) NOT NULL CONSTRAINT PK_tbl_DistrictMaster PRIMARY KEY,
            Code int NOT NULL CONSTRAINT UQ_tbl_DistrictMaster_Code UNIQUE,
            District nvarchar(100) NOT NULL,
            StateId int NULL
        );

    IF COL_LENGTH('dbo.tbl_DistrictMaster', 'StateId') IS NULL
        ALTER TABLE dbo.tbl_DistrictMaster ADD StateId int NULL;

    IF EXISTS (
        SELECT 1
        FROM sys.key_constraints
        WHERE parent_object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
          AND name = 'UQ_tbl_DistrictMaster_District'
    )
        ALTER TABLE dbo.tbl_DistrictMaster
            DROP CONSTRAINT UQ_tbl_DistrictMaster_District;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.key_constraints
        WHERE parent_object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
          AND name = 'UQ_tbl_DistrictMaster_State_District'
    )
        EXEC(N'ALTER TABLE dbo.tbl_DistrictMaster
            ADD CONSTRAINT UQ_tbl_DistrictMaster_State_District UNIQUE (StateId, District);');

    IF OBJECT_ID('dbo.FK_tbl_DistrictMaster_State', 'F') IS NULL
        EXEC(N'ALTER TABLE dbo.tbl_DistrictMaster WITH CHECK
            ADD CONSTRAINT FK_tbl_DistrictMaster_State
            FOREIGN KEY (StateId) REFERENCES dbo.tbl_state(StateId);');

    CREATE TABLE #TamilNaduDistricts
    (
        LgdCode int NOT NULL PRIMARY KEY,
        District nvarchar(100) NOT NULL UNIQUE
    );

    INSERT INTO #TamilNaduDistricts (LgdCode, District)
    VALUES
        (610, N'Ariyalur'),
        (730, N'Chengalpattu'),
        (568, N'Chennai'),
        (569, N'Coimbatore'),
        (570, N'Cuddalore'),
        (571, N'Dharmapuri'),
        (572, N'Dindigul'),
        (573, N'Erode'),
        (729, N'Kallakurichi'),
        (574, N'Kanchipuram'),
        (575, N'Kanniyakumari'),
        (576, N'Karur'),
        (577, N'Krishnagiri'),
        (578, N'Madurai'),
        (735, N'Mayiladuthurai'),
        (579, N'Nagapattinam'),
        (580, N'Namakkal'),
        (581, N'Perambalur'),
        (582, N'Pudukkottai'),
        (583, N'Ramanathapuram'),
        (731, N'Ranipet'),
        (584, N'Salem'),
        (585, N'Sivaganga'),
        (733, N'Tenkasi'),
        (586, N'Thanjavur'),
        (587, N'The Nilgiris'),
        (588, N'Theni'),
        (589, N'Thiruvallur'),
        (590, N'Thiruvarur'),
        (594, N'Thoothukudi'),
        (591, N'Tiruchirappalli'),
        (592, N'Tirunelveli'),
        (732, N'Tirupathur'),
        (634, N'Tiruppur'),
        (593, N'Tiruvannamalai'),
        (595, N'Vellore'),
        (596, N'Viluppuram'),
        (597, N'Virudhunagar');

    EXEC sys.sp_executesql N'
        UPDATE d
        SET StateId = @StateId
        FROM dbo.tbl_DistrictMaster d
        JOIN #TamilNaduDistricts v
          ON d.Code = v.LgdCode
          OR (
              d.StateId IS NULL
              AND (
                  LOWER(LTRIM(RTRIM(d.District))) = LOWER(v.District)
                  OR (
                      LOWER(LTRIM(RTRIM(d.District))) IN (N''kanchipuram'', N''kancheepuram'')
                      AND LOWER(v.District) IN (N''kanchipuram'', N''kancheepuram'')
                  )
              )
          );

        INSERT INTO dbo.tbl_DistrictMaster (Code, District, StateId)
        SELECT v.LgdCode, v.District, @StateId
        FROM #TamilNaduDistricts v
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.tbl_DistrictMaster d WITH (UPDLOCK, HOLDLOCK)
            WHERE d.Code = v.LgdCode
               OR (
                   d.StateId = @StateId
                   AND (
                       LOWER(LTRIM(RTRIM(d.District))) = LOWER(v.District)
                       OR (
                           LOWER(LTRIM(RTRIM(d.District))) IN (N''kanchipuram'', N''kancheepuram'')
                           AND LOWER(v.District) IN (N''kanchipuram'', N''kancheepuram'')
                       )
                   )
               )
        );',
        N'@StateId int',
        @StateId = @TamilNaduStateId;

    IF COL_LENGTH('dbo.tbl_Members', 'DistrictId') IS NULL
        ALTER TABLE dbo.tbl_Members ADD DistrictId int NULL;

    IF OBJECT_ID('dbo.FK_tbl_Members_DistrictMaster', 'F') IS NULL
        ALTER TABLE dbo.tbl_Members WITH CHECK ADD CONSTRAINT FK_tbl_Members_DistrictMaster
            FOREIGN KEY (DistrictId) REFERENCES dbo.tbl_DistrictMaster (Id);

    DECLARE @Newline nchar(1) = NCHAR(10);
    DECLARE @CreateUser nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_CreateUser')), NCHAR(13), N'');
    DECLARE @GetProfile nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_GetMemberProfile')), NCHAR(13), N'');

    IF @CreateUser IS NULL OR @GetProfile IS NULL
        THROW 50001, 'The existing registration and member profile procedures are required.', 1;

    IF CHARINDEX(N'@DistrictId', @CreateUser) = 0
    BEGIN
        DECLARE @Parameter nvarchar(100) = N'@PANNumber         NVARCHAR(50) = NULL';
        DECLARE @Columns nvarchar(100) = N'Qualification,' + @Newline + N'            PANNumber';
        DECLARE @Values nvarchar(100) = N'@Qualification,' + @Newline + N'            @PANNumber';
        IF CHARINDEX(N'CREATE PROCEDURE', @CreateUser) = 0 OR CHARINDEX(@Parameter, @CreateUser) = 0
           OR CHARINDEX(@Columns, @CreateUser) = 0 OR CHARINDEX(@Values, @CreateUser) = 0
            THROW 50002, 'sp_CreateUser differs from the expected definition. Review the migration before applying it.', 1;

        SET @CreateUser = STUFF(@CreateUser, CHARINDEX(N'CREATE PROCEDURE', @CreateUser), 6, N'ALTER');
        SET @CreateUser = REPLACE(@CreateUser, @Parameter, @Parameter + N',' + @Newline + N'    @DistrictId        INT = NULL');
        SET @CreateUser = REPLACE(@CreateUser, @Columns, @Columns + N',' + @Newline + N'            DistrictId');
        SET @CreateUser = REPLACE(@CreateUser, @Values, @Values + N',' + @Newline + N'            @DistrictId');
        EXEC sys.sp_executesql @CreateUser;
    END;

    IF CHARINDEX(N'm.DistrictId', @GetProfile) = 0
    BEGIN
        DECLARE @ProfileColumn nvarchar(50) = N'        m.PANNumber';
        DECLARE @ProfileFilter nvarchar(50) = N'    WHERE m.MemberId = @MemberId;';
        IF CHARINDEX(N'CREATE PROCEDURE', @GetProfile) = 0 OR CHARINDEX(@ProfileColumn, @GetProfile) = 0
           OR CHARINDEX(@ProfileFilter, @GetProfile) = 0
            THROW 50003, 'sp_GetMemberProfile differs from the expected definition. Review the migration before applying it.', 1;

        SET @GetProfile = STUFF(@GetProfile, CHARINDEX(N'CREATE PROCEDURE', @GetProfile), 6, N'ALTER');
        SET @GetProfile = REPLACE(@GetProfile, @ProfileColumn,
            @ProfileColumn + N',' + @Newline + N'        m.DistrictId,' + @Newline + N'        dm.District AS DistrictName');
        SET @GetProfile = REPLACE(@GetProfile, @ProfileFilter,
            N'    LEFT JOIN dbo.tbl_DistrictMaster dm ON m.DistrictId = dm.Id' + @Newline + @ProfileFilter);
        EXEC sys.sp_executesql @GetProfile;
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
