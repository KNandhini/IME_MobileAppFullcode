using IME.API.Middleware;
using IME.Core.Interfaces;
using IME.Infrastructure.Data;
using IME.Infrastructure.Repositories;
using IME.Infrastructure.Services;

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Server.IIS;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

using Serilog;
using Serilog.Events;
using Serilog.Filters;

using System.Text;

// =====================================================
// SERILOG CONFIGURATION
// =====================================================

Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .MinimumLevel.Override(
        "Microsoft",
        LogEventLevel.Warning)
    .Enrich.FromLogContext()
    // API / server errors  ->  logs/error-YYYYMMDD.log
    .WriteTo.Logger(lc => lc
        .Filter.ByExcluding(Matching.FromSource("IME.API.Controllers.LogErrorController"))
        .WriteTo.File(
            path: "logs/error-.log",
            rollingInterval: RollingInterval.Day,
            retainedFileCountLimit: 30,
            outputTemplate:
                "{Timestamp:yyyy-MM-dd HH:mm:ss.fff zzz} " +
                "[{Level:u3}] {Message:lj}{NewLine}{Exception}"))
    // Mobile app errors (sent by the app to /api/log-error)  ->  logs/mobile-app/app-error-YYYYMMDD.txt
    .WriteTo.Logger(lc => lc
        .Filter.ByIncludingOnly(Matching.FromSource("IME.API.Controllers.LogErrorController"))
        .WriteTo.File(
            path: "logs/mobile-app/app-error-.txt",
            rollingInterval: RollingInterval.Day,
            retainedFileCountLimit: 60,
            outputTemplate: "{Message:lj}{NewLine}"))
    .CreateLogger();

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog();

// =====================================================
// CONTROLLERS
// =====================================================

builder.Services.AddControllers();

builder.Services.AddEndpointsApiExplorer();

// =====================================================
// SWAGGER CONFIGURATION
// =====================================================

builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "IME API",
        Version = "v1"
    });

    c.AddSecurityDefinition(
        "Bearer",
        new OpenApiSecurityScheme
        {
            Description =
                "JWT Authorization header using the Bearer scheme. " +
                "Enter 'Bearer' [space] and then your token",

            Name = "Authorization",

            In = ParameterLocation.Header,

            Type = SecuritySchemeType.ApiKey,

            Scheme = "Bearer"
        });

    c.AddSecurityRequirement(
        new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference
                    {
                        Type = ReferenceType.SecurityScheme,
                        Id = "Bearer"
                    }
                },
                Array.Empty<string>()
            }
        });
});

// =====================================================
// FILE UPLOAD CONFIGURATION
// =====================================================

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 104857600;
    options.ValueLengthLimit = int.MaxValue;
    options.MultipartHeadersLengthLimit = int.MaxValue;
    options.KeyLengthLimit = int.MaxValue;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 104857600;
});

builder.Services.Configure<IISServerOptions>(options =>
{
    options.MaxRequestBodySize = 104857600;
});

// =====================================================
// APPLICATION CONFIGURATION
// =====================================================

var connectionString =
    builder.Configuration.GetConnectionString(
        "DefaultConnection");

var jwtSettings =
    builder.Configuration.GetSection("JwtSettings");

var uploadPath =
    builder.Configuration["FileStorage:UploadPath"]
    ?? "Uploads";

// =====================================================
// DATABASE CONTEXT
// =====================================================

builder.Services.AddSingleton(
    new DatabaseContext(connectionString!));

// =====================================================
// REGISTER REPOSITORIES
// =====================================================

builder.Services.AddScoped<
    IAuthRepository, AuthRepository>();

builder.Services.AddScoped<
    IMemberRepository, MemberRepository>();

builder.Services.AddScoped<
    IActivityRepository, ActivityRepository>();

builder.Services.AddScoped<
    IHealthNutritionRepository,
    HealthNutritionRepository>();

builder.Services.AddScoped<
    IRoleRepository, RoleRepository>();

builder.Services.AddScoped<
    IPaymentRepository, PaymentRepository>();

builder.Services.AddScoped<
    IFeedRepository, FeedRepository>();

