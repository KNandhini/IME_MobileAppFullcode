-- ============================================================
-- Municipal Corporation Setup: Tables, SPs, Seed Data
-- ============================================================

-- 1. tbl_district
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'tbl_district')
BEGIN
    CREATE TABLE tbl_district (
        DistrictId   INT IDENTITY(1,1) PRIMARY KEY,
        DistrictName VARCHAR(100) NOT NULL,
        StateId      INT NOT NULL,
        CONSTRAINT FK_district_state FOREIGN KEY (StateId) REFERENCES tbl_state(StateId)
    );
END
GO

-- 2. tbl_municipal_corporation
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'tbl_municipal_corporation')
BEGIN
    CREATE TABLE tbl_municipal_corporation (
        CorpId          INT IDENTITY(1,1) PRIMARY KEY,
        CorpName        VARCHAR(200) NOT NULL,
        CorpCode        VARCHAR(20)  NULL,
        DistrictId      INT NOT NULL,
        StateId         INT NOT NULL,
        CountryId       INT NOT NULL,
        Address         VARCHAR(500) NULL,
        ContactNumber   VARCHAR(20)  NULL,
        Email           VARCHAR(100) NULL,
        Website         VARCHAR(200) NULL,
        EstablishedYear INT          NULL,
        WardCount       INT          NULL,
        MayorName       VARCHAR(150) NULL,
        Population      VARCHAR(50)  NULL,
        Area            VARCHAR(50)  NULL,
        IsActive        BIT NOT NULL DEFAULT 1,
        CONSTRAINT FK_corp_DistrictMaster FOREIGN KEY (DistrictId) REFERENCES dbo.tbl_DistrictMaster(Id),
        CONSTRAINT FK_corp_state    FOREIGN KEY (StateId)    REFERENCES tbl_state(StateId),
        CONSTRAINT FK_corp_country  FOREIGN KEY (CountryId)  REFERENCES tbl_country(CountryId)
    );
END
GO

