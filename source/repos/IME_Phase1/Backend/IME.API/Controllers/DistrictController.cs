using IME.Core.DTOs;
using IME.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DistrictController(DatabaseContext dbContext) : BaseApiController
{
    [HttpGet("all")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<List<DistrictOption>>>> GetAll(CancellationToken cancellationToken)
    {
        try
        {
            using var connection = await dbContext.CreateOpenConnectionAsync();
            using var command = dbContext.CreateCommand(
                "SELECT Id, Code, District, StateId FROM dbo.tbl_DistrictMaster ORDER BY Code", connection);
            using var reader = await command.ExecuteReaderAsync(cancellationToken);

            var districts = new List<DistrictOption>();
            while (await reader.ReadAsync(cancellationToken))
                districts.Add(new DistrictOption(reader.GetInt32(0), reader.GetInt32(1), reader.GetString(2), reader.GetInt32(3)));

            return Ok(new ApiResponse<List<DistrictOption>> { Success = true, Data = districts });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<DistrictOption>> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("state/{stateId:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<List<DistrictOption>>>> GetByState(int stateId, CancellationToken cancellationToken)
    {
        try
        {
            if (stateId <= 0)
                return BadRequest(new ApiResponse<List<DistrictOption>> { Success = false, Message = "Invalid StateId." });

            using var connection = await dbContext.CreateOpenConnectionAsync();
            using var command = dbContext.CreateCommand(
                "SELECT Id, Code, District, StateId FROM dbo.tbl_DistrictMaster WHERE StateId = @StateId ORDER BY District", connection);
            command.Parameters.AddWithValue("@StateId", stateId);
            using var reader = await command.ExecuteReaderAsync(cancellationToken);

            var districts = new List<DistrictOption>();
            while (await reader.ReadAsync(cancellationToken))
                districts.Add(new DistrictOption(reader.GetInt32(0), reader.GetInt32(1), reader.GetString(2), reader.GetInt32(3)));

            return Ok(new ApiResponse<List<DistrictOption>> { Success = true, Data = districts });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<DistrictOption>> { Success = false, Message = GenericErrorMessage });
        }
    }

    public record DistrictOption(int Id, int Code, string District, int StateId);
}
