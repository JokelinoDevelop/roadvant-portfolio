import { DEFAULT_ACCESSORIAL_CURRENCY } from "@roadvant/shared/accessorials";
import { useQuery } from "@tanstack/react-query";

import { detentionSettingsQueries } from "@/features/settings/detention-settings/detention-settings.queries";

/**
 * The organization's accessorial currency, which a new credit limit starts
 * in. Customer routes prefetch the settings; until they arrive (or if they
 * fail) the app-wide default applies.
 */
export function useDefaultCurrency(organizationId: string): string {
  const { data } = useQuery(
    detentionSettingsQueries.organization(organizationId)
  );

  return data?.currency ?? DEFAULT_ACCESSORIAL_CURRENCY;
}
