using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Infrastructure.Data;
using IME.Infrastructure.Data.constants;
using System.Data;

namespace IME.Infrastructure.Repositories;

public class PaymentRepository : IPaymentRepository
{
    private readonly DatabaseContext _dbContext;

    public PaymentRepository(DatabaseContext dbContext)
    {
        _dbContext = dbContext;
    }

    // NEW: sets IsActive from today's India date, so a scheduled fee
    // becomes the active fee on its effective date (see sp_RefreshMembershipFeeStatus).
    private async Task RefreshFeeStatusAsync()
    {
        var spName = SPNames.SP_REFRESHMEMBERSHIPFEESTATUS;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        await command.ExecuteNonQueryAsync();
    }

    // CHANGED: refreshes fee status first, then reads the active fee for the role.
    public async Task<MembershipFeeDTO?> GetCurrentFeeAsync(int roleId)
    {
        var spName = SPNames.SP_GETCURRENTMEMBERSHIPFEE;
        await RefreshFeeStatusAsync();

        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@RoleId", roleId);
        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return new MembershipFeeDTO
            {
                FeeId = reader.GetInt32(reader.GetOrdinal("FeeId")),
                RoleId = reader.GetInt32(reader.GetOrdinal("RoleId")),
                RoleName = reader.GetString(reader.GetOrdinal("RoleName")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                EffectiveFrom = reader.GetDateTime(reader.GetOrdinal("EffectiveFrom")),
                IsActive = reader.GetBoolean(reader.GetOrdinal("IsActive"))
            };
        }
        return null;
    }

    // CHANGED: refreshes fee status first, then returns the active fee for each category.
    public async Task<List<MembershipFeeDTO>> GetAllCurrentFeesAsync()
    {
        await RefreshFeeStatusAsync();

        var fees = new List<MembershipFeeDTO>();
        var spName = SPNames.SP_GETALLCURRENTMEMBERSHIPFEES;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        using var reader = await command.ExecuteReaderAsync();

        while (await reader.ReadAsync())
        {
            fees.Add(new MembershipFeeDTO
            {
                FeeId = reader.GetInt32(reader.GetOrdinal("FeeId")),
                RoleId = reader.GetInt32(reader.GetOrdinal("RoleId")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                RoleName = reader.IsDBNull(reader.GetOrdinal("RoleName")) ? string.Empty
                : reader.GetString(reader.GetOrdinal("RoleName")),

                EffectiveFrom = reader.GetDateTime(reader.GetOrdinal("EffectiveFrom")),
                IsActive = reader.GetBoolean(reader.GetOrdinal("IsActive"))
            });
        }
        return fees;
    }

    public async Task<MembershipFeeDTO?> GetLatestFeeAsync()
    {
        var spName = SPNames.SP_GETLATESTMEMBERSHIPFEE;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return new MembershipFeeDTO
            {
                FeeId = reader.GetInt32(reader.GetOrdinal("FeeId")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                EffectiveFrom = reader.GetDateTime(reader.GetOrdinal("EffectiveFrom")),
                IsActive = reader.GetBoolean(reader.GetOrdinal("IsActive"))
            };
        }
        return null;
    }

    // CHANGED: EffectiveFrom is sent as a SQL date (no time part).
    public async Task<(int feeId, string message)> SetFeeAsync(int roleId, decimal amount, DateTime effectiveFrom, int createdBy)
    {
        var spName = SPNames.SP_CREATEMEMBERSHIPFEE;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@RoleId", roleId);

        var amountParameter = command.Parameters.Add("@Amount", SqlDbType.Decimal);
        amountParameter.Precision = 10;
        amountParameter.Scale = 2;
        amountParameter.Value = amount;

        command.Parameters.Add("@EffectiveFrom", SqlDbType.Date).Value = effectiveFrom.Date;
        command.Parameters.AddWithValue("@CreatedBy", createdBy);

        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return (
                Convert.ToInt32(reader.GetValue(reader.GetOrdinal("FeeId"))),
                reader.GetString(reader.GetOrdinal("Message"))
            );
        }
        return (0, "Failed to set fee");
    }

