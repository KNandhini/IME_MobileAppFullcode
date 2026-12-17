export const MUNICIPAL_ENGINEERS_LABEL = 'Municipal Engineers (Serving / Retired)';

const getCategoryPriority = (roleId) => {
  switch (Number(roleId)) {
    case 2:
      return 0;
    case 7:
      return 1;
    default:
      return 2;
  }
};

export const orderMembershipCategories = (categories) =>
  [...categories].sort((a, b) => getCategoryPriority(a.roleId) - getCategoryPriority(b.roleId));

export const canAccessChatAndLawBot = user => [1, 2].includes(Number(user?.roleId));
