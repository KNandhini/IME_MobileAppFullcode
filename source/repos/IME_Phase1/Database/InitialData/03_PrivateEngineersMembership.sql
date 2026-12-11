-- Apply to the membership database before deploying the updated API.
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF EXISTS (
        SELECT 1 FROM dbo.tbl_Roles WITH (UPDLOCK, HOLDLOCK)
        WHERE (RoleId = 7 AND RoleName <> N'Private Engineers')
           OR (RoleName = N'Private Engineers' AND RoleId <> 7)
    )
        THROW 50001, 'Private Engineers must use role ID 7. Resolve the existing role assignment before applying this script.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.tbl_Roles WHERE RoleId = 7)
    BEGIN
        SET IDENTITY_INSERT dbo.tbl_Roles ON;
        INSERT INTO dbo.tbl_Roles (RoleId, RoleName, IsActive)
        VALUES (7, N'Private Engineers', 1);
        SET IDENTITY_INSERT dbo.tbl_Roles OFF;
    END;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.tbl_MembershipFee WITH (UPDLOCK, HOLDLOCK)
        WHERE RoleId = 7
    )
    BEGIN
        INSERT INTO dbo.tbl_MembershipFee (RoleId, Amount, IsActive, EffectiveFrom, CreatedBy)
        VALUES (7, 1000.00, 1, CAST(GETDATE() AS DATE), NULL);
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