builder.Services.AddScoped<
    INewsRepository, NewsRepository>();

builder.Services.AddScoped<
    IFundraiseRepository, FundraiseRepository>();

builder.Services.AddScoped<
    IRaiseFundPayment, RaiseFundPaymentRepository>();

builder.Services.AddScoped<
    ISupportRepository, SupportRepository>();

builder.Services.AddScoped<
    IClubRepository, ClubRepository>();

builder.Services.AddScoped<
    IChatRepository, ChatRepository>();

builder.Services.AddSingleton<ChatUpdates>();

builder.Services.AddScoped<
    ICircularRepository, CircularRepository>();

builder.Services.AddScoped<
    IAchievementRepository, AchievementRepository>();

builder.Services.AddScoped<
    IJobPostingRepository, JobPostingRepository>();

builder.Services.AddScoped<
    IOrganisationRepository, OrganisationRepository>();

builder.Services.AddScoped<
    IMagazineRepository, MagazineRepository>();

builder.Services.AddHttpClient();

// =====================================================
// LAW BOT AND LOCAL BODY SERVICES
// =====================================================

builder.Services.AddScoped<LawBotService>();

builder.Services.AddScoped<
    IMunicipalCorpRepository, MunicipalCorpRepository>();

builder.Services.AddScoped<
    ILocalBodyRepository, LocalBodyRepository>();

builder.Services.AddSingleton<CsvUrlRegistryService>();

builder.Services.AddScoped<
    IAIUrlResolverService, AIUrlResolverService>();

builder.Services.AddScoped<
    IWebScraperService, WebScraperService>();

// =====================================================
// WEB SCRAPER HTTP CLIENT
// =====================================================

builder.Services.AddHttpClient("scraper", client =>
{
    client.DefaultRequestHeaders.Add(
        "User-Agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
        "AppleWebKit/537.36 (KHTML, like Gecko) " +
        "Chrome/124.0.0.0 Safari/537.36");

    client.DefaultRequestHeaders.Add(
        "Accept",
        "text/html,application/xhtml+xml,application/xml;" +
        "q=0.9,*/*;q=0.8");

    client.DefaultRequestHeaders.Add(
        "Accept-Language",
        "en-US,en;q=0.9,ta;q=0.8");

    client.DefaultRequestHeaders.Add(
        "Upgrade-Insecure-Requests",
        "1");

    client.Timeout = TimeSpan.FromSeconds(55);
})
.ConfigurePrimaryHttpMessageHandler(
    () => new HttpClientHandler
    {
        AutomaticDecompression =
            System.Net.DecompressionMethods.GZip
            | System.Net.DecompressionMethods.Deflate
            | System.Net.DecompressionMethods.Brotli,

        UseCookies = true,

        CookieContainer =
            new System.Net.CookieContainer(),

        AllowAutoRedirect = true,

        MaxAutomaticRedirections = 5,

        ServerCertificateCustomValidationCallback =
            HttpClientHandler
                .DangerousAcceptAnyServerCertificateValidator
    });

// =====================================================
// REGISTER APPLICATION SERVICES
// =====================================================

builder.Services.AddSingleton(
    new JwtService(
        jwtSettings["SecretKey"]!,
        jwtSettings["Issuer"]!,
        jwtSettings["Audience"]!,
        int.Parse(jwtSettings["ExpiryMinutes"]!)
    ));

builder.Services.AddSingleton<PasswordService>();

builder.Services.AddSingleton(
    sp => new FileStorageService(uploadPath));

builder.Services.AddScoped<EmailService>();

builder.Services.AddSingleton<EmailTemplateService>();

// Razorpay Service
builder.Services.AddScoped<
    IRazorpayService, RazorpayService>();

// =====================================================
// JWT AUTHENTICATION
// =====================================================

var key = Encoding.ASCII.GetBytes(
    jwtSettings["SecretKey"]!);

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;

    options.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})

// =====================================================
// EXISTING NORMAL LOGIN JWT
// =====================================================

