export function getMembershipReceiptKey(userId, memberId) {
  return `membershipPaymentReceipt:${userId}:${memberId}`;
}

export function toMembershipPaymentReceipt(data, details, fallback = {}) {
  const membershipStatus = data.membershipStatus ?? fallback.membershipStatus;
  const active = membershipStatus?.toLowerCase() === 'active';
  return {
    memberId: data.memberId ?? fallback.memberId,
    memberName: data.fullName || fallback.memberName,
    professionalTitle: data.professionalTitle ?? fallback.professionalTitle,
    amountInPaise: data.amountInPaise ?? fallback.amountInPaise,
    transactionId: data.razorpayPaymentId || details?.razorpayPaymentId || fallback.transactionId,
    paymentDate: data.paymentDate ?? fallback.paymentDate,
    paymentStatus: data.paymentStatus ?? fallback.paymentStatus,
    membershipStatus,
    membershipApprovalStatus: data.membershipApprovalStatus ?? fallback.membershipApprovalStatus,
    membershipNumber: active ? (data.membershipNumber ?? fallback.membershipNumber) : null,
  };
}
