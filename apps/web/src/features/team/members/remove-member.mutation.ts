import { OrganizationMembers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamKeys } from "../team.queries";

type UseRemoveMemberProps = {
  memberId: string;
};

export function useRemoveMember(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ memberId }: UseRemoveMemberProps) => {
      const { data } = await OrganizationMembers.remove({
        path: { memberId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: teamKeys.members(organizationId),
      });

      toast.success("Member removed from the organization.");
    },
  });
}