-- ============================================================
-- Seed Districts (India)
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM tbl_district)
BEGIN
    DECLARE @TN  INT, @MH INT, @KA INT, @AP INT, @TG INT,
            @DL  INT, @WB INT, @GJ INT, @UP INT, @RJ INT,
            @KL  INT, @MP INT, @PB INT, @HR INT, @OD INT;

    SELECT @TN = StateId FROM tbl_state WHERE StateName = 'Tamil Nadu';
    SELECT @MH = StateId FROM tbl_state WHERE StateName = 'Maharashtra';
    SELECT @KA = StateId FROM tbl_state WHERE StateName = 'Karnataka';
    SELECT @AP = StateId FROM tbl_state WHERE StateName = 'Andhra Pradesh';
    SELECT @TG = StateId FROM tbl_state WHERE StateName = 'Telangana';
    SELECT @DL = StateId FROM tbl_state WHERE StateName = 'Delhi';
    SELECT @WB = StateId FROM tbl_state WHERE StateName = 'West Bengal';
    SELECT @GJ = StateId FROM tbl_state WHERE StateName = 'Gujarat';
    SELECT @UP = StateId FROM tbl_state WHERE StateName = 'Uttar Pradesh';
    SELECT @RJ = StateId FROM tbl_state WHERE StateName = 'Rajasthan';
    SELECT @KL = StateId FROM tbl_state WHERE StateName = 'Kerala';
    SELECT @MP = StateId FROM tbl_state WHERE StateName = 'Madhya Pradesh';
    SELECT @PB = StateId FROM tbl_state WHERE StateName = 'Punjab';
    SELECT @HR = StateId FROM tbl_state WHERE StateName = 'Haryana';
    SELECT @OD = StateId FROM tbl_state WHERE StateName = 'Odisha';

    -- Tamil Nadu
    IF @TN IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Chennai', @TN), ('Coimbatore', @TN), ('Madurai', @TN),
        ('Tiruchirappalli', @TN), ('Salem', @TN), ('Tirunelveli', @TN),
        ('Erode', @TN), ('Vellore', @TN), ('Tiruppur', @TN), ('Thoothukudi', @TN);

    -- Maharashtra
    IF @MH IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Mumbai City', @MH), ('Mumbai Suburban', @MH), ('Pune', @MH),
        ('Nagpur', @MH), ('Thane', @MH), ('Nashik', @MH),
        ('Aurangabad', @MH), ('Solapur', @MH);

    -- Karnataka
    IF @KA IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Bengaluru Urban', @KA), ('Mysuru', @KA), ('Hubballi-Dharwad', @KA),
        ('Mangaluru', @KA), ('Belagavi', @KA), ('Kalaburagi', @KA);

    -- Andhra Pradesh
    IF @AP IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Visakhapatnam', @AP), ('Vijayawada', @AP), ('Guntur', @AP),
        ('Tirupati', @AP), ('Kakinada', @AP), ('Nellore', @AP);

    -- Telangana
    IF @TG IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Hyderabad', @TG), ('Rangareddy', @TG), ('Medchal-Malkajgiri', @TG),
        ('Warangal', @TG), ('Karimnagar', @TG);

    -- Delhi
    IF @DL IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Central Delhi', @DL), ('North Delhi', @DL), ('South Delhi', @DL),
        ('East Delhi', @DL), ('West Delhi', @DL), ('North East Delhi', @DL),
        ('North West Delhi', @DL), ('South East Delhi', @DL), ('South West Delhi', @DL);

    -- West Bengal
    IF @WB IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Kolkata', @WB), ('Howrah', @WB), ('North 24 Parganas', @WB),
        ('South 24 Parganas', @WB), ('Asansol-Durgapur', @WB);

    -- Gujarat
    IF @GJ IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Ahmedabad', @GJ), ('Surat', @GJ), ('Vadodara', @GJ),
        ('Rajkot', @GJ), ('Gandhinagar', @GJ), ('Bhavnagar', @GJ);

    -- Uttar Pradesh
    IF @UP IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Lucknow', @UP), ('Kanpur Nagar', @UP), ('Agra', @UP),
        ('Varanasi', @UP), ('Prayagraj', @UP), ('Meerut', @UP), ('Ghaziabad', @UP);

    -- Rajasthan
    IF @RJ IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Jaipur', @RJ), ('Jodhpur', @RJ), ('Kota', @RJ),
        ('Ajmer', @RJ), ('Bikaner', @RJ), ('Udaipur', @RJ);

    -- Kerala
    IF @KL IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Thiruvananthapuram', @KL), ('Kochi (Ernakulam)', @KL), ('Kozhikode', @KL),
        ('Thrissur', @KL), ('Kollam', @KL), ('Kannur', @KL);

    -- Madhya Pradesh
    IF @MP IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Bhopal', @MP), ('Indore', @MP), ('Jabalpur', @MP),
        ('Gwalior', @MP), ('Ujjain', @MP);

    -- Punjab
    IF @PB IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Ludhiana', @PB), ('Amritsar', @PB), ('Jalandhar', @PB),
        ('Patiala', @PB), ('Bathinda', @PB);

    -- Haryana
    IF @HR IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Faridabad', @HR), ('Gurugram', @HR), ('Panipat', @HR),
        ('Ambala', @HR), ('Rohtak', @HR);

    -- Odisha
    IF @OD IS NOT NULL INSERT INTO tbl_district (DistrictName, StateId) VALUES
        ('Bhubaneswar (Khurda)', @OD), ('Cuttack', @OD), ('Rourkela (Sundargarh)', @OD),
        ('Brahmapur (Ganjam)', @OD), ('Sambalpur', @OD);
END
GO

