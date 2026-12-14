namespace IME.Core.Models;

public static class MembershipDesignation
{
    public static int? Resolve(int roleId, int? current = null) => roleId switch
    {
        1 => current ?? 1, // Admin has no fee category
        2 when current is >= 9 and <= 18 => current, // Preserve committee appointments
        2 => 19, // Serving or retired municipal engineers and planners
        5 => 20, // Organisations / Others
        7 => 21, // Private engineers
        6 => 22, // Students
        _ => current
    };
}