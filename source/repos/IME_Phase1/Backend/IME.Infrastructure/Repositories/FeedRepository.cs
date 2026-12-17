using IME.Core.DTOs;
using IME.Core.Interfaces;
using IME.Infrastructure.Data;
using IME.Infrastructure.Data.constants;

namespace IME.Infrastructure.Repositories;

public class FeedRepository : IFeedRepository
{
    private readonly DatabaseContext _dbContext;

    public FeedRepository(DatabaseContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<FeedResponseDTO> GetFeedAsync(int pageNumber, int pageSize, int? viewerUserId = null)
    {
        var items = new List<FeedItemDTO>();

        using var connection = await _dbContext.CreateOpenConnectionAsync();

        // ── Step 1: Get paged feed ────────────────────────────────
        var spName = SPNames.SP_GETFEED;
        using (var command = _dbContext.CreateStoredProcCommand(spName, connection))
        {
            command.Parameters.AddWithValue("@PageNumber", pageNumber);
            command.Parameters.AddWithValue("@PageSize", pageSize);
            command.Parameters.AddWithValue("@ViewerUserId", (object?)viewerUserId ?? DBNull.Value);

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                items.Add(MapFeedItem(reader));
            }
        }

        // ── Step 2: Bulk-fetch media for Post-type items ──────────
        var postIds = items
            .Where(i => i.Type == "Post" && i.HasImage)
            .Select(i => i.Id)
            .ToList();

        if (postIds.Count > 0)
        {
            var SpName = SPNames.SP_GETPOSTMEDIA;
            var postIdsCsv = string.Join(",", postIds);
            using var mediaCmd = _dbContext.CreateStoredProcCommand(SpName, connection);
            mediaCmd.Parameters.AddWithValue("@PostIds", postIdsCsv);

            var mediaMap = new Dictionary<int, List<FeedMediaDTO>>();
            using var mediaReader = await mediaCmd.ExecuteReaderAsync();
            while (await mediaReader.ReadAsync())
            {
                var postId = mediaReader.GetInt32(mediaReader.GetOrdinal("PostId"));
                if (!mediaMap.ContainsKey(postId))
                    mediaMap[postId] = new List<FeedMediaDTO>();

                mediaMap[postId].Add(new FeedMediaDTO
                {
                    MediaId = mediaReader.GetInt32(mediaReader.GetOrdinal("MediaId")),
                    FilePath = mediaReader.GetString(mediaReader.GetOrdinal("FilePath")),
                    MediaType = mediaReader.GetString(mediaReader.GetOrdinal("MediaType")),
                    SortOrder = mediaReader.GetInt32(mediaReader.GetOrdinal("SortOrder")),
                });
            }

            foreach (var item in items.Where(i => i.Type == "Post"))
            {
                if (mediaMap.TryGetValue(item.Id, out var media))
                    item.MediaItems = media;
            }
        }

        // ── Step 3: Bulk-fetch like/comment counts for Post-type items ──
        await AttachInteractionCountsAsync(connection, items, viewerUserId);

        return new FeedResponseDTO
        {
            Items = items,
            PageNumber = pageNumber,
            PageSize = pageSize,
            HasMore = items.Count == pageSize,
        };
    }