    public async Task<int> CreatePaymentAsync(int memberId, int feeId, decimal amount, string paymentMode, string transactionRef, string status)
    {
        var spName = SPNames.SP_CREATEMEMBERSHIPPAYMENT;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@FeeId", feeId);
        command.Parameters.AddWithValue("@Amount", amount);
        command.Parameters.AddWithValue("@PaymentMode", paymentMode);
        command.Parameters.AddWithValue("@TransactionReference", transactionRef);
        command.Parameters.AddWithValue("@Status", status);

        var result = await command.ExecuteScalarAsync();
        return Convert.ToInt32(result ?? 0);
    }

    public async Task<bool> UpdateMemberStatusAsync(int memberId, string status)
    {
        var spName = SPNames.SP_UPDATEMEMBERSTATUSS;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@Status", status);

        var rows = await command.ExecuteScalarAsync();
        return rows != null && rows != DBNull.Value && Convert.ToInt32(rows) > 0;
    }

    public async Task<List<PaymentHistoryDTO>> GetPaymentHistoryAsync(int memberId)
    {
        var payments = new List<PaymentHistoryDTO>();
        var spName = SPNames.SP_GETMEMBERPAYMENTHISTORY;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@MemberId", memberId);

        using var reader = await command.ExecuteReaderAsync();

        while (await reader.ReadAsync())
        {
            payments.Add(new PaymentHistoryDTO
            {
                PaymentId = reader.GetInt32(reader.GetOrdinal("PaymentId")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                PaymentDate = reader.GetDateTime(reader.GetOrdinal("PaymentDate")),
                PaymentMode = reader.IsDBNull(reader.GetOrdinal("PaymentMode")) ? null : reader.GetString(reader.GetOrdinal("PaymentMode")),
                TransactionReference = reader.IsDBNull(reader.GetOrdinal("TransactionReference")) ? null : reader.GetString(reader.GetOrdinal("TransactionReference")),
                Status = reader.GetString(reader.GetOrdinal("Status")),
                EffectiveFrom = reader.IsDBNull(reader.GetOrdinal("EffectiveFrom")) ? null : reader.GetDateTime(reader.GetOrdinal("EffectiveFrom")),
                EffectiveTo = reader.IsDBNull(reader.GetOrdinal("EffectiveTo")) ? null : reader.GetDateTime(reader.GetOrdinal("EffectiveTo"))
            });
        }
        return payments;
    }

    public async Task<List<PaymentAllDTO>> GetAllPaymentsAsync(int pageNumber, int pageSize)
    {
        var payments = new List<PaymentAllDTO>();
        var spName = SPNames.SP_GETALLPAYMENTS;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@PageNumber", pageNumber);
        command.Parameters.AddWithValue("@PageSize", pageSize);

        using var reader = await command.ExecuteReaderAsync();

        while (await reader.ReadAsync())
        {
            payments.Add(new PaymentAllDTO
            {
                PaymentId = reader.GetInt32(reader.GetOrdinal("PaymentId")),
                MemberName = reader.GetString(reader.GetOrdinal("MemberName")),
                DesignationName = reader.IsDBNull(reader.GetOrdinal("DesignationName")) ? null : reader.GetString(reader.GetOrdinal("DesignationName")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                PaymentDate = reader.GetDateTime(reader.GetOrdinal("PaymentDate")),
                PaymentMode = reader.IsDBNull(reader.GetOrdinal("PaymentMode")) ? null : reader.GetString(reader.GetOrdinal("PaymentMode")),
                TransactionReference = reader.IsDBNull(reader.GetOrdinal("TransactionReference")) ? null : reader.GetString(reader.GetOrdinal("TransactionReference")),
                Status = reader.GetString(reader.GetOrdinal("Status"))
            });
        }
        return payments;
    }

    public async Task<(bool success, string email, string fullName, string error)> CompleteRegistrationPaymentAsync(
        int memberId, int userId, int feeId, decimal amount, string paymentMode, string transactionRef)
    {
        var spName = SPNames.SP_COMPLETEREGISTRATIONPAYMENT;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@UserId", userId);
        command.Parameters.AddWithValue("@FeeId", feeId);
        command.Parameters.AddWithValue("@Amount", amount);
        command.Parameters.AddWithValue("@PaymentMode", paymentMode);
        command.Parameters.AddWithValue("@TransactionReference", transactionRef);

        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            var email = reader.IsDBNull(reader.GetOrdinal("Email")) ? string.Empty : reader.GetString(reader.GetOrdinal("Email"));
            var fullName = reader.IsDBNull(reader.GetOrdinal("FullName")) ? string.Empty : reader.GetString(reader.GetOrdinal("FullName"));
            var error = reader.IsDBNull(reader.GetOrdinal("ErrorMessage")) ? string.Empty : reader.GetString(reader.GetOrdinal("ErrorMessage"));
            return (!string.IsNullOrEmpty(email), email, fullName, error);
        }
        return (false, string.Empty, string.Empty, "No result returned");
    }
    public async Task<List<PaymentReportRowDTO>> GetPaymentReportByClubAsync(int clubId, DateTime startDate, DateTime endDate)
    {
        var rows = new List<PaymentReportRowDTO>();
        var spName = SPNames.SP_GETPAYMENTREPORTBYCLUB;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.CommandTimeout = 300;
        command.Parameters.AddWithValue("@ClubId", clubId);
        command.Parameters.AddWithValue("@StartDate", startDate.Date);
        command.Parameters.AddWithValue("@EndDate", endDate.Date);
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            rows.Add(new PaymentReportRowDTO
            {
                SNo = Convert.ToInt32(reader["SNo"]),
                MemberId = reader.GetInt32(reader.GetOrdinal("MemberId")),
                Name = reader.GetString(reader.GetOrdinal("Name")),
                JoiningDate = reader.IsDBNull(reader.GetOrdinal("JoiningDate"))
                                    ? null
                                    : reader.GetDateTime(reader.GetOrdinal("JoiningDate")),
                PaymentAmount = reader.GetDecimal(reader.GetOrdinal("PaymentAmount")),
                PaymentId = reader.IsDBNull(reader.GetOrdinal("PaymentId"))
                    ? null
                    : reader.GetString(reader.GetOrdinal("PaymentId")),
                PaymentDate = reader.GetDateTime(reader.GetOrdinal("PaymentDate")),
                ClubName = reader.IsDBNull(reader.GetOrdinal("ClubName"))
                    ? string.Empty
                    : reader.GetString(reader.GetOrdinal("ClubName")),
            });
        }
        return rows;
    }
    public async Task<List<MemberMembershipPaymentRowDTO>> GetMemberMembershipPaymentHistoryAsync(int memberId)
    {
        var rows = new List<MemberMembershipPaymentRowDTO>();
        var spName = SPNames.SP_GETMEMBERMEMBERSHIPPAYMENTHISTORY;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@MemberId", memberId);
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            rows.Add(new MemberMembershipPaymentRowDTO
            {
                SNo = Convert.ToInt32(reader["SNo"]),
                ClubName = reader.IsDBNull(reader.GetOrdinal("ClubName")) ? string.Empty : reader.GetString(reader.GetOrdinal("ClubName")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                PaymentDate = reader.GetDateTime(reader.GetOrdinal("PaymentDate")),
                PaymentId = reader.IsDBNull(reader.GetOrdinal("PaymentId")) ? null : reader.GetString(reader.GetOrdinal("PaymentId")),
                PaymentMode = reader.IsDBNull(reader.GetOrdinal("PaymentMode")) ? null : reader.GetString(reader.GetOrdinal("PaymentMode")),
                PaymentStatus = reader.IsDBNull(reader.GetOrdinal("PaymentStatus")) ? null : reader.GetString(reader.GetOrdinal("PaymentStatus")),
                MemberName = reader.IsDBNull(reader.GetOrdinal("MemberName")) ? null : reader.GetString(reader.GetOrdinal("MemberName")),
                MembershipNumber = reader.IsDBNull(reader.GetOrdinal("MembershipNumber")) ? null : reader.GetString(reader.GetOrdinal("MembershipNumber")),
                MembershipStatus = reader.IsDBNull(reader.GetOrdinal("MembershipStatus")) ? null : reader.GetString(reader.GetOrdinal("MembershipStatus")),
            });
        }
        return rows;
    }

