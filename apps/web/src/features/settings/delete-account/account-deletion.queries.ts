import { AccountDeletion } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const accountDeletionKeys = {
  all: ["account-deletion"] as const,
  preview: () => [...accountDeletionKeys.all, "preview"] as const,
};

export const accountDeletionQueries = {
  /** What blocks deleting the signed-in account; read fresh whenever it opens. */
  preview: () =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await AccountDeletion.preview({
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: accountDeletionKeys.preview(),
      staleTime: 0,
    }),
};
