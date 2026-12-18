-- Run after 06_MembershipNumbers.sql. Keep the serial stable and refresh the number when location changes.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH('dbo.tbl_Members', 'MembershipNumber') IS NULL
        ALTER TABLE dbo.tbl_Members ADD MembershipNumber varchar(35) NULL;

    DECLARE @payment nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID('dbo.sp_CompleteRazorpayPayment'));
    DECLARE @profile nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID('dbo.sp_GetMemberProfile'));
    DECLARE @start int = CHARINDEX('SELECT @MembershipNumber = dbo.fn_MembershipNumber(', @payment);
    DECLARE @end int = CHARINDEX('COMMIT TRANSACTION;', @payment, @start);
    IF @start > 0 AND @end > @start
    BEGIN
        SET @payment = STUFF(@payment, @start, @end - @start, N'UPDATE m
        SET MembershipNumber = dbo.fn_MembershipNumber(d.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial)
        FROM dbo.tbl_Members m
        JOIN dbo.tbl_DistrictMaster d ON d.Id = m.DistrictId
        WHERE m.MemberId = @MemberId AND m.MembershipNumber IS NULL
          AND m.MembershipSerial IS NOT NULL;

        SELECT @MembershipNumber = m.MembershipNumber
        FROM dbo.tbl_Members m WHERE m.MemberId = @MemberId;

        ');
        SET @payment = REPLACE(@payment, 'CREATE PROCEDURE', 'ALTER PROCEDURE');
        EXEC sys.sp_executesql @payment;
    END;
    IF ISNULL(CHARINDEX('SELECT @MembershipNumber = m.MembershipNumber', @payment),0) = 0
        THROW 50101, 'Unexpected payment procedure. Check migration 06.', 1;

    DECLARE @expression nvarchar(200) = N'dbo.fn_MembershipNumber(dm.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial) AS MembershipNumber';
    IF CHARINDEX(@expression, @profile) > 0
    BEGIN
        SET @profile = REPLACE(@profile, @expression, 'm.MembershipNumber AS MembershipNumber');
        SET @profile = REPLACE(@profile, 'CREATE PROCEDURE', 'ALTER PROCEDURE');
        EXEC sys.sp_executesql @profile;
    END;
    IF ISNULL(CHARINDEX('m.MembershipNumber AS MembershipNumber', @profile),0) = 0
        THROW 50102, 'Unexpected profile procedure. Check migration 06.', 1;

    EXEC sys.sp_executesql N'CREATE OR ALTER TRIGGER dbo.trg_tbl_Members_RefreshMembershipNumber
    ON dbo.tbl_Members
    AFTER UPDATE
    AS
    BEGIN
        SET NOCOUNT ON;

        IF NOT UPDATE(DistrictId) AND NOT UPDATE(ClubId)
            RETURN;

        UPDATE m
        SET MembershipNumber = formatted.FormattedNumber
        FROM dbo.tbl_Members m
        JOIN inserted i ON i.MemberId = m.MemberId
        JOIN dbo.tbl_DistrictMaster d ON d.Id = m.DistrictId
        CROSS APPLY (
            SELECT dbo.fn_MembershipNumber(
                d.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial) AS FormattedNumber
        ) formatted
        WHERE m.MembershipSerial IS NOT NULL
          AND formatted.FormattedNumber IS NOT NULL;
    END;';

    -- Compile after adding the column. Use one successful order per member.
    EXEC sys.sp_executesql N'
        SELECT MemberId, MAX(RoleId) AS RoleId INTO #Paid
        FROM dbo.tbl_RazorpayOrders
        WHERE Status = ''Success'' AND RazorpayStatus = ''captured''
        GROUP BY MemberId;

        UPDATE m
        SET MembershipCategoryCode = CASE p.RoleId WHEN 2 THEN ''M'' WHEN 6 THEN ''S''
            WHEN 5 THEN ''O'' WHEN 7 THEN ''P'' END
        FROM dbo.tbl_Members m JOIN #Paid p ON p.MemberId = m.MemberId
        WHERE m.MembershipNumber IS NULL AND m.MembershipCategoryCode IS NULL;

        DECLARE @SerialLockResult int;
        EXEC @SerialLockResult = sys.sp_getapplock
            @Resource = N''dbo.tbl_Members.MembershipSerial'',
            @LockMode = N''Exclusive'',
            @LockOwner = N''Transaction'';
        IF @SerialLockResult < 0
            THROW 50104, ''Unable to allocate membership serials for existing members.'', 1;

        DECLARE @LastSerial bigint;
        SELECT @LastSerial = COALESCE(MAX(MembershipSerial), 0)
        FROM dbo.tbl_Members WITH (UPDLOCK, HOLDLOCK);

        ;WITH MembersToNumber AS (
            SELECT m.MemberId,
                   ROW_NUMBER() OVER (ORDER BY m.CreatedDate) AS SerialOrder
            FROM dbo.tbl_Members m
            JOIN #Paid p ON p.MemberId = m.MemberId
            WHERE m.MembershipNumber IS NULL AND m.MembershipSerial IS NULL
        )
        UPDATE m
        SET MembershipSerial = @LastSerial + n.SerialOrder
        FROM dbo.tbl_Members m
        JOIN MembersToNumber n ON n.MemberId = m.MemberId;

        UPDATE m SET MembershipNumber = dbo.fn_MembershipNumber(
            d.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial)
        FROM dbo.tbl_Members m
        JOIN dbo.tbl_DistrictMaster d ON d.Id = m.DistrictId
        WHERE m.MembershipSerial IS NOT NULL
          AND dbo.fn_MembershipNumber(
              d.Code, m.ClubId, m.MembershipCategoryCode, m.MembershipSerial) IS NOT NULL;

        IF EXISTS (SELECT 1 FROM dbo.tbl_Members m JOIN #Paid p ON p.MemberId = m.MemberId
                   WHERE m.MembershipNumber IS NULL)
            THROW 50103, ''Check district, region and category for paid members.'', 1;
    ';
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