    public async Task<FeedResponseDTO> GetMemberFeedAsync(int memberId, int pageNumber, int pageSize, int? viewerId = null)
    {
        var items = new List<FeedItemDTO>();
        var spName = SPNames.SP_GETMEMBERFEED;

        using var connection = await _dbContext.CreateOpenConnectionAsync();

        using (var command = _dbContext.CreateStoredProcCommand(spName, connection))
        {
            command.Parameters.AddWithValue("@MemberId", memberId);
            command.Parameters.AddWithValue("@PageNumber", pageNumber);
            command.Parameters.AddWithValue("@PageSize", pageSize);
            command.Parameters.AddWithValue("@ViewerId", (object?)viewerId ?? DBNull.Value);

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
                items.Add(MapFeedItem(reader));
        }

        var postIds = items.Where(i => i.HasImage).Select(i => i.Id).ToList();
        if (postIds.Count > 0)
        {
            var SpName = SPNames.SP_GETPOSTMEDIAS;
            var postIdsCsv = string.Join(",", postIds);
            using var mediaCmd = _dbContext.CreateStoredProcCommand(SpName, connection);
            mediaCmd.Parameters.AddWithValue("@PostIds", postIdsCsv);

            var mediaMap = new Dictionary<int, List<FeedMediaDTO>>();
            using var mediaReader = await mediaCmd.ExecuteReaderAsync();
            while (await mediaReader.ReadAsync())
            {
                var postId = mediaReader.GetInt32(mediaReader.GetOrdinal("PostId"));
                if (!mediaMap.ContainsKey(postId))
                    mediaMap[postId] = new List<FeedMediaDTO>();

                mediaMap[postId].Add(new FeedMediaDTO
                {
                    MediaId = mediaReader.GetInt32(mediaReader.GetOrdinal("MediaId")),
                    FilePath = mediaReader.GetString(mediaReader.GetOrdinal("FilePath")),
                    MediaType = mediaReader.GetString(mediaReader.GetOrdinal("MediaType")),
                    SortOrder = mediaReader.GetInt32(mediaReader.GetOrdinal("SortOrder")),
                });
            }

            foreach (var item in items)
            {
                if (mediaMap.TryGetValue(item.Id, out var media))
                    item.MediaItems = media;
            }
        }

        // ── Bulk-fetch like/comment counts for Post-type items ──────
        await AttachInteractionCountsAsync(connection, items, viewerId);

        return new FeedResponseDTO
        {
            Items = items,
            PageNumber = pageNumber,
            PageSize = pageSize,
            HasMore = items.Count == pageSize,
        };
    }

    public async Task<int> CreatePostAsync(int memberId, string? content, DateTime? postedDate = null, int clubId = 0)
    {
        var spName = SPNames.SP_CREATEPOST;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@Content", (object?)content ?? DBNull.Value);
        command.Parameters.AddWithValue("@PostedDate", (object?)(postedDate ?? DateTime.UtcNow));
        command.Parameters.AddWithValue("@ClubId", clubId);

        var result = await command.ExecuteScalarAsync();
        return Convert.ToInt32(result ?? 0);
    }

    public async Task<FeedMediaDTO> AddPostMediaAsync(int postId, string filePath, string mediaType, int sortOrder)
    {
        var spName = SPNames.SP_ADDPOSTMEDIA;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@PostId", postId);
        command.Parameters.AddWithValue("@FilePath", filePath);
        command.Parameters.AddWithValue("@MediaType", mediaType);
        command.Parameters.AddWithValue("@SortOrder", sortOrder);

        var result = await command.ExecuteScalarAsync();
        var mediaId = Convert.ToInt32(result ?? 0);

        return new FeedMediaDTO
        {
            MediaId = mediaId,
            FilePath = filePath,
            MediaType = mediaType,
            SortOrder = sortOrder,
        };
    }

    // ── New: delete a post + its media rows; returns the deleted file paths
    //         so the controller can remove the physical files from disk ──
    public async Task<(bool Success, List<string> DeletedFilePaths)> DeletePostAsync(int postId, int memberId)
    {
        var spName = SPNames.SP_DELETEPOST;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);

        command.Parameters.AddWithValue("@PostId", postId);
        command.Parameters.AddWithValue("@MemberId", memberId);

        var filePaths = new List<string>();
        bool success = false;

        using var reader = await command.ExecuteReaderAsync();

        // First result set: file paths belonging to the post (may be empty if no media)
        while (await reader.ReadAsync())
        {
            if (!reader.IsDBNull(0))
                filePaths.Add(reader.GetString(0));
        }

        // Second result set: RowsAffected / Existed status row
        if (await reader.NextResultAsync() && await reader.ReadAsync())
        {
            success = reader.GetBoolean(reader.GetOrdinal("Existed"));
        }

