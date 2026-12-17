using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Infrastructure.Services;
using System.Security.Claims;

namespace IME.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = "ChatAndLawBot")]
public class ChatController : BaseApiController
{
    private readonly IChatRepository _chatRepository;

    private readonly ChatUpdates _chatUpdates;

    public ChatController(IChatRepository chatRepository, ChatUpdates chatUpdates)
    {
        _chatRepository = chatRepository;
        _chatUpdates = chatUpdates;
    }

    // ── GET /api/chat/conversations ───────────────────────────
    [HttpGet("eligible-members")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<List<int>>> EligibleMembers([FromQuery] int? memberId)
    {
        return Ok(await _chatRepository.GetEligibleMemberIdsAsync(memberId));
    }

    [HttpGet("conversations")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<ApiResponse<List<ConversationDTO>>>> GetConversations()
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0)
                return Ok(new ApiResponse<List<ConversationDTO>> { Success = false, Message = "Member not found in token." });

            var list = await _chatRepository.GetUserConversationsAsync(memberId);
            return Ok(new ApiResponse<List<ConversationDTO>> { Success = true, Data = list });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<ConversationDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/chat/conversation/{otherMemberId} ────────────
    [HttpGet("conversation/{otherMemberId:int}")]
    public async Task<ActionResult<ApiResponse<object>>> GetOrCreateConversation(int otherMemberId)
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0)
                return Ok(new ApiResponse<object> { Success = false, Message = "Member not found in token." });

            var conv = await _chatRepository.GetOrCreateConversationAsync(memberId, otherMemberId);
            if (conv == null)
                return NotFound(new ApiResponse<object> { Success = false, Message = "Could not create conversation." });

            var otherName  = conv.Member1Id == memberId ? conv.Member2Name  : conv.Member1Name;
            var otherEmail = conv.Member1Id == memberId ? conv.Member2Email : conv.Member1Email;

            return Ok(new ApiResponse<object>
            {
                Success = true,
                Data = new
                {
                    conv.ConversationId,
                    OtherMemberId   = otherMemberId,
                    OtherMemberName = otherName,
                    OtherMemberEmail= otherEmail,
                }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── GET /api/chat/conversation/{conversationId}/messages ──
    [HttpGet("conversation/{conversationId:int}/messages")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<ApiResponse<List<ChatMessageDTO>>>> GetMessages(
        int conversationId,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 50,
        [FromQuery] int? beforeMessageId = null,
        [FromQuery] int? afterMessageId = null)
    {
        try
        {
            if (conversationId <= 0 || pageNumber <= 0 || pageSize <= 0)
                return BadRequest(new ApiResponse<List<ChatMessageDTO>> { Success = false, Message = "Conversation ID, page number and page size must be positive." });
            if (beforeMessageId is <= 0 || afterMessageId is <= 0 || (beforeMessageId.HasValue && afterMessageId.HasValue))
                return BadRequest(new ApiResponse<List<ChatMessageDTO>> { Success = false, Message = "Supply at most one positive message cursor." });

            var memberId = GetCurrentMemberId();
            if (memberId <= 0)
                return Unauthorized(new ApiResponse<List<ChatMessageDTO>> { Success = false, Message = "Member not found in token." });

            var messages = await _chatRepository.GetConversationMessagesAsync(conversationId, memberId, pageNumber, pageSize, beforeMessageId, afterMessageId);
            if (messages == null)
                return NotFound(new ApiResponse<List<ChatMessageDTO>> { Success = false, Message = "Conversation not found." });

            var dtos = messages.Select(m => new ChatMessageDTO
            {
                MessageId      = m.MessageId,
                ConversationId = m.ConversationId,
                SenderId       = m.SenderId,
                SenderName     = m.SenderName,
                MessageText    = m.MessageText,
                SentDate       = m.SentDate,
                IsRead         = m.IsRead,
                IsOwn          = m.SenderId == memberId,
            }).ToList();

            return Ok(new ApiResponse<List<ChatMessageDTO>> { Success = true, Data = dtos });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<List<ChatMessageDTO>> { Success = false, Message = GenericErrorMessage });
        }
    }

    // ── POST /api/chat/conversation/{conversationId}/messages ─
    [HttpPost("conversation/{conversationId:int}/messages")]
    public async Task<ActionResult<ApiResponse<object>>> SendMessage(
        int conversationId,
        [FromBody] SendMessageDTO request)
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0)
                return Ok(new ApiResponse<object> { Success = false, Message = "Member not found in token." });

            if (string.IsNullOrWhiteSpace(request.MessageText))
                return BadRequest(new ApiResponse<object> { Success = false, Message = "Message cannot be empty." });

            DateTime? parsedDate = null;
            if (!string.IsNullOrWhiteSpace(request.SentDate) &&
                DateTime.TryParse(request.SentDate, null, System.Globalization.DateTimeStyles.RoundtripKind, out var pd))
                parsedDate = pd;

            var (messageId, sentDate, recipientId) = await _chatRepository.SendMessageAsync(conversationId, memberId, request.MessageText, parsedDate);
            if (messageId <= 0) return NotFound();
            _chatUpdates.Notify(memberId);
            if (recipientId.HasValue) _chatUpdates.Notify(recipientId.Value);
            return Ok(new ApiResponse<object>
            {
                Success = true,
                Data    = new { MessageId = messageId, SentDate = sentDate }
            });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("unread-count")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<ApiResponse<int>>> GetUnreadCount()
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0) return Unauthorized();

            var count = await _chatRepository.GetUnreadCountAsync(memberId);
            return Ok(new ApiResponse<int> { Success = true, Data = count });
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<int> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpPost("conversation/{conversationId:int}/read")]
    public async Task<IActionResult> MarkRead(int conversationId, [FromBody] int throughMessageId)
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0) return Unauthorized();
            if (throughMessageId <= 0) return BadRequest();

            if (await _chatRepository.MarkReadAsync(conversationId, memberId, throughMessageId))
                _chatUpdates.Notify(memberId);
            return NoContent();
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    [HttpGet("updates")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> WaitForUpdate(CancellationToken cancellationToken)
    {
        try
        {
            var memberId = GetCurrentMemberId();
            if (memberId <= 0) return Unauthorized();

            var changed = await _chatUpdates.WaitAsync(memberId, cancellationToken);
            return changed ? Ok() : NoContent();
        }
        catch (OperationCanceledException)
        {
            return NoContent();
        }
        catch (Exception ex)
        {
            LogException(ex);
            return StatusCode(500, new ApiResponse<object> { Success = false, Message = GenericErrorMessage });
        }
    }

    private int GetCurrentMemberId()
    {
        var claim = User.FindFirst("MemberId")?.Value;
        return int.TryParse(claim, out var id) ? id : 0;
    }
}
