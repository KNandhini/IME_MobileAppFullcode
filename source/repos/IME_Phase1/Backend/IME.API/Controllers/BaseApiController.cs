using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Mvc;

namespace IME.API.Controllers;

/// <summary>
/// Base class for all API controllers.
/// Logs real exceptions (including database errors) to the logger and
/// lets controllers return a safe, generic message to the client.
/// </summary>
public abstract class BaseApiController : ControllerBase
{
    /// <summary>Message returned to the client for any unexpected/database error.</summary>
    protected const string GenericErrorMessage = "Something went wrong. Please try again later.";

    private ILogger? _logger;

    protected ILogger Logger =>
        _logger ??= HttpContext.RequestServices
            .GetRequiredService<ILoggerFactory>()
            .CreateLogger(GetType().FullName ?? GetType().Name);

    /// <summary>
    /// Writes the full exception to the log with controller, action, route and user.
    /// The action name is filled in automatically.
    /// </summary>
    protected void LogException(Exception ex, [CallerMemberName] string action = "")
    {
        Logger.LogError(
            ex,
            "Error in {Controller}.{Action}. {HttpMethod} {Path}. User: {User}",
            GetType().Name,
            action,
            Request.Method,
            Request.Path.Value,
            User.Identity?.Name ?? "anonymous");
    }
}