        return (success, filePaths);
    }
    public async Task<FeedMediaDTO?> GetMediaByIdAsync(int mediaId)
    {
        var spName = SPNames.SP_GETFEEDMEDIABYID;
        using var connection = await _dbContext.CreateOpenConnectionAsync();

        using var command = _dbContext.CreateStoredProcCommand(
            spName,
            connection
        );

        command.Parameters.AddWithValue(
            "@MediaId",
            mediaId
        );

        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return new FeedMediaDTO
            {
                MediaId = reader.GetInt32(
                    reader.GetOrdinal("MediaId")
                ),

                PostId = reader.GetInt32(
                    reader.GetOrdinal("PostId")
                ),

                FilePath = reader.IsDBNull(
                    reader.GetOrdinal("FilePath")
                )
                    ? string.Empty
                    : reader.GetString(
                        reader.GetOrdinal("FilePath")
                    ),

                MediaType = reader.IsDBNull(
                    reader.GetOrdinal("MediaType")
                )
                    ? string.Empty
                    : reader.GetString(
                        reader.GetOrdinal("MediaType")
                    ),

                SortOrder = reader.IsDBNull(
                    reader.GetOrdinal("SortOrder")
                )
                    ? 0
                    : reader.GetInt32(
                        reader.GetOrdinal("SortOrder")
                    )
            };
        }

        return null;
    }
    // ── Like / Comment ──────────────────────────────────────────────

    public async Task<LikeToggleResultDTO> ToggleLikeAsync(string itemType, int itemId, int memberId)
    {
        var spName = SPNames.SP_TOGGLELIKE;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@ItemType", itemType);
        command.Parameters.AddWithValue("@ItemId", itemId);
        command.Parameters.AddWithValue("@MemberId", memberId);

        var result = new LikeToggleResultDTO();

        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
            result.IsLikedByViewer = reader.GetBoolean(reader.GetOrdinal("IsLikedByViewer"));

        if (await reader.NextResultAsync() && await reader.ReadAsync())
            result.LikeCount = reader.GetInt32(reader.GetOrdinal("LikeCount"));

        return result;
    }

    public async Task<PostCommentDTO> AddCommentAsync(string itemType, int itemId, int memberId, string commentDetails)
    {
        var spName = SPNames.SP_ADDCOMMENT;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@ItemType", itemType);
        command.Parameters.AddWithValue("@ItemId", itemId);
        command.Parameters.AddWithValue("@MemberId", memberId);
        command.Parameters.AddWithValue("@CommentDetails", commentDetails);

        PostCommentDTO? comment = null;

        using var reader = await command.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            comment = new PostCommentDTO
            {
                InteractionId = reader.GetInt32(reader.GetOrdinal("InteractionId")),
                ItemId = reader.GetInt32(reader.GetOrdinal("ItemId")),
                ItemType = reader.GetString(reader.GetOrdinal("ItemType")),
                MemberId = reader.GetInt32(reader.GetOrdinal("MemberId")),
                MemberName = reader.IsDBNull(reader.GetOrdinal("MemberName")) ? "Member" : reader.GetString(reader.GetOrdinal("MemberName")),
                CommentDetails = reader.IsDBNull(reader.GetOrdinal("CommentDetails")) ? string.Empty : reader.GetString(reader.GetOrdinal("CommentDetails")),
                CreatedDate = DateTime.SpecifyKind(reader.GetDateTime(reader.GetOrdinal("CreatedDate")), DateTimeKind.Utc),
            };
        }

        return comment ?? throw new InvalidOperationException("Failed to create comment.");
    }

    public async Task<List<PostCommentDTO>> GetPostCommentsAsync(string itemType, int itemId)
    {
        var comments = new List<PostCommentDTO>();
        var spName = SPNames.SP_GETPOSTCOMMENTS;
        using var connection = await _dbContext.CreateOpenConnectionAsync();
        using var command = _dbContext.CreateStoredProcCommand(spName, connection);
        command.Parameters.AddWithValue("@ItemType", itemType);
        command.Parameters.AddWithValue("@ItemId", itemId);

        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            comments.Add(new PostCommentDTO
            {
                InteractionId = reader.GetInt32(reader.GetOrdinal("InteractionId")),
                ItemId = reader.GetInt32(reader.GetOrdinal("ItemId")),
                ItemType = reader.GetString(reader.GetOrdinal("ItemType")),
                MemberId = reader.GetInt32(reader.GetOrdinal("MemberId")),
                MemberName = reader.IsDBNull(reader.GetOrdinal("MemberName")) ? "Member" : reader.GetString(reader.GetOrdinal("MemberName")),
                CommentDetails = reader.IsDBNull(reader.GetOrdinal("CommentDetails")) ? string.Empty : reader.GetString(reader.GetOrdinal("CommentDetails")),
                CreatedDate = DateTime.SpecifyKind(reader.GetDateTime(reader.GetOrdinal("CreatedDate")), DateTimeKind.Utc),
            });
        }

        return comments;
    }

    // Now runs across ALL feed item types on the page (Post/Activity/News/Circular),
    // not just Posts — matches results back by the (ItemType, ItemId) pair.
    private async Task AttachInteractionCountsAsync(
        System.Data.SqlClient.SqlConnection connection,
        List<FeedItemDTO> items,
        int? viewerUserId)
    {
        if (items.Count == 0) return;

        var table = new System.Data.DataTable();
        table.Columns.Add("ItemType", typeof(string));
        table.Columns.Add("ItemId", typeof(int));
        foreach (var item in items)
            table.Rows.Add(item.Type, item.Id);
        var spName = SPNames.SP_GETPOSTINTERACTIONCOUNTS;

        using var countsCmd = _dbContext.CreateStoredProcCommand(spName, connection);

        var itemsParam = new System.Data.SqlClient.SqlParameter("@Items", System.Data.SqlDbType.Structured)
        {
            TypeName = "dbo.ItemKeyList",
            Value = table,
        };
        countsCmd.Parameters.Add(itemsParam);
        countsCmd.Parameters.AddWithValue("@ViewerId", (object?)viewerUserId ?? DBNull.Value);

        var countsMap = new Dictionary<(string Type, int Id), (int Likes, int Comments, bool Liked)>();
        using var reader = await countsCmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var type = reader.GetString(reader.GetOrdinal("ItemType"));
            var id = reader.GetInt32(reader.GetOrdinal("ItemId"));
            countsMap[(type, id)] = (
                reader.GetInt32(reader.GetOrdinal("LikeCount")),
                reader.GetInt32(reader.GetOrdinal("CommentCount")),
                reader.GetInt32(reader.GetOrdinal("IsLikedByViewer")) == 1
            );
        }

        foreach (var item in items)
        {
            if (countsMap.TryGetValue((item.Type, item.Id), out var c))
            {
                item.LikeCount = c.Likes;
                item.CommentCount = c.Comments;
                item.IsLikedByViewer = c.Liked;
            }
        }
    }

    private static FeedItemDTO MapFeedItem(System.Data.SqlClient.SqlDataReader r) => new()
    {
        Id = r.GetInt32(r.GetOrdinal("Id")),
        Type = r.GetString(r.GetOrdinal("Type")),
        MemberId = r.IsDBNull(r.GetOrdinal("MemberId")) ? null : r.GetInt32(r.GetOrdinal("MemberId")),
        MemberName = r.IsDBNull(r.GetOrdinal("MemberName")) ? "IME Admin" : r.GetString(r.GetOrdinal("MemberName")),
        Email = r.IsDBNull(r.GetOrdinal("Email")) ? null : r.GetString(r.GetOrdinal("Email")),
        Title = r.IsDBNull(r.GetOrdinal("Title")) ? string.Empty : r.GetString(r.GetOrdinal("Title")),
        Description = r.IsDBNull(r.GetOrdinal("Description")) ? null : r.GetString(r.GetOrdinal("Description")),
        HasImage = r.GetBoolean(r.GetOrdinal("HasImage")),
        ImagePath = r.IsDBNull(r.GetOrdinal("ImagePath")) ? null : r.GetString(r.GetOrdinal("ImagePath")),
        PostedDate = DateTime.SpecifyKind(
    r.GetDateTime(r.GetOrdinal("PostedDate")),
    DateTimeKind.Utc
),
        // ADD THESE TWO LINES:
        ClubId = HasColumn(r, "ClubId") && !r.IsDBNull(r.GetOrdinal("ClubId")) ? r.GetInt32(r.GetOrdinal("ClubId")) : null,
        IsSameClub = HasColumn(r, "IsSameClub") && r.GetBoolean(r.GetOrdinal("IsSameClub")),

    };
    private static bool HasColumn(System.Data.SqlClient.SqlDataReader reader, string columnName)
    {
        for (int i = 0; i < reader.FieldCount; i++)
        {
            if (reader.GetName(i).Equals(columnName, StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }
}