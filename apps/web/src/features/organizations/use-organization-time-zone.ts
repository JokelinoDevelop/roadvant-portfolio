import { useQuery } from "@tanstack/react-query";

import { authQueries } from "@/features/auth/auth.queries";

import { organizationsQueries } from "./organizations.queries";

/**
 * The active organization's IANA zone, where record times (created, updated,
 * activity, documents, tracking links) and analytics day boundaries are read.
 * The protected route's `beforeLoad` caches both queries before any page
 * renders, so this never fetches: server and client render the same zone. Falls back to UTC, which
 * every formatter labels, when there is no active organization.
 */
export function useOrganizationTimeZone(): string {
  const { data: activeOrganizationId } = useQuery({
    ...authQueries.session(),
    enabled: false,
    select: (session) => session.data?.session.activeOrganizationId ?? null,
  });

  const { data: timeZone } = useQuery({
    ...organizationsQueries.listLoggedInUserOrganizations(),
    enabled: false,
    select: (organizations) =>
      organizations.find(({ id }) => id === activeOrganizationId)?.timeZone,
  });

  return timeZone ?? "UTC";
}
