import { useMutationState } from "@tanstack/react-query";
import { useMemo } from "react";
import { z } from "zod";

import { stopMutationKeys } from "./stop-mutation-keys";

const existingStopTarget = z.object({ stopId: z.string() });

export function usePendingStopIds(organizationId: string, id: string) {
  const pending = useMutationState({
    filters: {
      mutationKey: stopMutationKeys.all(organizationId, id),
      status: "pending",
    },
    select: (mutation) => mutation.state.variables,
  });

  return useMemo(
    () =>
      new Set(
        pending.flatMap((variables) => {
          const parsed = existingStopTarget.safeParse(variables);

          return parsed.success ? [parsed.data.stopId] : [];
        })
      ),
    [pending]
  );
}
