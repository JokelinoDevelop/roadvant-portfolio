import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import type { TeamNameValues } from "../shared/team-name-form.options";
import { teamsKeys } from "../teams.queries";

export function useCreateTeam(organizationId: string) {
  const queryClient = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async ({ name }: TeamNameValues) => {
      const { data } = await Teams.create({
        body: { name },
        headers: idempotency.headersFor({ name }),
        throwOnError: true,
      });

      idempotency.forget({ name });

      return data;
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (team) => {
      await queryClient.invalidateQueries({
        queryKey: teamsKeys.organization(organizationId),
      });

      toast.success(`Team “${team.name}” created.`);
    },
  });
}
