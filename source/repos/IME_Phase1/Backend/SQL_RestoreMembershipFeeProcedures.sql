CREATE OR ALTER PROCEDURE dbo.sp_GetAllRoles
AS
BEGIN
    SET NOCOUNT ON;

    SELECT RoleId, RoleName, IsActive
    FROM dbo.tbl_Roles
    ORDER BY RoleName;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetCurrentMembershipFee
    @RoleId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        fee.FeeId,
        fee.RoleId,
        role.RoleName,
        fee.Amount,
        fee.EffectiveFrom,
        fee.IsActive
    FROM dbo.tbl_MembershipFee fee
    INNER JOIN dbo.tbl_Roles role ON role.RoleId = fee.RoleId
    WHERE fee.RoleId = @RoleId
      AND fee.IsActive = 1
      AND fee.EffectiveFrom <= CAST(GETDATE() AS DATE)
    ORDER BY fee.EffectiveFrom DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAllCurrentMembershipFees
AS
BEGIN
    SET NOCOUNT ON;

    SELECT fee.FeeId,
           fee.RoleId,
           role.RoleName,
           fee.Amount,
           fee.EffectiveFrom,
           fee.IsActive
    FROM dbo.tbl_MembershipFee fee
    INNER JOIN dbo.tbl_Roles role ON role.RoleId = fee.RoleId
    WHERE fee.IsActive = 1
      AND fee.EffectiveFrom <= CAST(GETDATE() AS DATE)
    ORDER BY role.RoleName;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetLatestMembershipFee
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1 FeeId, Amount, EffectiveFrom, IsActive
    FROM dbo.tbl_MembershipFee
    WHERE IsActive = 1
    ORDER BY EffectiveFrom DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_CreateMembershipFee
    @RoleId INT,
    @Amount DECIMAL(10,2),
    @EffectiveFrom DATE,
    @CreatedBy INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.tbl_MembershipFee
        SET IsActive = 0,
            EffectiveTo = @EffectiveFrom
        WHERE RoleId = @RoleId
          AND IsActive = 1;

        INSERT INTO dbo.tbl_MembershipFee
            (RoleId, Amount, IsActive, EffectiveFrom, CreatedBy)
        VALUES
            (@RoleId, @Amount, 1, @EffectiveFrom, @CreatedBy);

        COMMIT TRANSACTION;
        SELECT SCOPE_IDENTITY() AS FeeId, 'Success' AS Message;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        SELECT -1 AS FeeId, ERROR_MESSAGE() AS Message;
    END CATCH
END
GO
