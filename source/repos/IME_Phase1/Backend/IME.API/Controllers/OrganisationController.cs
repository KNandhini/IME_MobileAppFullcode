// ?????????????????????????????????????????????????????????????????????????????
// FILE: IME.API/Controllers/OrganisationController.cs
// Replace your existing OrganisationController.cs with this file.
// ?????????????????????????????????????????????????????????????????????????????
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Infrastructure.Data;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class OrganisationController : BaseApiController
{
    private readonly IOrganisationRepository _organisationRepository;

    public OrganisationController(IOrganisationRepository organisationRepository)
    {
        _organisationRepository = organisationRepository;
    }

    [HttpGet]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> GetOrganisation(
        [FromServices] IWebHostEnvironment environment,
        [FromServices] IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        var path = configuration["Organisation:FilePath"]
            ?? Path.Combine(environment.ContentRootPath, "Data", "organisation.json");

        try
        {
            await using var file = System.IO.File.OpenRead(path);
            var data = await System.Text.Json.JsonSerializer.DeserializeAsync<System.Text.Json.JsonElement>(
                file, cancellationToken: cancellationToken);
            return Ok(data);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Text.Json.JsonException)
        {
            LogException(ex);
            return Problem("Organisation data is unavailable.", statusCode: 503);
        }
    }

    // GET api/Organisation/club-admins/5
    [HttpGet("club-admins/{clubId}")]
    public async Task<ActionResult<ApiResponse<List<ClubAdminMemberDTO>>>> GetClubAdminMembers(int clubId)
    {
        try
        {
            var members = await _organisationRepository.GetClubAdminMembersAsync(clubId);

            var result = members.Select(m => new ClubAdminMemberDTO
            {
                MemberId = m.MemberId,
                FullName = m.FullName,
                Email = m.Email,
                ContactNumber = m.ContactNumber,
                ProfilePhotoPath = m.ProfilePhotoPath,
               // ProfilePhotoBase64 = m.ProfilePhotoBase64,
                RoleName = m.RoleName,
                ClubId = m.ClubId.ToString(),
                ClubName = m.ClubName,
            }).ToList();

            return Ok(new ApiResponse<List<ClubAdminMemberDTO>>
            {
                Success = true,
                Data = result
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<ClubAdminMemberDTO>>
            {
                Success = false,
                Message = GenericErrorMessage
            });
        }
    }
}