.AddJwtBearer(
    JwtBearerDefaults.AuthenticationScheme,
    options =>
    {
        options.RequireHttpsMetadata = false;

        options.SaveToken = true;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,

                IssuerSigningKey =
                    new SymmetricSecurityKey(key),

                ValidateIssuer = true,

                ValidIssuer =
                    jwtSettings["Issuer"],

                ValidateAudience = true,

                ValidAudience =
                    jwtSettings["Audience"],

                ValidateLifetime = true,

                ClockSkew = TimeSpan.Zero
            };
    })

// =====================================================
// NEW MEMBERSHIP PAYMENT JWT
// =====================================================

.AddJwtBearer(
    "MembershipPayment",
    options =>
    {
        options.RequireHttpsMetadata = false;

        options.SaveToken = false;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,

                IssuerSigningKey =
                    new SymmetricSecurityKey(key),

                ValidateIssuer = true,

                ValidIssuer =
                    jwtSettings["Issuer"],

                ValidateAudience = true,

                ValidAudience =
                    jwtSettings["Audience"] + ".payment",

                ValidateLifetime = true,

                ClockSkew = TimeSpan.Zero
            };

        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = context =>
            {
                var tokenType = context.Principal?
                    .FindFirst("TokenType")?.Value;

                if (tokenType != "MembershipPayment")
                {
                    context.Fail(
                        "Invalid membership payment token.");
                }

                return Task.CompletedTask;
            }
        };
    });

// =====================================================
// AUTHORIZATION POLICIES
// =====================================================

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("ManagePodcasts", policy => policy
        .RequireAuthenticatedUser()
        .RequireClaim("RoleId", "1"));

    options.AddPolicy("ChatAndLawBot", policy => policy
        .RequireAuthenticatedUser()
        .RequireClaim("RoleId", "1", "2"));

    // Membership payment endpoints can accept either
    // a normal login JWT or a payment-only JWT.

    options.AddPolicy(
        "MembershipPaymentPolicy",
        policy =>
        {
            policy.AddAuthenticationSchemes(
                JwtBearerDefaults.AuthenticationScheme,
                "MembershipPayment");

            policy.RequireAuthenticatedUser();

            // Only Member, Others and Student.
            // Admin RoleId 1 is excluded.

            policy.RequireClaim(
                "RoleId",
                "2",
                "5",
                "6", "7");

            policy.RequireClaim("MemberId");
        });
});

// =====================================================
// CORS CONFIGURATION
// =====================================================

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

// =====================================================
// BUILD APPLICATION
// =====================================================

var app = builder.Build();

// =====================================================
// SWAGGER MIDDLEWARE
// =====================================================

if (app.Environment.IsDevelopment()
    || app.Environment.IsProduction())
{
    app.UseSwagger();

    app.UseSwaggerUI();
}

// app.UseHttpsRedirection();

// =====================================================
// MIDDLEWARE
// =====================================================

app.UseCors("AllowAll");

app.UseMiddleware<GlobalExceptionMiddleware>();

// =====================================================
// ENSURE UPLOAD DIRECTORY EXISTS
// =====================================================

var uploadsPath = Path.Combine(
    Directory.GetCurrentDirectory(),
    uploadPath);

if (!Directory.Exists(uploadsPath))
{
    Directory.CreateDirectory(uploadsPath);
}

// =====================================================
// STATIC FILES
// =====================================================

// Circular downloads require an authenticated audience check, even for old URLs.
app.Use(async (context, next) =>
{
    var path = context.Request.Path.Value?.Replace('\\', '/');
    if (path?.Contains("/Uploads/Circular-", StringComparison.OrdinalIgnoreCase) == true ||
        path?.Contains("/Uploads/GOCircular-", StringComparison.OrdinalIgnoreCase) == true)
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }
    await next();
});

app.UseStaticFiles();

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider =
        new PhysicalFileProvider(uploadsPath),

    RequestPath = "/Uploads"
});

// =====================================================
// AUTHENTICATION AND AUTHORIZATION
// =====================================================

app.UseAuthentication();

app.UseAuthorization();

// =====================================================
// MAP CONTROLLERS
// =====================================================

app.MapControllers();

// =====================================================
// RUN APPLICATION
// =====================================================

app.Run();