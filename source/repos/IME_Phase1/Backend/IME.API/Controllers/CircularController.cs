using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Infrastructure.Services;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class CircularController : BaseApiController
{
    private readonly ICircularRepository _circularRepository;
    private readonly FileStorageService _fileStorageService;

    private static readonly string[] AllowedTypes =
        { ".jpg", ".jpeg", ".png", ".gif", ".webp",
                    ".mp4", ".mov", ".m4v", ".avi", ".mkv", ".3gp", ".webm",
          ".pdf", ".doc", ".docx" };

    public CircularController(ICircularRepository circularRepository, FileStorageService fileStorageService)
    {
        _circularRepository = circularRepository;
        _fileStorageService = fileStorageService;
    }

    private static string? Audience(string? value) => value?.Trim().ToLowerInvariant() switch
    {
        "all" or "public(all regions)" or "public(all clubs)" => "All",
        "club" or "private(this region only)" or "private(this region" or "private(this club only)" => "Club",
        _ => null
    };

    private static bool CanView(string visibility, int? owner, int? viewer) =>
        Audience(visibility) == "All" ||
        (Audience(visibility) == "Club" && viewer is > 0 && owner == viewer);

    private async Task<bool> OwnsCircular(int id, int? clubId) =>
        clubId is > 0 && (await _circularRepository.GetCircularByIdAsync(id))?.ClubId == clubId;

    private int GetUserId() =>
        int.Parse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "0");

    // ── GET /api/circular ─────────────────────────────────────
    [HttpGet]
    public async Task<ActionResult<ApiResponse<List<CircularDTO>>>> GetAll()
    {
        try
        {
            var viewer = await GetClubIdAsync(GetUserId());
            var circulars = await _circularRepository.GetAllCircularsAsync();
            circulars.RemoveAll(c => !CanView(c.Visibility, c.ClubId, viewer));
            foreach (var c in circulars) c.Visibility = Audience(c.Visibility)!;
            return Ok(new ApiResponse<List<CircularDTO>> { Success = true, Data = circulars });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<CircularDTO>>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/circular/my-club ─────────────────────────────
    [HttpGet("my-club")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<List<CircularDTO>>>> GetMyClub()
    {
        try
        {
            var userId = GetUserId();
            var clubId = await GetClubIdAsync(userId);
            if (clubId == null)
                return Ok(new ApiResponse<List<CircularDTO>> { Success = true, Data = new List<CircularDTO>() });
            var circulars = await _circularRepository.GetCircularsByClubAsync(clubId.Value);
            circulars.RemoveAll(c => c.ClubId != clubId);
            foreach (var c in circulars) c.Visibility = Audience(c.Visibility) ?? "Club";
            return Ok(new ApiResponse<List<CircularDTO>> { Success = true, Data = circulars });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<CircularDTO>>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/circular/{id} ────────────────────────────────
    [HttpGet("{id}")]
    public async Task<ActionResult<ApiResponse<CircularDetailDTO>>> GetById(int id)
    {
        try
        {
            var circular = await _circularRepository.GetCircularByIdAsync(id);
            if (circular == null || !CanView(circular.Visibility, circular.ClubId, await GetClubIdAsync(GetUserId())))
                return NotFound(new ApiResponse<CircularDetailDTO>
                { Success = false, Message = "Circular not found" });

            circular.Visibility = Audience(circular.Visibility)!;
            foreach (var att in circular.Attachments)
                att.FilePath = $"/api/circular/attachment/{att.AttachmentId}";

            return Ok(new ApiResponse<CircularDetailDTO> { Success = true, Data = circular });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<CircularDetailDTO>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── POST /api/circular ────────────────────────────────────
    [HttpPost]
    [Authorize(Roles = "Admin")]
    [DisableRequestSizeLimit]
    [RequestFormLimits(MultipartBodyLengthLimit = 104857600)]
    public async Task<ActionResult<ApiResponse<object>>> Create(
        [FromForm] string title,
        [FromForm] string? description,
        [FromForm] string? circularNumber,
        [FromForm] string publishDate,
        [FromForm] string? visibility,
        [FromForm] List<IFormFile>? files)
    {
        try
        {
            var userId = GetUserId();
            var clubId = await GetClubIdAsync(userId);
            if (clubId is not > 0) return Forbid();
            visibility = Audience(visibility ?? "All");
            if (visibility == null) return BadRequest(new { message = "Invalid circular visibility." });
            var circularId = await _circularRepository.CreateCircularAsync(
                title, description, circularNumber,
                DateTime.Parse(publishDate), userId,
                clubId, visibility);

            await SaveAttachments(circularId, files);

            if (visibility == "All")
                await NotificationController.CreateContentNotificationAsync(
                    HttpContext.RequestServices.GetRequiredService<IME.Infrastructure.Data.DatabaseContext>(),
                    "Circular", circularId, "New GO & Circular", $"New circular: {title}");

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = "Circular created successfully",
                Data = new { CircularId = circularId }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    [DisableRequestSizeLimit]
    [RequestFormLimits(MultipartBodyLengthLimit = 104857600)]
    public async Task<ActionResult<ApiResponse<object>>> Update(
     int id,
     [FromForm] string title,
     [FromForm] string? description,
     [FromForm] string? circularNumber,
     [FromForm] string publishDate,
     [FromForm] string? visibility,
     [FromForm] List<IFormFile>? files)
    {
        try
        {
            var userId = GetUserId();
            var clubId = await GetClubIdAsync(userId);
            if (clubId == null || !await OwnsCircular(id, clubId)) return NotFound();
            visibility = Audience(visibility);
            if (visibility == null) return BadRequest(new { message = "Invalid circular visibility." });

            if (!await _circularRepository.UpdateCircularAsync(
                id, title, description, circularNumber, DateTime.Parse(publishDate), clubId.Value, visibility))
                return NotFound();

            await SaveAttachments(id, files);
            return Ok(new ApiResponse<object> { Success = true, Message = "Circular updated successfully" });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpPost("{id}/attachments")]
    [Authorize(Roles = "Admin")]
    [DisableRequestSizeLimit]
    [RequestFormLimits(MultipartBodyLengthLimit = 104857600)]
    public async Task<ActionResult<ApiResponse<object>>> UploadAttachments(
        int id, [FromForm] List<IFormFile>? files)
    {
        try
        {
            if (files == null || files.Count == 0)
                return Ok(new ApiResponse<object> { Success = false, Message = "No files provided." });

            if (!await OwnsCircular(id, await GetClubIdAsync(GetUserId())))
                return NotFound(new ApiResponse<object> { Success = false, Message = "Circular not found." });

            var savedCount = await SaveAttachments(id, files);
            if (savedCount == 0)
                return Ok(new ApiResponse<object> { Success = false, Message = "No valid files were uploaded." });

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Message = $"{savedCount} file(s) uploaded successfully."
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── DELETE /api/circular/{id} ─────────────────────────────
    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(int id)
    {
        try
        {
            if (!await OwnsCircular(id, await GetClubIdAsync(GetUserId()))) return NotFound();
            await _circularRepository.DeleteCircularAsync(id);
            return Ok(new ApiResponse<object> { Success = true, Message = "Circular deleted successfully" });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── DELETE /api/circular/attachment/{attachmentId} ────────
    [HttpDelete("attachment/{attachmentId}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteAttachment(int attachmentId)
    {
        try
        {
            if (await FindAttachment(attachmentId, true) == null) return NotFound();
            await _circularRepository.DeleteCircularAttachmentAsync(attachmentId);
            return Ok(new ApiResponse<object> { Success = true, Message = "Attachment deleted" });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object>
            { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/circular/attachment/{attachmentId} ───────────
    [HttpGet("attachment/{attachmentId}")]
    public async Task<IActionResult> GetAttachment(int attachmentId)
    {
        try
        {
            var attachment = await FindAttachment(attachmentId, false);
            if (attachment == null) return NotFound();
            var (fileName, filePath) = attachment.Value;

            if (string.IsNullOrEmpty(filePath) || !_fileStorageService.FileExists(filePath))
                return NotFound("File not found on disk.");

            var ext = Path.GetExtension(fileName).ToLowerInvariant();
            var contentType = GetContentType(ext);
            return PhysicalFile(_fileStorageService.GetFullPath(filePath), contentType, fileName);
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, GenericErrorMessage);
        }
    }

    // ── Helpers ───────────────────────────────────────────────
    private async Task<(string Name, string Path)?> FindAttachment(int id, bool ownerOnly)
    {
        var viewer = await GetClubIdAsync(GetUserId());
        var db = HttpContext.RequestServices.GetRequiredService<IME.Infrastructure.Data.DatabaseContext>();
        using var connection = await db.CreateOpenConnectionAsync();
        using var cmd = db.CreateCommand(@"
            SELECT a.FileName, a.FilePath, c.ClubId, c.Visibility
            FROM dbo.tbl_GOCircularAttachments a
            JOIN dbo.tbl_GOCircular c ON c.CircularId = a.CircularId
            WHERE a.AttachmentId = @id", connection);
        cmd.Parameters.AddWithValue("@id", id);
        using var reader = await cmd.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) return null;
        int? owner = reader.IsDBNull(2) ? null : reader.GetInt32(2);
        if (ownerOnly ? viewer is not > 0 || owner != viewer
                      : !CanView(reader[3].ToString() ?? "", owner, viewer)) return null;
        return (reader[0].ToString() ?? "file", reader[1].ToString() ?? "");
    }

    private async Task<int?> GetClubIdAsync(int userId)
    {
        using var connection = await HttpContext.RequestServices
            .GetRequiredService<IME.Infrastructure.Data.DatabaseContext>()
            .CreateOpenConnectionAsync();
        using var cmd = HttpContext.RequestServices
            .GetRequiredService<IME.Infrastructure.Data.DatabaseContext>()
            .CreateCommand("SELECT ClubId FROM dbo.tbl_members WHERE UserId = @UserId", connection);
        cmd.Parameters.AddWithValue("@UserId", userId);
        var result = await cmd.ExecuteScalarAsync();
        return result == null || result == DBNull.Value ? null : Convert.ToInt32(result);
    }

    private async Task<int> SaveAttachments(
     int circularId,
     List<IFormFile>? files)
    {
        if (files == null || files.Count == 0)
            return 0;

        int savedCount = 0;

        foreach (var file in files)
        {
            if (file == null || file.Length == 0 ||
                file.Length > 50 * 1024 * 1024)
                continue;

            string ext = Path.GetExtension(file.FileName).ToLowerInvariant();

            if (!AllowedTypes.Contains(ext))
                continue;

            using var ms = new MemoryStream();

            await file.CopyToAsync(ms);
            ms.Position = 0;

            // Save the file and get its relative path
            string relativePath = await _fileStorageService.SaveFileAsync(
                ms,
                "Circular",
                circularId,
                file.FileName
            );

            try
            {
                // Save the relative path in the database
                await _circularRepository.AddCircularAttachmentAsync(
                    circularId,
                    file.FileName,
                    relativePath
                );

                savedCount++;
            }
            catch
            {
                // Delete the physical file if database insertion fails
                _fileStorageService.DeleteFile(relativePath);
                throw;
            }
        }

        return savedCount;
    }
    private static string GetContentType(string ext) => ext switch
    {
        ".jpg" or ".jpeg" => "image/jpeg",
        ".png" => "image/png",
        ".gif" => "image/gif",
        ".webp" => "image/webp",
        ".pdf" => "application/pdf",
        ".mp4" => "video/mp4",
        ".mov" => "video/quicktime",
        ".avi" => "video/x-msvideo",
        ".mkv" => "video/x-matroska",
        ".webm" => "video/webm",
        ".doc" => "application/msword",
        ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        _ => "application/octet-stream"
    };
}