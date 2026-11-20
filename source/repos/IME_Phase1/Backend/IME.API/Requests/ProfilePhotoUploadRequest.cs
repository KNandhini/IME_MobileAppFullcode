using Microsoft.AspNetCore.Http;

namespace IME.API.Requests
{
    public class ProfilePhotoUploadRequest
    {
        public IFormFile? File { get; set; }
        public int MemberId { get; set; }
    }
}