-- Move the legacy district rows into the shared district master and rewire
-- municipal-corporation IDs before removing the staging table.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @SQL nvarchar(max);

    IF OBJECT_ID('dbo.tbl_DistrictMaster', 'U') IS NULL
       OR COL_LENGTH('dbo.tbl_DistrictMaster', 'StateId') IS NULL
        THROW 50001, 'Run 05_DistrictMaster.sql before migrating municipal districts.', 1;

    IF OBJECT_ID('dbo.tbl_district', 'U') IS NOT NULL
    BEGIN
        SELECT l.DistrictId,
               l.StateId,
               LTRIM(RTRIM(l.DistrictName)) AS DistrictName,
               CASE
                   WHEN LOWER(LTRIM(RTRIM(l.DistrictName))) IN (N'kanchipuram', N'kancheepuram')
                       THEN N'kancheepuram'
                   ELSE LOWER(LTRIM(RTRIM(l.DistrictName)))
               END AS MatchName
        INTO #LegacyDistricts
        FROM dbo.tbl_district l;

        IF EXISTS (
            SELECT 1
            FROM #LegacyDistricts l
            LEFT JOIN dbo.tbl_state s ON s.StateId = l.StateId
            WHERE s.StateId IS NULL OR l.DistrictName = N''
        )
            THROW 50002, 'Legacy districts contain an invalid state or blank name.', 1;

        DECLARE @UnassignedMatches TABLE
        (
            DistrictMasterId int NOT NULL PRIMARY KEY,
            StateId int NOT NULL,
            StateCount int NOT NULL
        );

        INSERT INTO @UnassignedMatches (DistrictMasterId, StateId, StateCount)
        SELECT m.Id, MIN(l.StateId), COUNT(DISTINCT l.StateId)
        FROM dbo.tbl_DistrictMaster m
        JOIN #LegacyDistricts l
          ON CASE
                 WHEN LOWER(LTRIM(RTRIM(m.District))) IN (N'kanchipuram', N'kancheepuram')
                     THEN N'kancheepuram'
                 ELSE LOWER(LTRIM(RTRIM(m.District)))
             END = l.MatchName
        WHERE m.StateId IS NULL
        GROUP BY m.Id;

        IF EXISTS (SELECT 1 FROM @UnassignedMatches WHERE StateCount > 1)
            THROW 50003, 'A district name matches multiple legacy states; resolve the ambiguity before migration.', 1;

        UPDATE m
        SET StateId = u.StateId
        FROM dbo.tbl_DistrictMaster m
        JOIN @UnassignedMatches u ON u.DistrictMasterId = m.Id;

        DECLARE @NextDistrictCode int;
        SELECT @NextDistrictCode = ISNULL(MAX(Code), 0)
        FROM dbo.tbl_DistrictMaster WITH (UPDLOCK, HOLDLOCK);

        ;WITH MissingDistricts AS
        (
            SELECT DISTINCT l.StateId, l.DistrictName, l.MatchName
            FROM #LegacyDistricts l
            WHERE NOT EXISTS (
                SELECT 1
                FROM dbo.tbl_DistrictMaster m
                WHERE m.StateId = l.StateId
                  AND CASE
                          WHEN LOWER(LTRIM(RTRIM(m.District))) IN (N'kanchipuram', N'kancheepuram')
                              THEN N'kancheepuram'
                          ELSE LOWER(LTRIM(RTRIM(m.District)))
                      END = l.MatchName
            )
        ),
        NumberedDistricts AS
        (
            SELECT StateId,
                   DistrictName,
                   ROW_NUMBER() OVER (ORDER BY StateId, DistrictName) AS RowNumber
            FROM MissingDistricts
        )
        INSERT INTO dbo.tbl_DistrictMaster (Code, District, StateId)
        SELECT @NextDistrictCode + CONVERT(int, RowNumber), DistrictName, StateId
        FROM NumberedDistricts;

        IF EXISTS (
            SELECT 1
            FROM dbo.tbl_DistrictMaster
            WHERE StateId IS NULL
        )
            THROW 50004, 'Every district must have a StateId before migration can finish.', 1;

        IF COL_LENGTH('dbo.tbl_DistrictMaster', 'StateId') IS NOT NULL
           AND EXISTS (
               SELECT 1
               FROM sys.columns
               WHERE object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
                 AND name = 'StateId'
                 AND is_nullable = 1
           )
        BEGIN
            DECLARE @DistrictStateUniqueConstraint sysname;
            SELECT @DistrictStateUniqueConstraint = name
            FROM sys.key_constraints
            WHERE parent_object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
              AND name = 'UQ_tbl_DistrictMaster_State_District';

            IF @DistrictStateUniqueConstraint IS NOT NULL
            BEGIN
                SET @SQL = N'ALTER TABLE dbo.tbl_DistrictMaster DROP CONSTRAINT '
                         + QUOTENAME(@DistrictStateUniqueConstraint) + N';';
                EXEC sys.sp_executesql @SQL;
            END;

            DECLARE @DistrictStateForeignKey sysname;
            SELECT @DistrictStateForeignKey = name
            FROM sys.foreign_keys
            WHERE parent_object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
              AND name = 'FK_tbl_DistrictMaster_State';

            IF @DistrictStateForeignKey IS NOT NULL
            BEGIN
                SET @SQL = N'ALTER TABLE dbo.tbl_DistrictMaster DROP CONSTRAINT '
                         + QUOTENAME(@DistrictStateForeignKey) + N';';
                EXEC sys.sp_executesql @SQL;
            END;

            ALTER TABLE dbo.tbl_DistrictMaster ALTER COLUMN StateId int NOT NULL;

            IF @DistrictStateUniqueConstraint IS NOT NULL
            BEGIN
                SET @SQL = N'ALTER TABLE dbo.tbl_DistrictMaster ADD CONSTRAINT '
                         + QUOTENAME(@DistrictStateUniqueConstraint)
                         + N' UNIQUE (StateId, District);';
                EXEC sys.sp_executesql @SQL;
            END;

            IF @DistrictStateForeignKey IS NOT NULL
            BEGIN
                SET @SQL = N'ALTER TABLE dbo.tbl_DistrictMaster WITH CHECK ADD CONSTRAINT '
                         + QUOTENAME(@DistrictStateForeignKey)
                         + N' FOREIGN KEY (StateId) REFERENCES dbo.tbl_state(StateId);';
                EXEC sys.sp_executesql @SQL;
            END;
        END;

        CREATE TABLE #DistrictIdMap
        (
            LegacyDistrictId int NOT NULL PRIMARY KEY,
            DistrictMasterId int NOT NULL
        );

        INSERT INTO #DistrictIdMap (LegacyDistrictId, DistrictMasterId)
        SELECT l.DistrictId, m.Id
        FROM #LegacyDistricts l
        JOIN dbo.tbl_DistrictMaster m
          ON m.StateId = l.StateId
         AND CASE
                 WHEN LOWER(LTRIM(RTRIM(m.District))) IN (N'kanchipuram', N'kancheepuram')
                     THEN N'kancheepuram'
                 ELSE LOWER(LTRIM(RTRIM(m.District)))
             END = l.MatchName;

        IF (SELECT COUNT(*) FROM #DistrictIdMap) <> (SELECT COUNT(*) FROM #LegacyDistricts)
            THROW 50005, 'Not every legacy district mapped to the district master.', 1;

        DECLARE @LegacyDistrictForeignKey sysname;
        SELECT TOP (1) @LegacyDistrictForeignKey = fk.name
        FROM sys.foreign_keys fk
        WHERE fk.parent_object_id = OBJECT_ID('dbo.tbl_municipal_corporation')
          AND fk.referenced_object_id = OBJECT_ID('dbo.tbl_district');

        IF @LegacyDistrictForeignKey IS NOT NULL
        BEGIN
            SET @SQL = N'ALTER TABLE dbo.tbl_municipal_corporation DROP CONSTRAINT '
                     + QUOTENAME(@LegacyDistrictForeignKey) + N';';
            EXEC sys.sp_executesql @SQL;

            UPDATE mc
            SET DistrictId = map.DistrictMasterId
            FROM dbo.tbl_municipal_corporation mc
            JOIN #DistrictIdMap map ON map.LegacyDistrictId = mc.DistrictId;
        END;

        IF EXISTS (
            SELECT 1
            FROM sys.foreign_keys
            WHERE referenced_object_id = OBJECT_ID('dbo.tbl_district')
        )
            THROW 50006, 'Other foreign keys still reference dbo.tbl_district.', 1;

        IF NOT EXISTS (
            SELECT 1
            FROM sys.foreign_keys
            WHERE parent_object_id = OBJECT_ID('dbo.tbl_municipal_corporation')
              AND referenced_object_id = OBJECT_ID('dbo.tbl_DistrictMaster')
        )
            ALTER TABLE dbo.tbl_municipal_corporation WITH CHECK
                ADD CONSTRAINT FK_corp_DistrictMaster
                FOREIGN KEY (DistrictId) REFERENCES dbo.tbl_DistrictMaster(Id);

        DROP TABLE dbo.tbl_district;
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- ============================================================
-- Seed Municipal Corporations
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM tbl_municipal_corporation)
BEGIN
    DECLARE @CID INT;
    SELECT @CID = CountryId FROM tbl_country WHERE CountryName = 'India';

    -- Helper: insert corps by looking up district name + state name
    -- Tamil Nadu
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Greater Chennai Corporation', 'GCC',
        d.Id, d.StateId, @CID,
        'Ripon Building, EVR Salai, Chennai - 600003',
        '044-25384500', 'commissioner@chennaicorporation.gov.in', 'www.chennaicorporation.gov.in',
        1688, 200, 'R. Priya', '7.1 Million', '426 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Chennai' AND s.StateName = 'Tamil Nadu';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Coimbatore City Municipal Corporation', 'CCMC',
        d.Id, d.StateId, @CID,
        'Coimbatore Municipal Corporation, Coimbatore - 641001',
        '0422-2391676', 'commissioner@ccmc.gov.in', 'www.ccmc.gov.in',
        1866, 100, 'Kalpana Anand', '1.1 Million', '257 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Coimbatore' AND s.StateName = 'Tamil Nadu';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Madurai City Municipal Corporation', 'MCMC',
        d.Id, d.StateId, @CID,
        '1, Arulanandam Mudali Street, Madurai - 625001',
        '0452-2531500', 'commissioner@maduraicorporation.gov.in', 'www.maduraicorporation.gov.in',
        1866, 100, 'Indirani Pon', '1.5 Million', '148 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Madurai' AND s.StateName = 'Tamil Nadu';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Tiruchirappalli City Municipal Corporation', 'TCMC',
        d.Id, d.StateId, @CID,
        'Municipal Office Road, Tiruchirappalli - 620001',
        '0431-2700370', 'commissioner@trichy.gov.in', 'www.trichy.nic.in',
        1994, 65, 'Mu. Anbalagan', '0.9 Million', '167 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Tiruchirappalli' AND s.StateName = 'Tamil Nadu';

    -- Maharashtra
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Municipal Corporation of Greater Mumbai', 'MCGM',
        d.Id, d.StateId, @CID,
        'Municipal Head Office, Mahapalika Marg, Fort, Mumbai - 400001',
        '022-22621001', 'mcgm@mcgm.gov.in', 'www.mcgm.gov.in',
        1888, 227, 'Kishori Pednekar', '12.4 Million', '438 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Mumbai City' AND s.StateName = 'Maharashtra';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Pune Municipal Corporation', 'PMC',
        d.Id, d.StateId, @CID,
        'Shivajinagar, Pune - 411005',
        '020-25501000', 'commissioner@punecorporation.org', 'www.punecorporation.org',
        1950, 162, 'Murlidhar Mohol', '3.1 Million', '331 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Pune' AND s.StateName = 'Maharashtra';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Nagpur Municipal Corporation', 'NMC',
        d.Id, d.StateId, @CID,
        'Mahanagar Palika Square, Nagpur - 440018',
        '0712-2567021', 'info@nagpurcorporation.gov.in', 'www.nagpurcorporation.gov.in',
        1864, 151, 'Dayashankar Tiwari', '2.4 Million', '218 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Nagpur' AND s.StateName = 'Maharashtra';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Thane Municipal Corporation', 'TMC',
        d.Id, d.StateId, @CID,
        'Panchpakhadi, Thane West - 400602',
        '022-25368111', 'commissioner@thanecorporation.gov.in', 'www.thanecorporation.gov.in',
        1982, 131, 'Naresh Mhaske', '1.8 Million', '147 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Thane' AND s.StateName = 'Maharashtra';

    -- Karnataka
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Bruhat Bengaluru Mahanagara Palike', 'BBMP',
        d.Id, d.StateId, @CID,
        'N.R. Square, Hudson Circle, Bengaluru - 560002',
        '080-22660000', 'commissioner@bbmp.gov.in', 'www.bbmp.gov.in',
        2007, 243, 'G. Padmavathi', '11.5 Million', '741 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Bengaluru Urban' AND s.StateName = 'Karnataka';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Mysuru City Corporation', 'MCC',
        d.Id, d.StateId, @CID,
        'MCC Building, Sayyaji Rao Road, Mysuru - 570001',
        '0821-2423400', 'commissioner@mysurucci.gov.in', 'www.mysurucci.gov.in',
        1888, 65, 'Shivakumar R.', '0.92 Million', '128 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Mysuru' AND s.StateName = 'Karnataka';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Hubballi-Dharwad Municipal Corporation', 'HDMC',
        d.Id, d.StateId, @CID,
        'Town Hall, Hubballi - 580020',
        '0836-2361000', 'commissioner@hubballidharwad.gov.in', 'www.hubballidharwad.gov.in',
        1962, 67, 'Iresh B. Ancheri', '0.9 Million', '202 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Hubballi-Dharwad' AND s.StateName = 'Karnataka';

    -- Andhra Pradesh
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Greater Visakhapatnam Municipal Corporation', 'GVMC',
        d.Id, d.StateId, @CID,
        'Near RTC Complex, Jagadamba, Visakhapatnam - 530002',
        '0891-2564411', 'commissioner@gvmc.gov.in', 'www.gvmc.gov.in',
        2005, 98, 'Golagani Hari Venkata Kumari', '2.0 Million', '681 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Visakhapatnam' AND s.StateName = 'Andhra Pradesh';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Vijayawada Municipal Corporation', 'VMC',
        d.Id, d.StateId, @CID,
        'Bandar Road, Vijayawada - 520002',
        '0866-2576665', 'commissioner@vmc.gov.in', 'www.vmc.gov.in',
        1888, 61, 'Rayana Bhagya Lakshmi', '1.4 Million', '61 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Vijayawada' AND s.StateName = 'Andhra Pradesh';

    -- Telangana
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Greater Hyderabad Municipal Corporation', 'GHMC',
        d.Id, d.StateId, @CID,
        'GHMC Head Office, Tank Bund Road, Hyderabad - 500080',
        '040-23263800', 'commissioner@ghmc.gov.in', 'www.ghmc.gov.in',
        2007, 150, 'Gadwal Vijayalakshmi', '9.7 Million', '650 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Hyderabad' AND s.StateName = 'Telangana';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Warangal Municipal Corporation', 'WMC',
        d.Id, d.StateId, @CID,
        'Ground Floor, Municipal Bhavan, Warangal - 506002',
        '0870-2433430', 'commissioner@wmc.gov.in', 'www.wmc.gov.in',
        1915, 67, 'Kundeti Mala', '0.81 Million', '406 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Warangal' AND s.StateName = 'Telangana';

    -- Delhi
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'North Delhi Municipal Corporation', 'NDMC',
        d.Id, d.StateId, @CID,
        'Dr. SP Mukherjee Civic Centre, JLN Marg, Delhi - 110002',
        '011-23228000', 'info@ndmc.gov.in', 'www.ndmc.gov.in',
        2012, 104, 'Jayaprakash', '4.0 Million', '443 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'North Delhi' AND s.StateName = 'Delhi';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'South Delhi Municipal Corporation', 'SDMC',
        d.Id, d.StateId, @CID,
        'Civic Centre, Minto Road, New Delhi - 110002',
        '011-23228000', 'info@sdmc.gov.in', 'www.sdmc.gov.in',
        2012, 104, 'Mukesh Suryan', '2.8 Million', '250 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'South Delhi' AND s.StateName = 'Delhi';

    -- West Bengal
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Kolkata Municipal Corporation', 'KMC',
        d.Id, d.StateId, @CID,
        '5, SN Banerjee Road, Kolkata - 700013',
        '033-22861000', 'mayor@kmcgov.in', 'www.kmcgov.in',
        1876, 144, 'Firhad Hakim', '4.5 Million', '205 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Kolkata' AND s.StateName = 'West Bengal';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Howrah Municipal Corporation', 'HMC',
        d.Id, d.StateId, @CID,
        'Howrah Mahanagari Bhavan, Howrah - 711101',
        '033-26389100', 'commissioner@howrahmc.gov.in', 'www.howrahmc.gov.in',
        1862, 50, 'Md. Firoz Gazi', '1.1 Million', '52 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Howrah' AND s.StateName = 'West Bengal';

    -- Gujarat
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Ahmedabad Municipal Corporation', 'AMC',
        d.Id, d.StateId, @CID,
        'Sardar Patel Bhavan, Danapith, Ahmedabad - 380001',
        '079-25391811', 'commissioner@ahmedabadcity.gov.in', 'www.ahmedabadcity.gov.in',
        1950, 48, 'Kishorbhai Patel', '5.5 Million', '464 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Ahmedabad' AND s.StateName = 'Gujarat';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Surat Municipal Corporation', 'SMC',
        d.Id, d.StateId, @CID,
        'Muglisara, Surat - 395003',
        '0261-2467666', 'commissioner@suratmunicipal.gov.in', 'www.suratmunicipal.gov.in',
        1852, 30, 'Dakshaben Dhakkar', '4.5 Million', '326 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Surat' AND s.StateName = 'Gujarat';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Vadodara Mahanagar Seva Sadan', 'VMSS',
        d.Id, d.StateId, @CID,
        'Khanderao Market, Vadodara - 390001',
        '0265-2415151', 'commissioner@vmc.gov.in', 'www.vmc.gov.in',
        1950, 76, 'Bhavna Bedi', '1.8 Million', '148 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Vadodara' AND s.StateName = 'Gujarat';

    -- Uttar Pradesh
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Lucknow Municipal Corporation', 'LMC',
        d.Id, d.StateId, @CID,
        'Lalbagh, Lucknow - 226001',
        '0522-2620000', 'commissioner@lmc.gov.in', 'www.lmc.gov.in',
        1958, 110, 'Sushma Kharakwal', '2.8 Million', '631 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Lucknow' AND s.StateName = 'Uttar Pradesh';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Kanpur Municipal Corporation', 'KMC',
        d.Id, d.StateId, @CID,
        'Town Hall, Kanpur - 208001',
        '0512-2312222', 'commissioner@kmc.gov.in', 'www.kmc.gov.in',
        1959, 110, 'Pramila Pandey', '3.0 Million', '260 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Kanpur Nagar' AND s.StateName = 'Uttar Pradesh';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Agra Municipal Corporation', 'AMC',
        d.Id, d.StateId, @CID,
        'Subhash Bazaar, Agra - 282003',
        '0562-2260023', 'commissioner@agranagar.gov.in', 'www.agranagar.gov.in',
        1959, 100, 'Manisha Yadav', '1.7 Million', '145 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Agra' AND s.StateName = 'Uttar Pradesh';

    -- Rajasthan
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Jaipur Municipal Corporation Greater', 'JMCG',
        d.Id, d.StateId, @CID,
        'Lal Kothi, Tonk Road, Jaipur - 302015',
        '0141-2741414', 'commissioner@jmcgreater.in', 'www.jmcgreater.in',
        2014, 150, 'Soumya Gurjar', '3.0 Million', '467 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Jaipur' AND s.StateName = 'Rajasthan';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Jodhpur Municipal Corporation', 'JMC',
        d.Id, d.StateId, @CID,
        'Sojati Gate, Jodhpur - 342001',
        '0291-2651214', 'commissioner@jodhpurcorporation.gov.in', 'www.jodhpurcorporation.gov.in',
        2019, 85, 'Kunti Dewariya', '1.1 Million', '259 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Jodhpur' AND s.StateName = 'Rajasthan';

    -- Kerala
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Thiruvananthapuram Municipal Corporation', 'TMC',
        d.Id, d.StateId, @CID,
        'Corporation Building, Thiruvananthapuram - 695001',
        '0471-2461300', 'commissioner@tmc.kerala.gov.in', 'www.tmc.kerala.gov.in',
        1940, 100, 'Arya Rajendran', '0.9 Million', '214 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Thiruvananthapuram' AND s.StateName = 'Kerala';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Kochi Municipal Corporation', 'KMC',
        d.Id, d.StateId, @CID,
        'Mattancherry, Kochi - 682009',
        '0484-2370238', 'commissioner@cochincorporation.gov.in', 'www.cochincorporation.gov.in',
        1967, 74, 'M. Anilkumar', '0.6 Million', '94 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Kochi (Ernakulam)' AND s.StateName = 'Kerala';

    -- Madhya Pradesh
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Bhopal Municipal Corporation', 'BMC',
        d.Id, d.StateId, @CID,
        'Bhopal Municipal Corporation, Bhopal - 462001',
        '0755-2770200', 'commissioner@bhopalcorporation.gov.in', 'www.bhopalcorporation.gov.in',
        1907, 85, 'Malti Rai', '1.8 Million', '463 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Bhopal' AND s.StateName = 'Madhya Pradesh';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Indore Municipal Corporation', 'IMC',
        d.Id, d.StateId, @CID,
        'Main Road, Indore - 452001',
        '0731-2431100', 'commissioner@indorenagarpalika.org', 'www.indorenagarpalika.org',
        1956, 85, 'Pushyamitra Bhargav', '2.2 Million', '261 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Indore' AND s.StateName = 'Madhya Pradesh';

    -- Punjab
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Ludhiana Municipal Corporation', 'LMC',
        d.Id, d.StateId, @CID,
        'Town Hall, Ludhiana - 141001',
        '0161-2741400', 'commissioner@mcludhiana.gov.in', 'www.mcludhiana.gov.in',
        1977, 95, 'Balkar Singh Sandhu', '1.6 Million', '160 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Ludhiana' AND s.StateName = 'Punjab';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Amritsar Municipal Corporation', 'AMC',
        d.Id, d.StateId, @CID,
        'Town Hall, Amritsar - 143001',
        '0183-2221700', 'commissioner@amritsarmc.gov.in', 'www.amritsarmc.gov.in',
        1867, 85, 'Karamjit Singh Rintu', '1.1 Million', '130 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Amritsar' AND s.StateName = 'Punjab';

    -- Odisha
    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Bhubaneswar Municipal Corporation', 'BMC',
        d.Id, d.StateId, @CID,
        'Bhubaneswar Municipal Corporation, Bhubaneswar - 751001',
        '0674-2530011', 'commissioner@bmc.orissa.gov.in', 'www.bmc.orissa.gov.in',
        1979, 67, 'Sulochana Das', '0.84 Million', '135 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Bhubaneswar (Khurda)' AND s.StateName = 'Odisha';

    INSERT INTO tbl_municipal_corporation
        (CorpName, CorpCode, DistrictId, StateId, CountryId, Address, ContactNumber, Email, Website, EstablishedYear, WardCount, MayorName, Population, Area)
    SELECT 'Cuttack Municipal Corporation', 'CMC',
        d.Id, d.StateId, @CID,
        'Akhanda Sahid Marg, Cuttack - 753001',
        '0671-2614700', 'commissioner@cuttackcorp.gov.in', 'www.cuttackcorp.gov.in',
        1876, 59, 'Subhas Singh', '0.57 Million', '76 sq km'
    FROM dbo.tbl_DistrictMaster d JOIN dbo.tbl_state s ON d.StateId = s.StateId
    WHERE d.District = 'Cuttack' AND s.StateName = 'Odisha';
