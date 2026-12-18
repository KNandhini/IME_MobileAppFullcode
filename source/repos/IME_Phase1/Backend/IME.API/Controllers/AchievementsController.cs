// AchievementsController.cs
// Place in: IME.API/Controllers/AchievementsController.cs

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using IME.API.Requests;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Core.Models;
using IME.Infrastructure.Services;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AchievementsController : BaseApiController
{
    private readonly IAchievementRepository _achievementRepository;
    private readonly FileStorageService _fileStorageService;

    private static readonly string[] AllowedPhotoTypes =
        { ".jpg", ".jpeg", ".png", ".gif", ".webp" };

    private static readonly string[] AllowedAttachmentTypes =
        { ".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx" };

    private const long MaxAttachmentBytes = 50L * 1024 * 1024;

    public AchievementsController(
        IAchievementRepository achievementRepository,
        FileStorageService fileStorageService)
    {
        _achievementRepository = achievementRepository;
        _fileStorageService = fileStorageService;
    }

    // ── helper ────────────────────────────────────────────────
    private string BuildFileUrl(string? relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath))
            return string.Empty;

        return Path.Combine(
            Directory.GetCurrentDirectory(),

            relativePath.Replace('/', Path.DirectorySeparatorChar)
                        .Replace('\\', Path.DirectorySeparatorChar));
    }

    // helper: read userId from JWT claim
    private int GetUserId() =>
        int.Parse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "0");

    private static string? ValidateAttachment(IFormFile? file)
    {
        if (file == null)
            return null;
        if (file.Length == 0)
            return "Attachment cannot be empty.";
        if (file.Length > MaxAttachmentBytes)
            return "Each attachment must be 50 MB or smaller.";
        if (!AllowedAttachmentTypes.Contains(Path.GetExtension(file.FileName).ToLowerInvariant()))
            return "Allowed achievement attachments: JPG, PNG, PDF, DOC, and DOCX.";
        return null;
    }

    // ── GET /api/achievements ─────────────────────────────────
    [HttpGet]
    public async Task<ActionResult<ApiResponse<List<AchievementDTO>>>> GetAll()
    {
        try
        {
            var achievements = await _achievementRepository.GetAllAchievementsAsync();
            foreach (var a in achievements)
            {
                // MemberPhotoPath is already a base64 data-URI from the mapper — don't touch it
                // Only build URL for the file-based attachment path
                a.AttachmentPath = BuildFileUrl(a.AttachmentPath);
            }
            return Ok(new ApiResponse<List<AchievementDTO>> { Success = true, Data = achievements });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<AchievementDTO>>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/achievements/{id} ────────────────────────────
    [HttpGet("{id}")]
    public async Task<ActionResult<ApiResponse<AchievementDetailDTO>>> GetById(int id)
    {
        try
        {
            var achievement = await _achievementRepository.GetAchievementByIdAsync(id);
            if (achievement == null)
                return NotFound(new ApiResponse<AchievementDetailDTO>
                { Success = false, Message = "Achievement not found" });

            achievement.MemberPhotoPath = BuildFileUrl(achievement.PhotoPath);
            foreach (var att in achievement.Attachments ?? [])
                att.FilePath = BuildFileUrl(att.FilePath);
            achievement.AttachmentPath = achievement.Attachments?.FirstOrDefault()?.FilePath;

            return Ok(new ApiResponse<AchievementDetailDTO> { Success = true, Data = achievement });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<AchievementDetailDTO>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── POST /api/achievements ────────────────────────────────
    [HttpPost]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult<ApiResponse<object>>> Create([FromForm] AchievementCreateRequest request)
    {
        try
        {
            var attachmentError = ValidateAttachment(request.Attachment);
            if (attachmentError != null)
                return BadRequest(new ApiResponse<object> { Success = false, Message = attachmentError });

            var userId = GetUserId();

            // 1. Create the achievement record first (no photo yet)
            var achievement = new Achievement
            {
                MemberId = request.MemberId,
                Title = request.Title,
                Description = request.Description,
                AchievementDate = DateTime.TryParse(request.AchievementDate, out var dt) ? dt : null,
                CreatedBy = userId,
                CreatedDate = DateTime.UtcNow,
            };
            var achievementId = await _achievementRepository.CreateAchievementAsync(achievement);

            // 2. Save photo — then update record with the path
            if (request.Photo != null &&
                AllowedPhotoTypes.Contains(Path.GetExtension(request.Photo.FileName).ToLowerInvariant()))
            {
                var relativePath = await _fileStorageService.SaveFileAsync(
                    request.Photo.OpenReadStream(), "Achievements", achievementId, request.Photo.FileName);

                var fullFilePath = _fileStorageService.GetFullPath(relativePath);
                await _achievementRepository.UpdateAchievementAsync(new Achievement
                {
                    AchievementId = achievementId,
                    MemberId = request.MemberId,
                    Title = request.Title,
                    Description = request.Description,
                    AchievementDate = achievement.AchievementDate,
                    PhotoPath = fullFilePath,
                });
            }

            // 3. Save attachment
            if (request.Attachment != null &&
                AllowedAttachmentTypes.Contains(Path.GetExtension(request.Attachment.FileName).ToLowerInvariant()))
            {
                var attachPath = await _fileStorageService.SaveFileAsync(
                    request.Attachment.OpenReadStream(), "Achievements", achievementId, request.Attachment.FileName);

                var fullAttachPath = _fileStorageService.GetFullPath(attachPath);

                await _achievementRepository.AddAchievementAttachmentAsync(
                    achievementId, request.Attachment.FileName, fullAttachPath);
            }

            // 4. Push notification
            var dbContext = HttpContext.RequestServices
                .GetRequiredService<IME.Infrastructure.Data.DatabaseContext>();
            await NotificationController.CreateContentNotificationAsync(
                dbContext, "Achievements", achievementId,
                "New Achievement", $"{request.Title}");

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = "Achievement created successfully",
                Data = new { AchievementId = achievementId }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── PUT /api/achievements/{id} ────────────────────────────
    [HttpPut("{id}")]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult<ApiResponse<object>>> Update(
        int id,
        [FromForm] AchievementUpdateRequest request)
    {
        try
        {
            var attachmentError = ValidateAttachment(request.Attachment);
            if (attachmentError != null)
                return BadRequest(new ApiResponse<object> { Success = false, Message = attachmentError });

            // 1. Save new photo if provided
            string? newPhotoPath = null;
            if (request.Photo != null &&
                AllowedPhotoTypes.Contains(Path.GetExtension(request.Photo.FileName).ToLowerInvariant()))
            {
                newPhotoPath = await _fileStorageService.SaveFileAsync(
                    request.Photo.OpenReadStream(), "Achievements", id, request.Photo.FileName);
            }

            // 2. Update achievement record
            var success = await _achievementRepository.UpdateAchievementAsync(new Achievement
            {
                AchievementId = id,
                MemberId = request.MemberId,
                Title = request.Title,
                Description = request.Description,
                AchievementDate = DateTime.TryParse(request.AchievementDate, out var dt) ? dt : null,
                PhotoPath = newPhotoPath,
                UpdatedDate = DateTime.UtcNow,
            });

            // 3. Replace attachment if a new one provided
            if (request.Attachment != null &&
                AllowedAttachmentTypes.Contains(Path.GetExtension(request.Attachment.FileName).ToLowerInvariant()))
            {
                var attachPath = await _fileStorageService.SaveFileAsync(
                    request.Attachment.OpenReadStream(), "Achievements", id, request.Attachment.FileName);

                var fullAttachPath = _fileStorageService.GetFullPath(attachPath);

                // Delete all old attachments first
                var existing = await _achievementRepository.GetAchievementAttachmentsAsync(id);
                foreach (var att in existing)
                    await _achievementRepository.DeleteAchievementAttachmentAsync(att.AttachmentId);

                await _achievementRepository.AddAchievementAttachmentAsync(
                    id, request.Attachment.FileName, fullAttachPath);
            }

            return Ok(new ApiResponse<object>
            {
                Success = success,
                Message = success ? "Achievement updated successfully" : "Achievement not found"
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── DELETE /api/achievements/{id} ─────────────────────────
    [HttpDelete("{id}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(int id)
    {
        try
        {
            var success = await _achievementRepository.DeleteAchievementAsync(id);
            return Ok(new ApiResponse<object>
            {
                Success = success,
                Message = success ? "Achievement deleted successfully" : "Achievement not found"
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/achievements/{id}/attachments ────────────────
    [HttpGet("{id}/attachments")]
    public async Task<ActionResult<ApiResponse<List<AttachmentDTO>>>> GetAttachments(int id)
    {
        try
        {
            var attachments = await _achievementRepository.GetAchievementAttachmentsAsync(id);
            foreach (var att in attachments)
                att.FilePath = BuildFileUrl(att.FilePath);
            return Ok(new ApiResponse<List<AttachmentDTO>> { Success = true, Data = attachments });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<AttachmentDTO>>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── POST /api/achievements/{id}/attachments ───────────────
    [HttpPost("{id}/attachments")]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult<ApiResponse<List<AttachmentDTO>>>> UploadAttachments(
        int id, [FromForm] List<IFormFile> files)
    {
        try
        {
            if (files == null || files.Count == 0)
                return Ok(new ApiResponse<List<AttachmentDTO>>
                { Success = false, Message = "No files provided." });
            foreach (var file in files)
            {
                var attachmentError = ValidateAttachment(file);
                if (attachmentError != null)
                    return BadRequest(new ApiResponse<List<AttachmentDTO>>
                    { Success = false, Message = attachmentError });
            }

            var achievement = await _achievementRepository.GetAchievementByIdAsync(id);
            if (achievement == null)
                return NotFound(new ApiResponse<List<AttachmentDTO>>
                { Success = false, Message = "Achievement not found." });
            var saved = new List<AttachmentDTO>();
            foreach (var file in files)
            {
                var filePath = await _fileStorageService.SaveFileAsync(
                    file.OpenReadStream(), "Achievements", id, file.FileName);
                var fullFilePath = _fileStorageService.GetFullPath(filePath);
                var att = await _achievementRepository.AddAchievementAttachmentAsync(
                    id, file.FileName, fullFilePath);
                att.FilePath = BuildFileUrl(att.FilePath);
                saved.Add(att);
            }
            if (saved.Count == 0)
                return Ok(new ApiResponse<List<AttachmentDTO>>
                { Success = false, Message = "No valid files were uploaded." });
            return Ok(new ApiResponse<List<AttachmentDTO>>
            {
                Success = true,
                Message = $"{saved.Count} file(s) uploaded successfully.",
                Data = saved
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<AttachmentDTO>>
            { Success = false, Message = GenericErrorMessage });
        }
    }
    // ── DELETE /api/achievements/attachments/{attachmentId} ───
    [HttpDelete("attachments/{attachmentId}")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteAttachment(int attachmentId)
    {
        try
        {
            var deleted = await _achievementRepository.DeleteAchievementAttachmentAsync(attachmentId);
            if (!deleted)
                return NotFound(new ApiResponse<object>
                { Success = false, Message = "Attachment not found." });

            return Ok(new ApiResponse<object>
            { Success = true, Message = "Attachment deleted successfully." });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

}