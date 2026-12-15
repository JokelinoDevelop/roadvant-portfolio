import { Zones } from "@roadvant/api-client";
import type { CreateZoneDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { zonesKeys } from "../zones.queries";

export function useCreateZone(organizationId: string) {
  const client = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationKey: zonesKeys.writes(organizationId),
    mutationFn: async (body: CreateZoneDto) => {
      const { data } = await Zones.create({
        body,
        headers: idempotency.headersFor(body),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(body);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: zonesKeys.lists(organizationId),
      });

      toast.success("Zone created.");
    },
  });
}
