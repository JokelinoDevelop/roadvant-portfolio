import { RosterDrivers } from "@roadvant/api-client";
import type { CreateRosterDriverDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";

import { rosterDriversKeys } from "../roster-drivers.queries";

export function useCreateRosterDriver(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: rosterDriversKeys.writes(organizationId),
    mutationFn: async (variables: CreateRosterDriverDto) => {
      const { data } = await RosterDrivers.create({
        body: variables,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (driver) => {
      // Selection and the detail page can use the saved record immediately.
      client.setQueryData(
        rosterDriversKeys.detail(organizationId, driver.id),
        driver
      );

      void client.invalidateQueries({
        queryKey: rosterDriversKeys.lists(organizationId),
      });

      // The setup guide ticks the carrier-or-driver step from the records.
      void client.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      toast.success("Driver added.");
    },
  });
}
