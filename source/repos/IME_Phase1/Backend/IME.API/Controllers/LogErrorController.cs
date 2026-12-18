using Microsoft.AspNetCore.Mvc;

namespace IME.API.Controllers;

[ApiController]
[Route("api/log-error")]
public class LogErrorController : ControllerBase
{
    private readonly ILogger<LogErrorController> _logger;

    public LogErrorController(ILogger<LogErrorController> logger)
    {
        _logger = logger;
    }

    // Writes each mobile-app error as readable text to logs/mobile-app/app-error-YYYYMMDD.txt
    [HttpPost]
    public IActionResult LogFrontendError([FromBody] FrontendErrorLogRequest request)
    {
        var text = string.Join(Environment.NewLine, new[]
        {
            $"[{(request.Timestamp ?? DateTimeOffset.UtcNow):yyyy-MM-dd HH:mm:ss zzz}] MOBILE APP ERROR",
            $"Source : {Clean(request.Source, 300)}",
            $"Status : {request.Status?.ToString() ?? "-"}",
            $"Request: {Clean(request.Method, 10)} {Clean(request.Url ?? request.Endpoint, 500)}",
            $"Message: {Clean(request.Message, 1000)}",
            $"Stack  : {Clean(request.Stack, 4000)}",
            "----------------------------------------",
            ""
        });

        _logger.LogError("{AppError}", text);

        return Accepted();
    }

    // Keeps a log entry on one line per field and limits its length.
    private static string Clean(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return "-";
        var v = value.Replace("\r", " ").Trim();
        return v.Length > maxLength ? v[..maxLength] + "..." : v;
    }
}

public sealed class FrontendErrorLogRequest
{
    public string? Message { get; set; }
    public string? Stack { get; set; }
    public int? Status { get; set; }
    public string? Url { get; set; }
    public string? Method { get; set; }
    public string? Endpoint { get; set; }
    public string? Source { get; set; }
    public DateTimeOffset? Timestamp { get; set; }
}