END
GO

-- ============================================================
-- Stored Procedures
-- ============================================================

-- sp_GetDistricts
IF OBJECT_ID('sp_GetDistricts', 'P') IS NOT NULL DROP PROCEDURE sp_GetDistricts;
GO
CREATE PROCEDURE sp_GetDistricts
    @StateId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT Id AS DistrictId, District AS DistrictName, StateId
    FROM dbo.tbl_DistrictMaster
    WHERE StateId = @StateId
    ORDER BY District;
END
GO

-- sp_GetMunicipalCorps
IF OBJECT_ID('sp_GetMunicipalCorps', 'P') IS NOT NULL DROP PROCEDURE sp_GetMunicipalCorps;
GO
CREATE PROCEDURE sp_GetMunicipalCorps
    @DistrictId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT mc.CorpId, mc.CorpName, mc.CorpCode,
           mc.DistrictId, d.District AS DistrictName,
           mc.StateId, s.StateName,
           mc.CountryId, c.CountryName,
           mc.Address, mc.ContactNumber, mc.Email, mc.Website,
           mc.EstablishedYear, mc.WardCount, mc.MayorName,
           mc.Population, mc.Area, mc.IsActive
    FROM tbl_municipal_corporation mc
    JOIN dbo.tbl_DistrictMaster d ON mc.DistrictId = d.Id
    JOIN tbl_state    s ON mc.StateId    = s.StateId
    JOIN tbl_country  c ON mc.CountryId  = c.CountryId
    WHERE mc.DistrictId = @DistrictId AND mc.IsActive = 1
    ORDER BY mc.CorpName;
