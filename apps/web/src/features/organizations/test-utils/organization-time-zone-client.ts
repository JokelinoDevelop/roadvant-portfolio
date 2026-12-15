import { QueryClient } from "@tanstack/react-query";

import { seedActiveOrganization } from "./active-organization";

const ORGANIZATION_ID = "00000000-0000-4000-8000-0000000000aa";

/**
 * A query client holding what the protected shell caches: a session whose
 * active organization observes `timeZone`. Components reading
 * `useOrganizationTimeZone` render in that zone.
 */
export function organizationTimeZoneClient(timeZone: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(queryClient, { id: ORGANIZATION_ID, timeZone });

  return queryClient;
}
