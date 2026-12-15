export const legalKeys = {
  all: (userId: string) => ["legal", userId] as const,
  acceptance: (userId: string) =>
    [...legalKeys.all(userId), "acceptance"] as const,
};