    public async Task<List<MemberFundraisePaymentRowDTO>> GetMemberFundraisePaymentHistoryAsync(int memberId)
    {
        var rows = new List<MemberFundraisePaymentRowDTO>();
        var spName = SPNames.SP_GETMEMBERFUNDRAISEPAYMENTHISTORY;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@MemberId", memberId);
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            rows.Add(new MemberFundraisePaymentRowDTO
            {
                SNo = Convert.ToInt32(reader["SNo"]),
                FundName = reader.IsDBNull(reader.GetOrdinal("FundName")) ? string.Empty : reader.GetString(reader.GetOrdinal("FundName")),
                Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                PaymentDate = reader.GetDateTime(reader.GetOrdinal("PaymentDate")),
                PaymentId = reader.IsDBNull(reader.GetOrdinal("PaymentId")) ? null : reader.GetString(reader.GetOrdinal("PaymentId")),
            });
        }
        return rows;
    }

    // Razorpay integration
    public async Task<int> SaveRazorpayOrderAsync(RazorpayOrderDTO order)
    {
        var spName = SPNames.SP_SAVERAZORPAYORDER;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@MemberId", order.MemberId);
        command.Parameters.AddWithValue("@UserId", order.UserId);
        command.Parameters.AddWithValue("@RoleId", order.RoleId);
        command.Parameters.AddWithValue("@FeeId", order.FeeId);
        command.Parameters.AddWithValue("@RazorpayOrderId", order.RazorpayOrderId);
        command.Parameters.AddWithValue("@Amount", order.Amount);
        command.Parameters.AddWithValue("@AmountInPaise", order.AmountInPaise);
        var result = await command.ExecuteScalarAsync();
        return Convert.ToInt32(result ?? 0);
    }

    public async Task<RazorpayOrderDTO?> GetRazorpayOrderAsync(string razorpayOrderId, int userId)
    {
        var spName = SPNames.SP_GETRAZORPAYORDER;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@RazorpayOrderId", razorpayOrderId);
        command.Parameters.AddWithValue("@UserId", userId);
        using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) return null;

        return new RazorpayOrderDTO
        {
            Id = Convert.ToInt32(reader["Id"]),
            MemberId = Convert.ToInt32(reader["MemberId"]),
            UserId = Convert.ToInt32(reader["UserId"]),
            RoleId = Convert.ToInt32(reader["RoleId"]),
            FeeId = Convert.ToInt32(reader["FeeId"]),
            RazorpayOrderId = Convert.ToString(reader["RazorpayOrderId"]) ?? string.Empty,
            RazorpayPaymentId = reader["RazorpayPaymentId"] == DBNull.Value ? null : Convert.ToString(reader["RazorpayPaymentId"]),
            Amount = Convert.ToDecimal(reader["Amount"]),
            AmountInPaise = Convert.ToInt64(reader["AmountInPaise"]),
            Currency = Convert.ToString(reader["Currency"]) ?? string.Empty,
            Status = Convert.ToString(reader["Status"]) ?? string.Empty,
            PaymentDate = reader["PaymentDate"] == DBNull.Value ? null : Convert.ToDateTime(reader["PaymentDate"]),
            CreatedDate = Convert.ToDateTime(reader["CreatedDate"]),
            UpdatedDate = reader["UpdatedDate"] == DBNull.Value ? null : Convert.ToDateTime(reader["UpdatedDate"])
        };
    }

    // Call only after server-side signature and captured-payment verification.
    public async Task<RazorpayPaymentResultDTO> CompleteRazorpayPaymentAsync(
    string razorpayOrderId,
    string razorpayPaymentId,
    int userId,
    long verifiedAmountInPaise,
    RazorpayCapturedPaymentDTO? payment = null)
    {
        // Validate server-fetched Razorpay payment
        if (payment == null ||
            !string.Equals(
                payment.PaymentId,
                razorpayPaymentId,
                StringComparison.Ordinal) ||
            !string.Equals(
                payment.OrderId,
                razorpayOrderId,
                StringComparison.Ordinal) ||
            !string.Equals(
                payment.Status,
                "captured",
                StringComparison.OrdinalIgnoreCase) ||
            payment.Captured != true ||
            payment.AmountRefunded != 0 ||
            !string.Equals(
                payment.Currency,
                "INR",
                StringComparison.OrdinalIgnoreCase) ||
            verifiedAmountInPaise <= 0)
        {
            return new RazorpayPaymentResultDTO
            {
                Success = false,
                Message = "Captured payment verification incomplete or mismatched."
            };
        }

        // Validate normal payment amount
        bool isExactAmount =
            payment.Amount == verifiedAmountInPaise;

        // Validate payment including customer-paid charges
        bool isAmountWithCharges =
            payment.Amount > verifiedAmountInPaise &&
            payment.Fee.HasValue &&
            payment.Fee.Value > 0 &&
            payment.Amount - verifiedAmountInPaise == payment.Fee.Value;

        // Reject invalid payment amount
        if (!isExactAmount && !isAmountWithCharges)
        {
            return new RazorpayPaymentResultDTO
            {
                Success = false,
                Message = "Payment amount mismatch."
            };
        }

        using var connection =
            await _dbContext.CreateOpenConnectionAsync();
        var spName = SPNames.SP_COMPLETERAZORPAYPAYMENT;
        using var command =
            _dbContext.CreateStoredProcCommand(
                spName,
                connection);

        // Existing parameters
        command.Parameters.AddWithValue(
            "@RazorpayOrderId",
            razorpayOrderId);

        command.Parameters.AddWithValue(
            "@RazorpayPaymentId",
            razorpayPaymentId);

        command.Parameters.AddWithValue(
            "@UserId",
            userId);

        command.Parameters.AddWithValue(
            "@VerifiedAmountInPaise",
            verifiedAmountInPaise);

        // Additional payment details
        command.Parameters.Add(
            "@PaidAmountInPaise",
            SqlDbType.BigInt).Value = payment.Amount;

        var feeParameter = command.Parameters.Add(
            "@RazorpayFee",
            SqlDbType.Decimal);

        feeParameter.Precision = 10;
        feeParameter.Scale = 2;
        feeParameter.Value =
            (object?)payment.RazorpayFee ?? DBNull.Value;

        var gstParameter = command.Parameters.Add(
            "@GST",
            SqlDbType.Decimal);

        gstParameter.Precision = 10;
        gstParameter.Scale = 2;
        gstParameter.Value =
            (object?)payment.GST ?? DBNull.Value;

        command.Parameters.Add(
            "@PaymentMethod",
            SqlDbType.NVarChar,
            50).Value =
            (object?)payment.Method ?? DBNull.Value;

        command.Parameters.Add(
            "@BankRRN",
            SqlDbType.NVarChar,
            100).Value =
            (object?)payment.BankRRN ?? DBNull.Value;

        command.Parameters.Add(
            "@RazorpayStatus",
            SqlDbType.NVarChar,
            50).Value = payment.Status;

        command.Parameters.Add(
            "@FeeBearer",
            SqlDbType.NVarChar,
            50).Value =
            (object?)payment.FeeBearer ?? DBNull.Value;

        command.Parameters.Add(
            "@RazorpayCreatedDate",
            SqlDbType.DateTime2).Value =
            (object?)payment.RazorpayCreatedDate ?? DBNull.Value;

        command.Parameters.Add(
            "@AmountRefunded",
            SqlDbType.BigInt).Value =
            payment.AmountRefunded.Value;

        // Execute stored procedure
        using var reader =
            await command.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
        {
            return new RazorpayPaymentResultDTO
            {
                Success = false,
                Message = "No payment result returned."
            };
        }

        return new RazorpayPaymentResultDTO
        {
            Success =
                Convert.ToBoolean(reader["Success"]),

            Message =
                Convert.ToString(reader["Message"])
                ?? string.Empty,

            PaymentId =
                reader["PaymentId"] == DBNull.Value
                    ? null
                    : Convert.ToInt32(reader["PaymentId"]),

            MembershipNumber = reader["MembershipNumber"] as string,

            MemberId =
                reader["MemberId"] == DBNull.Value
                    ? null
                    : Convert.ToInt32(reader["MemberId"]),

            UserId =
                reader["UserId"] == DBNull.Value
                    ? null
                    : Convert.ToInt32(reader["UserId"]),

            Email =
                reader["Email"] == DBNull.Value
                    ? null
                    : Convert.ToString(reader["Email"]),

            FullName =
                reader["FullName"] == DBNull.Value
                    ? null
                    : Convert.ToString(reader["FullName"]),

            Amount =
                reader["Amount"] == DBNull.Value
                    ? null
                    : Convert.ToDecimal(reader["Amount"]),

            RazorpayOrderId =
                reader["RazorpayOrderId"] == DBNull.Value
                    ? null
                    : Convert.ToString(reader["RazorpayOrderId"]),

            RazorpayPaymentId =
                reader["RazorpayPaymentId"] == DBNull.Value
                    ? null
                    : Convert.ToString(reader["RazorpayPaymentId"]),

            AlreadyProcessed =
                Convert.ToBoolean(reader["AlreadyProcessed"])
        };
    }
}