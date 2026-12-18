using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace IME.Infrastructure.Data.constants
{
    public static class SPNames
    {
        public const string SP_GETALLACHIEVEEMENTS = "sp_GetAllAchievements";
        public const string SP_GETACHIEVEMENTBYID = "sp_GetAchievementById";
        public const string SP_CREATEACHIEVEMENT = "sp_CreateAchievement";
        public const string SP_UPDATEACHIEVEMENT = "sp_UpdateAchievement";
        public const string SP_DELETEACHIEVEMENT = "sp_deleteachievement";
        public const string SP_GETACHIEVEMENTATTACHMENTS = "sp_GetAchievementAttachments";
        public const string SP_ADDACHIEVEMENTATTACHMENT = "sp_AddAchievementAttachment";
        public const string SP_DELETEACHIEVEMENTATTACHMENT = "sp_DeleteAchievementAttachment";

        public const string SP_GETALLACTIVITIES ="sp_GetAllActivities";
        public const string SP_GETACTIVITYBYID ="sp_GetActivityById";
        public const string SP_GETALLACTIVITIESDETAIL = "sp_GetAllActivities";
        public const string SP_CREATEACTIVITY = "sp_CreateActivity";
        public const string SP_UPDATEACTIVITY = "sp_UpdateActivity";
        public const string SP_DELETEACTIVITY = "sp_DeleteActivity";
        public const string SP_GETACTIVITYATTACHMENTS = "sp_GetActivityAttachments";
        public const string SP_ADDACTIVITYATTACHMENT = "sp_AddActivityAttachment";
        public const string SP_DELETEACTIVITYATTACHMENT = "sp_DeleteActivityAttachment";

        public const string SP_GETUSERBYEMAIL = "sp_GetUserByEmail";
        public const string SP_USERLOGIN = "sp_UserLogin";
        public const string SP_CREATEUSER = "sp_CreateUser";
        public const string SP_VALIDATEUSERFORPASSWORDRESET = "sp_ValidateUserForPasswordReset";
        public const string SP_RESETPASSWORD = "sp_ResetPassword";

        public const string SP_GETELIGIBLECHATMEMBERIDS = "sp_GetEligibleChatMemberIds";
        public const string SP_GETUNREADCHATCOUNT = "sp_GetUnreadChatCount";
        public const string SP_MARKCHATMESSAGESREAD = "sp_MarkChatMessagesRead";
        public const string SP_GETORCREATECONVERSATION = "sp_GetOrCreateConversation";
        public const string SP_GETCONVERSATIONMESSAGES = "sp_GetConversationMessages";
        public const string SP_SENDCHATMESSAGE = "sp_SendChatMessage";
        public const string SP_GETUSERCONVERSATIONS = "sp_GetUserConversations";


        public const string SP_GETALLCIRCULARS = "sp_GetAllCirculars";
        public const string SP_GETCIRCULARBYID = "sp_GetCircularById";
        public const string SP_CREATECIRCULAR = "sp_CreateCircular";
        public const string SP_UPDATECIRCULAR = "sp_UpdateCircular";
        public const string SP_DELETECIRCULAR = "sp_DeleteCircular";
        public const string SP_GETCIRCULARATTACHMENTS = "sp_GetCircularAttachments";
        public const string SP_ADDCIRCULARATTACHMENT = "sp_AddCircularAttachment";
        public const string SP_DELETECIRCULARATTACHMENT = "sp_DeleteCircularAttachment";

        public const string SP_GETALLCLUBS = "sp_GetAllClubs";
        public const string SP_GETCLUBBYID = "sp_GetClubById";
        public const string SP_GETCLUBSBYDISTRICT = "sp_GetClubsByDistrict";
        public const string SP_CREATECLUB = "sp_CreateClub";
        public const string SP_UPDATECLUB = "sp_UpdateClub";
        public const string SP_DELETECLUB = "sp_DeleteClub";
        public const string SP_UPDATECLUBLOGO = "sp_UpdateClubLogo";
        public const string SP_GETNEXTCLUBCODE = "sp_GetNextClubCode";
        public const string SP_GETCOUNTRIES = "sp_GetCountries";
        public const string SP_GETSTATESBYCOUNTRY = "sp_GetStatesByCountry";
        public const string SP_UPDATEADMINMEMBERCLUB = "sp_UpdateAdminMemberClub";

        public const string SP_GETFEED = "sp_GetFeed";
        public const string SP_GETPOSTMEDIA = "sp_GetPostMedia";
        public const string SP_GETMEMBERFEED = "sp_GetMemberFeed";
        public const string SP_GETPOSTMEDIAS = "sp_GetPostMedia";
        public const string SP_CREATEPOST = "sp_CreatePost";
        public const string SP_ADDPOSTMEDIA = "sp_AddPostMedia";
        public const string SP_DELETEPOST = "sp_DeletePost";
        public const string SP_GETFEEDMEDIABYID = "sp_GetFeedMediaById";
        public const string SP_TOGGLELIKE = "sp_ToggleLike";
        public const string SP_ADDCOMMENT = "sp_AddComment";
        public const string SP_GETPOSTCOMMENTS = "sp_GetPostComments";
        public const string SP_GETPOSTINTERACTIONCOUNTS = "sp_GetPostInteractionCounts";

        public const string SP_GETALLFUNDRAISE = "sp_GetAllFundraise";
        public const string SP_GETFUNDRAISEBYID = "sp_GetFundraiseById";
        public const string SP_INSERTFUNDRAISE = "sp_InsertFundraise";
        public const string SP_UPDATEFUNDRAISE = "sp_UpdateFundraise";
        public const string SP_DELETEFUNDRAISE = "sp_DeleteFundraise";
        public const string SP_UPDATEFUNDRAISEFILEPATHS= "sp_UpdateFundraiseFilePaths";

        public const string SP_GETALLHEALTHNUTRITION = "sp_GetAllHealthNutrition";
        public const string SP_GETHEALTHNUTRITIONBYID = "sp_GetHealthNutritionById";
        public const string SP_CREATEHEALTHNUTRITION = "sp_CreateHealthNutrition";
        public const string SP_UPDATEHEALTHNUTRITION = "sp_UpdateHealthNutrition";
        public const string SP_DELETEHEALTHNUTRITION = "sp_DeleteHealthNutrition";

        public const string SP_GETALLJOBPOSTINGS = "sp_GetAllJobPostings";
        public const string SP_GETJOBPOSTINGBYID = "sp_GetJobPostingById";
        public const string SP_CREATEJOBPOSTING = "sp_CreateJobPosting";
        public const string SP_UPDATEJOBPOSTING = "sp_UpdateJobPosting";
        public const string SP_DELETEJOBPOSTING = "sp_DeleteJobPosting";
        public const string SP_GETJOBPOSTINGATTACHMENTS = "sp_GetJobPostingAttachments";
        public const string SP_ADDJOBPOSTINGATTACHMENT = "sp_AddJobPostingAttachment";
        public const string SP_DELETEJOBPOSTINGATTACHMENT = "sp_DeleteJobPostingAttachment";

        public const string SP_GETLOCALBODIESBYDISTRICT = "sp_GetLocalBodiesByDistrict";
        public const string SP_GETLOCALBODYBYID = "sp_GetLocalBodyById";
        public const string SP_SEARCHLOCALBODY = "sp_SearchLocalBody";
        public const string SP_GETLOCALBODIESBYTYPE = "sp_GetLocalBodiesByType";

        public const string SP_GETALLMAGAZINES = "sp_GetAllMagazines";
        public const string SP_GETMAGAZINEBYID = "sp_GetMagazineById";
        public const string SP_CREATEMAGAZINE = "sp_CreateMagazine";
        public const string SP_UPDATEMAGAZINE = "sp_UpdateMagazine";
        public const string SP_DELETEMAGAZINE = "sp_DeleteMagazine";
        public const string SP_GETMAGAZINEATTACHMENTS = "sp_GetMagazineAttachments";
        public const string SP_ADDMAGAZINEATTACHMENT = "sp_AddMagazineAttachment";
        public const string SP_DELETEMAGAZINEATTACHMENT = "sp_DeleteMagazineAttachment";
        public const string SP_FORUMDISCUSSION_GETBYMAGAZINE = "sp_ForumDiscussion_GetByMagazine";
        public const string SP_FORUMDISCUSSION_INSERT = "sp_ForumDiscussion_Insert";

        public const string SP_GETMEMBERPROFILE = "sp_GetMemberProfile";
        public const string SP_UPDATEMEMBERPROFILE = "sp_UpdateMemberProfile";
        public const string SP_GETALLMEMBERS = "sp_GetAllMembers";
        public const string SP_GETMEMBERPHOTO = "sp_GetMemberPhoto";
        public const string SP_GETMEMBERSBYCLUB = "sp_GetMembersByClub";
        public const string SP_UPDATEMEMBERSTATUS = "sp_UpdateMemberStatus";
        public const string SP_GETPASSWORDHASHBYMEMBERID = "sp_GetPasswordHashByMemberId";
        public const string SP_CHANGEPASSWORD = "sp_ChangePassword";
        public const string SP_DELETEMEMBER = "sp_DeleteMember";

        public const string SP_GETDISTRICTS = "sp_GetDistricts";
        public const string SP_GETMUNICIPALCORPS = "sp_GetMunicipalCorps";
        public const string SP_GETMUNICIPALCORPBYID = "sp_GetMunicipalCorpById";
        public const string SP_GETMUNICIPALCORPSBYSTATE = "sp_GetMunicipalCorpsByState";

        public const string SP_GETALLNEWS = "sp_GetAllNews";
        public const string SP_GETNEWSBYID ="sp_GetNewsById";
        public const string SP_CREATENEWS = "sp_CreateNews";
        public const string SP_DELETENEWS = "sp_DeleteNews";
        public const string SP_GETNEWSATTACHMENTS = "sp_GetNewsAttachments";
        public const string SP_ADDNEWSATTACHMENT = "sp_AddNewsAttachment";
        public const string SP_DELETENEWSATTACHMENT = "sp_DeleteNewsAttachment";

        public const string SP_GETCLUBADMINMEMBERS = "sp_GetClubAdminMembers";

        public const string SP_REFRESHMEMBERSHIPFEESTATUS = "sp_RefreshMembershipFeeStatus";
        public const string SP_GETCURRENTMEMBERSHIPFEE = "sp_GetCurrentMembershipFee";
        public const string SP_GETALLCURRENTMEMBERSHIPFEES = "sp_GetAllCurrentMembershipFees";
        public const string SP_GETLATESTMEMBERSHIPFEE = "sp_GetLatestMembershipFee";
        public const string SP_CREATEMEMBERSHIPFEE = "sp_CreateMembershipFee";
        public const string SP_CREATEMEMBERSHIPPAYMENT = "sp_CreateMembershipPayment";
        public const string SP_UPDATEMEMBERSTATUSS = "sp_UpdateMemberStatus";
        public const string SP_GETMEMBERPAYMENTHISTORY = "sp_GetMemberPaymentHistory";
        public const string SP_GETALLPAYMENTS = "sp_GetAllPayments";
        public const string SP_COMPLETEREGISTRATIONPAYMENT = "sp_CompleteRegistrationPayment";
        public const string SP_GETPAYMENTREPORTBYCLUB = "sp_GetPaymentReportByClub";
        public const string SP_GETMEMBERMEMBERSHIPPAYMENTHISTORY = "sp_GetMemberMembershipPaymentHistory";
        public const string SP_GETMEMBERFUNDRAISEPAYMENTHISTORY = "sp_GetMemberFundraisePaymentHistory";
        public const string SP_SAVERAZORPAYORDER = "sp_SaveRazorpayOrder";
        public const string SP_GETRAZORPAYORDER = "sp_GetRazorpayOrder";
        public const string SP_COMPLETERAZORPAYPAYMENT = "sp_CompleteRazorpayPayment";

        public const string SP_INSERTRAISEFUNDPAYMENT = "sp_InsertRaiseFundPayment";

        public const string SP_GETALLROLES = "sp_GetAllRoles";


        public const string SP_GETSUPPORTCATEGORIES = "sp_GetSupportCategories";
        public const string SP_GETSUPPORTBYCATEGORY = "sp_GetSupportByCategory";
        public const string SP_GETSUPPORTBYID = "sp_GetSupportById";
        public const string SP_CREATESUPPORT = "sp_CreateSupport";
        public const string SP_UPDATESUPPORT = "sp_UpdateSupport";
        public const string SP_DELETESUPPORT = "sp_DeleteSupport";
        public const string SP_DELETESUPPORTATTACHMENT = "sp_DeleteSupportAttachment";
        public const string SP_ADDSUPPORTATTACHMENT = "sp_AddSupportAttachment";
        public const string SP_GETSUPPORTATTACHMENTBYID = "sp_GetSupportAttachmentById";







    }
}
