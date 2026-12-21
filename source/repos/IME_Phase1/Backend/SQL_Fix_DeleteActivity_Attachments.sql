CREATE OR ALTER PROCEDURE [dbo].[sp_DeleteActivity]
    @ActivityId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @RowsAffected INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM [dbo].[tbl_ActivityAttachments]
        WHERE [ActivityId] = @ActivityId;

        DELETE FROM [dbo].[tbl_Activities]
        WHERE [ActivityId] = @ActivityId;

        SET @RowsAffected = @@ROWCOUNT;

        IF @RowsAffected > 0
        BEGIN
            DELETE FROM [dbo].[tbl_Notifications]
            WHERE [ModuleName] = 'Activities'
              AND [ReferenceId] = @ActivityId;
        END

        COMMIT TRANSACTION;

        SELECT @RowsAffected AS RowsAffected;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END;
GO
