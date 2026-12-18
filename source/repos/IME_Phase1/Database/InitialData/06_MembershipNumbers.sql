-- Extend existing membership, registration, and verified payment records in place.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @DistrictCodes TABLE (Code int PRIMARY KEY, District nvarchar(100) UNIQUE, LgdCode int);
    INSERT INTO @DistrictCodes VALUES
        (1,N'Chennai',568),(2,N'Coimbatore',569),(3,N'Cuddalore',570),(4,N'Dharmapuri',571),
        (5,N'Dindigul',572),(6,N'Erode',573),(7,N'Kancheepuram',574),(8,N'Kanniyakumari',575),
        (9,N'Karur',576),(10,N'Madurai',578),(11,N'Nagapattinam',579),(12,N'Namakkal',580),
        (13,N'The Nilgiris',587),(14,N'Perambalur',581),(15,N'Pudukkottai',582),(16,N'Ramanathapuram',583),
        (17,N'Salem',584),(18,N'Sivaganga',585),(19,N'Thanjavur',586),(20,N'Theni',588),
        (21,N'Thiruvallur',589),(22,N'Tiruvannamalai',593),(23,N'Thiruvarur',590),(24,N'Thoothukudi',594),
        (25,N'Tiruchirappalli',591),(26,N'Tirunelveli',592),(27,N'Vellore',595),(28,N'Viluppuram',596),
        (29,N'Virudhunagar',597),(30,N'Ariyalur',610),(31,N'Krishnagiri',577),(32,N'Tiruppur',634),
        (33,N'Chengalpattu',730),(34,N'Kallakurichi',729),(35,N'Ranipet',731),(36,N'Tenkasi',733),
        (37,N'Tirupathur',732),(38,N'Mayiladuthurai',735);

    DECLARE @TamilNaduStateId int;
    SELECT @TamilNaduStateId = StateId
    FROM dbo.tbl_state
    WHERE StateName = N'Tamil Nadu';

    IF @TamilNaduStateId IS NULL
        THROW 50001, 'Tamil Nadu is missing from dbo.tbl_state.', 1;

    IF COL_LENGTH('dbo.tbl_state', 'StateCode') IS NULL
        ALTER TABLE dbo.tbl_state ADD StateCode char(2) NULL;

    DECLARE @IndiaCountryId int;
    SELECT @IndiaCountryId = CountryId
    FROM dbo.tbl_country
    WHERE CountryName = N'India';

    IF @IndiaCountryId IS NULL
        THROW 50009, 'India is missing from dbo.tbl_country.', 1;

    -- Populate two-digit GST state codes; Tamil Nadu uses code 33.
    UPDATE s
    SET StateCode = codes.StateCode
    FROM dbo.tbl_state s
    JOIN (VALUES
        (N'Andhra Pradesh', '37'), (N'Arunachal Pradesh', '12'), (N'Assam', '18'),
        (N'Bihar', '10'), (N'Chhattisgarh', '22'), (N'Goa', '30'), (N'Gujarat', '24'),
        (N'Haryana', '06'), (N'Himachal Pradesh', '02'), (N'Jharkhand', '20'),
        (N'Karnataka', '29'), (N'Kerala', '32'), (N'Madhya Pradesh', '23'),
        (N'Maharashtra', '27'), (N'Manipur', '14'), (N'Meghalaya', '17'),
        (N'Mizoram', '15'), (N'Nagaland', '13'), (N'Odisha', '21'), (N'Punjab', '03'),
        (N'Rajasthan', '08'), (N'Sikkim', '11'), (N'Tamil Nadu', '33'),
        (N'Telangana', '36'), (N'Tripura', '16'), (N'Uttar Pradesh', '09'),
        (N'Uttarakhand', '05'), (N'West Bengal', '19'), (N'Delhi', '07'),
        (N'Jammu and Kashmir', '01'), (N'Ladakh', '38'),
        (N'Andaman and Nicobar Islands', '35'), (N'Chandigarh', '04'),
        (N'Dadra and Nagar Haveli', '26'), (N'Lakshadweep', '31'),
        (N'Puducherry', '34')
    ) AS codes(StateName, StateCode) ON codes.StateName = s.StateName
    WHERE s.CountryId = @IndiaCountryId AND s.StateCode IS NULL;

    IF EXISTS (
        SELECT 1 FROM dbo.tbl_state
        WHERE CountryId = @IndiaCountryId AND StateCode IS NULL
    )
        THROW 50010, 'A StateCode is missing for one or more Indian states.', 1;

    -- Other states' districts may also be present in the shared district master.
    IF EXISTS (
        SELECT 1 FROM @DistrictCodes c WHERE NOT EXISTS (
            SELECT 1 FROM dbo.tbl_DistrictMaster d
            WHERE d.StateId = @TamilNaduStateId
              AND (
                  d.Code = c.LgdCode
                  OR (d.Code = c.Code AND d.District = c.District)
              )
        )
    ) THROW 50001, 'District master differs from the expected Tamil Nadu records.', 1;

    UPDATE d SET d.Code = c.Code, d.District = c.District, d.StateId = @TamilNaduStateId
    FROM dbo.tbl_DistrictMaster d
    JOIN @DistrictCodes c ON d.Code = c.LgdCode
    WHERE d.StateId = @TamilNaduStateId;

    IF EXISTS (
        SELECT 1 FROM (VALUES (2,'North Region'),(6,'South Region'),(7,'East Region'),
            (21,'West Region'),(22,'Central Region')) r(ClubId, ClubName)
        WHERE NOT EXISTS (SELECT 1 FROM dbo.tbl_club c WHERE c.ClubId = r.ClubId
            AND c.ClubName = r.ClubName AND c.IsDeleted = 0)
    ) THROW 50002, 'Club IDs do not match the verified region mapping.', 1;

    IF COL_LENGTH('dbo.tbl_Members','MembershipSerial') IS NULL
        ALTER TABLE dbo.tbl_Members ADD MembershipSerial bigint NULL;
    IF COL_LENGTH('dbo.tbl_Members','MembershipCategoryCode') IS NULL
        ALTER TABLE dbo.tbl_Members ADD MembershipCategoryCode char(1) NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.tbl_Members')
        AND name = 'UX_tbl_Members_MembershipSerial')
        EXEC(N'CREATE UNIQUE INDEX UX_tbl_Members_MembershipSerial
            ON dbo.tbl_Members (MembershipSerial) WHERE MembershipSerial IS NOT NULL');

    IF OBJECT_ID('dbo.fn_MembershipRegionCode','FN') IS NULL
        EXEC(N'CREATE FUNCTION dbo.fn_MembershipRegionCode(@ClubId nvarchar(150))
        RETURNS char(2) WITH SCHEMABINDING AS
        BEGIN
            RETURN CASE TRY_CONVERT(int, @ClubId)
                WHEN 2 THEN ''01'' WHEN 6 THEN ''02'' WHEN 7 THEN ''03''
                WHEN 21 THEN ''04'' WHEN 22 THEN ''05'' END;
        END');

    EXEC(N'CREATE OR ALTER FUNCTION dbo.fn_MembershipNumber(
        @DistrictCode int, @ClubId nvarchar(150), @Category char(1), @Serial bigint)
        RETURNS varchar(35) WITH SCHEMABINDING AS
        BEGIN
            DECLARE @CountryCode char(2) = ''91'';
            DECLARE @StateCode char(2);
            SELECT @StateCode = s.StateCode
            FROM dbo.tbl_DistrictMaster d
            JOIN dbo.tbl_state s ON s.StateId = d.StateId
            WHERE d.Code = @DistrictCode;
            DECLARE @Region char(2) = dbo.fn_MembershipRegionCode(@ClubId);
            IF @DistrictCode IS NULL OR @StateCode IS NULL OR @Region IS NULL
                OR @Category IS NULL OR @Serial IS NULL
                RETURN NULL;
            DECLARE @SerialText varchar(20) = CONVERT(varchar(20), @Serial);
            RETURN CONCAT(@CountryCode, ''-'', @StateCode, ''-'',
                RIGHT(''0'' + CONVERT(varchar(2), @DistrictCode), 2),
                ''-'', @Region, ''-'', @Category, ''/'',
                CASE WHEN LEN(@SerialText) < 4 THEN RIGHT(''000'' + @SerialText, 4)
                    ELSE @SerialText END);
        END');

    DECLARE @NL nchar(1) = NCHAR(10);
    DECLARE @Registration nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_CreateUser')), NCHAR(13), N'');
    DECLARE @Payment nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_CompleteRazorpayPayment')), NCHAR(13), N'');
    DECLARE @Profile nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_GetMemberProfile')), NCHAR(13), N'');
    DECLARE @UpdateProfile nvarchar(max) = REPLACE(OBJECT_DEFINITION(OBJECT_ID('dbo.sp_UpdateMemberProfile')), NCHAR(13), N'');

    IF @Registration IS NULL OR @Payment IS NULL OR @Profile IS NULL OR @UpdateProfile IS NULL
        THROW 50003, 'The existing registration, payment and profile procedures are required.', 1;

    IF CHARINDEX(N'MembershipCategoryCode', @Registration) = 0
    BEGIN
        DECLARE @RegistrationColumn nvarchar(150) = N'            DistrictId' + @NL + N'        )';
        DECLARE @RegistrationValue nvarchar(150) = N'            @DistrictId' + @NL + N'        );';
        IF CHARINDEX(@RegistrationColumn,@Registration) = 0 OR CHARINDEX(@RegistrationValue,@Registration) = 0
            THROW 50004, 'Registration procedure differs from the expected district implementation.', 1;

        SET @Registration = REPLACE(@Registration, @RegistrationColumn,
            N'            DistrictId, MembershipCategoryCode' + @NL + N'        )');
        SET @Registration = REPLACE(@Registration, @RegistrationValue,
            N'            @DistrictId, CASE @RoleId WHEN 2 THEN ''M'' WHEN 6 THEN ''S'' WHEN 5 THEN ''O'' WHEN 7 THEN ''P'' END'
            + @NL + N'        );');
        SET @Registration = REPLACE(@Registration, N'CREATE PROCEDURE', N'ALTER PROCEDURE');
        EXEC sys.sp_executesql @Registration;
    END;

    IF CHARINDEX(N'@MembershipNumber', @Payment) = 0
    BEGIN
        DECLARE @PaymentCommit nvarchar(100) = N'        COMMIT TRANSACTION;';
        DECLARE @RoleCheck nvarchar(100) = N'AND u.RoleId IN (2, 5, 6)';
        IF CHARINDEX(@PaymentCommit,@Payment) = 0 OR CHARINDEX(@RoleCheck,@Payment) = 0
            OR CHARINDEX(N'@AlreadyProcessed AS AlreadyProcessed;',@Payment) = 0
            OR CHARINDEX(N'CAST(0 AS BIT) AS AlreadyProcessed;',@Payment) = 0
            THROW 50005, 'Payment completion differs from the verified procedure.', 1;

        SET @Payment = REPLACE(@Payment, @RoleCheck, N'AND u.RoleId IN (2, 5, 6, 7)');
        SET @Payment = REPLACE(@Payment, @PaymentCommit, N'
        -- The existing member update lock is held through commit.
        -- Run only after successful payment verification and activation.
        IF EXISTS (
            SELECT 1 FROM dbo.tbl_Members m
            JOIN dbo.tbl_DistrictMaster d ON d.Id = m.DistrictId
            WHERE m.MemberId = @MemberId AND m.MembershipStatus = ''Active''
              AND m.MembershipSerial IS NULL AND dbo.fn_MembershipRegionCode(m.ClubId) IS NOT NULL
        )
        BEGIN
            DECLARE @SerialLockResult int;
            EXEC @SerialLockResult = sys.sp_getapplock
                @Resource = N''dbo.tbl_Members.MembershipSerial'',
                @LockMode = N''Exclusive'',
                @LockOwner = N''Transaction'';
            IF @SerialLockResult < 0
                THROW 50008, ''Unable to allocate the next membership serial.'', 1;

            DECLARE @Serial bigint;
            SELECT @Serial = COALESCE(MAX(MembershipSerial), 0) + 1
            FROM dbo.tbl_Members WITH (UPDLOCK, HOLDLOCK);

            UPDATE dbo.tbl_Members
            SET MembershipSerial = @Serial,
                MembershipCategoryCode = COALESCE(MembershipCategoryCode,
                    CASE @RoleId WHEN 2 THEN ''M'' WHEN 6 THEN ''S'' WHEN 5 THEN ''O'' WHEN 7 THEN ''P'' END)
            WHERE MemberId = @MemberId AND MembershipSerial IS NULL;
        END;

        DECLARE @MembershipNumber varchar(35);
        SELECT @MembershipNumber = dbo.fn_MembershipNumber(d.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial)
        FROM dbo.tbl_Members m LEFT JOIN dbo.tbl_DistrictMaster d ON d.Id = m.DistrictId
        WHERE m.MemberId = @MemberId;

' + @PaymentCommit);
        SET @Payment = REPLACE(@Payment, N'@AlreadyProcessed AS AlreadyProcessed;',
            N'@AlreadyProcessed AS AlreadyProcessed, @MembershipNumber AS MembershipNumber;');
        SET @Payment = REPLACE(@Payment, N'CAST(0 AS BIT) AS AlreadyProcessed;',
            N'CAST(0 AS BIT) AS AlreadyProcessed, CAST(NULL AS varchar(35)) AS MembershipNumber;');
        SET @Payment = REPLACE(@Payment, N'CREATE PROCEDURE', N'ALTER PROCEDURE');
        EXEC sys.sp_executesql @Payment;
    END;

    IF CHARINDEX(N'NEXT VALUE FOR dbo.MembershipSerialSequence', @Payment) > 0
    BEGIN
        DECLARE @OldSerialAssignment nvarchar(100) =
            N'DECLARE @Serial bigint = NEXT VALUE FOR dbo.MembershipSerialSequence;';
        IF CHARINDEX(@OldSerialAssignment, @Payment) = 0
            THROW 50008, 'Payment procedure contains an unexpected membership serial assignment.', 1;

        SET @Payment = REPLACE(@Payment, @OldSerialAssignment, N'
            DECLARE @SerialLockResult int;
            EXEC @SerialLockResult = sys.sp_getapplock
                @Resource = N''dbo.tbl_Members.MembershipSerial'',
                @LockMode = N''Exclusive'',
                @LockOwner = N''Transaction'';
            IF @SerialLockResult < 0
                THROW 50008, ''Unable to allocate the next membership serial.'', 1;

            DECLARE @Serial bigint;
            SELECT @Serial = COALESCE(MAX(MembershipSerial), 0) + 1
            FROM dbo.tbl_Members WITH (UPDLOCK, HOLDLOCK);');
        SET @Payment = REPLACE(@Payment, N'CREATE PROCEDURE', N'ALTER PROCEDURE');
        EXEC sys.sp_executesql @Payment;
    END;

    IF CHARINDEX(N'AS MembershipNumber', @Profile) = 0
    BEGIN
        IF CHARINDEX(N'dm.District AS DistrictName', @Profile) = 0
            THROW 50006, 'Member profile procedure is missing the district join.', 1;
        SET @Profile = REPLACE(@Profile, N'dm.District AS DistrictName',
            N'dm.District AS DistrictName,' + @NL
            + N'        dbo.fn_MembershipNumber(dm.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial) AS MembershipNumber');
        SET @Profile = REPLACE(@Profile, N'CREATE PROCEDURE', N'ALTER PROCEDURE');
        EXEC sys.sp_executesql @Profile;
    END;

    IF CHARINDEX(N'@DistrictId', @UpdateProfile) = 0
    BEGIN
        DECLARE @UpdateParameter nvarchar(100) = N'@PANNumber         NVARCHAR(50) = NULL';
        DECLARE @UpdateColumn nvarchar(100) = N'ClubId            = ISNULL(@ClubId, ClubId),';
        IF CHARINDEX(@UpdateParameter,@UpdateProfile) = 0 OR CHARINDEX(@UpdateColumn,@UpdateProfile) = 0
            THROW 50007, 'Member update procedure differs from the expected definition.', 1;
        SET @UpdateProfile = REPLACE(@UpdateProfile, @UpdateParameter,
            @UpdateParameter + N',' + @NL + N'    @DistrictId        INT = NULL');
        SET @UpdateProfile = REPLACE(@UpdateProfile, @UpdateColumn,
            @UpdateColumn + @NL + N'            DistrictId        = ISNULL(@DistrictId, DistrictId),');
        SET @UpdateProfile = REPLACE(@UpdateProfile, N'CREATE PROCEDURE', N'ALTER PROCEDURE');
        EXEC sys.sp_executesql @UpdateProfile;
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
