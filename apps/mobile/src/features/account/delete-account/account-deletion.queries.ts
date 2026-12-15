import { AccountDeletion } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const accountDeletionKeys = {
  all: (userId: string) => ["account-deletion", userId] as const,
  preview: (userId: string) =>
    [...accountDeletionKeys.all(userId), "preview"] as const,
};

export const accountDeletionQueries = {
  /** What blocks deleting the driver's account; read fresh each time. */
  preview: (userId: string) =>
    queryOptions({
      queryKey: accountDeletionKeys.preview(userId),
      staleTime: 0,
      queryFn: async ({ signal }) => {
        const { data } = await AccountDeletion.preview({
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
};
