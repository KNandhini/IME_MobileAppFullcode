CREATE OR ALTER PROCEDURE [dbo].[sp_DeleteAchievement]
    @AchievementId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @RowsAffected INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM [dbo].[tbl_AchievementAttachments]
        WHERE [AchievementId] = @AchievementId;

        DELETE FROM [dbo].[tbl_Achievements]
        WHERE [AchievementId] = @AchievementId;

        SET @RowsAffected = @@ROWCOUNT;

        IF @RowsAffected > 0
        BEGIN
            DELETE FROM [dbo].[tbl_Notifications]
            WHERE [ModuleName] = 'Achievements'
              AND [ReferenceId] = @AchievementId;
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
