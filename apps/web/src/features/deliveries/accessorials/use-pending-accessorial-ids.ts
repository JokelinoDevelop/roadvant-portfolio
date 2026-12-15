import { useMutationState } from "@tanstack/react-query";
import { useMemo } from "react";
import { z } from "zod";

import { accessorialsKeys } from "./accessorials.queries";

const accessorialTarget = z.object({ accessorialId: z.string() });

/** Charges with a decision or adjustment in flight, so only their rows wait. */
export function usePendingAccessorialIds(
  organizationId: string,
  deliveryId: string
) {
  const pending = useMutationState({
    filters: {
      mutationKey: accessorialsKeys.decisions(organizationId, deliveryId),
      status: "pending",
    },
    select: (mutation) => mutation.state.variables,
  });

  return useMemo(
    () =>
      new Set(
        pending.flatMap((variables) => {
          const parsed = accessorialTarget.safeParse(variables);

          return parsed.success ? [parsed.data.accessorialId] : [];
        })
      ),
    [pending]
  );
}