END
GO

-- sp_GetMunicipalCorpById
IF OBJECT_ID('sp_GetMunicipalCorpById', 'P') IS NOT NULL DROP PROCEDURE sp_GetMunicipalCorpById;
GO
CREATE PROCEDURE sp_GetMunicipalCorpById
    @CorpId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT mc.CorpId, mc.CorpName, mc.CorpCode,
           mc.DistrictId, d.District AS DistrictName,
           mc.StateId, s.StateName,
           mc.CountryId, c.CountryName,
           mc.Address, mc.ContactNumber, mc.Email, mc.Website,
           mc.EstablishedYear, mc.WardCount, mc.MayorName,
           mc.Population, mc.Area, mc.IsActive
    FROM tbl_municipal_corporation mc
    JOIN dbo.tbl_DistrictMaster d ON mc.DistrictId = d.Id
    JOIN tbl_state    s ON mc.StateId    = s.StateId
    JOIN tbl_country  c ON mc.CountryId  = c.CountryId
    WHERE mc.CorpId = @CorpId;
END
GO

-- sp_GetMunicipalCorpsByState (for direct state-level listing)
IF OBJECT_ID('sp_GetMunicipalCorpsByState', 'P') IS NOT NULL DROP PROCEDURE sp_GetMunicipalCorpsByState;
GO
CREATE PROCEDURE sp_GetMunicipalCorpsByState
    @StateId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT mc.CorpId, mc.CorpName, mc.CorpCode,
           mc.DistrictId, d.District AS DistrictName,
           mc.StateId, s.StateName,
           mc.CountryId, c.CountryName,
           mc.Address, mc.ContactNumber, mc.Email, mc.Website,
           mc.EstablishedYear, mc.WardCount, mc.MayorName,
           mc.Population, mc.Area, mc.IsActive
    FROM tbl_municipal_corporation mc
    JOIN dbo.tbl_DistrictMaster d ON mc.DistrictId = d.Id
    JOIN tbl_state    s ON mc.StateId    = s.StateId
    JOIN tbl_country  c ON mc.CountryId  = c.CountryId
    WHERE mc.StateId = @StateId AND mc.IsActive = 1
    ORDER BY d.District, mc.CorpName;
END
GO
