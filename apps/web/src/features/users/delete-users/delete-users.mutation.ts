import { AdminAccountDeletion, toApiError } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { organizationsKeys } from "@/features/organizations/organizations.queries";

import { usersKeys } from "../users.queries";

type UseDeleteUsersProps = {
  userIds: string[];
};

export function useDeleteUsers() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userIds }: UseDeleteUsersProps) => {
      const results = await Promise.allSettled(
        // Deletion erases each account's personal data and keeps the name on
        // the organizations' records (the API's account deletion README).
        userIds.map((userId) =>
          AdminAccountDeletion.deleteAccount({
            path: { id: userId },
            throwOnError: true,
          })
        )
      );

      const failures = results.filter((result) => result.status === "rejected");

      if (failures.length === userIds.length) {
        throw toBulkFailure(failures);
      }

      return {
        deletedCount: results.length - failures.length,
        failedCount: failures.length,
      };
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        // Organizations show their owner and members, so those are stale too.
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
      ]);
    },
    onSuccess: ({ deletedCount, failedCount }) => {
      if (failedCount > 0) {
        toast.warning(
          `Deleted ${countUsers(deletedCount)}, ${countUsers(failedCount)} could not be deleted.`
        );

        return;
      }

      toast.success(`Deleted ${countUsers(deletedCount)}.`);
    },
  });
}

function countUsers(count: number) {
  return `${count} ${count === 1 ? "user" : "users"}`;
}

/** Every deletion failed, so the first rejection stands in for all of them. */
function toBulkFailure(failures: PromiseRejectedResult[]) {
  return toApiError(failures[0]?.reason ?? "Failed to delete users.");
}
