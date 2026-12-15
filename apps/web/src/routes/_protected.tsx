import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { authKeys } from "@/features/auth/auth.queries";
import { isPlatformAdmin } from "@/features/auth/shared/platform-admin";
import { messagesQueries } from "@/features/deliveries/messages/messages.queries";
import { legalQueries } from "@/features/legal/legal.queries";
import { notificationsQueries } from "@/features/notifications/notifications.queries";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import { teamsQueries } from "@/features/team/teams/teams.queries";
import { authClient } from "@/lib/better-auth/auth-client.ts";
import { AppShell } from "@/routes/-components/app-shell.tsx";

export const Route = createFileRoute("/_protected")({
  component: RouteComponent,
  beforeLoad: async ({ context, location }) => {
    const session = await authClient.getSession();

    if (session.data === null) {
      throw redirect({
        to: "/",
        search: { redirect: location.href },
      });
    }

    // The guard always asks the server; seeding the cache with that answer
    // lets the shell read the organization and role without a second request.
    context.queryClient.setQueryData(authKeys.session(), session);

    // Nobody uses the app without having accepted the current terms and
    // privacy policy: new Google and invited users never saw them, and a new
    // version asks everyone again. A failed check stops here rather than
    // letting the user past it.
    const acceptance = await context.queryClient.query(
      legalQueries.acceptance()
    );

    if (!acceptance.hasAcceptedCurrent) {
      throw redirect({
        replace: true,
        search: { redirect: location.href },
        to: "/legal/accept",
      });
    }

    // Record times are read in the active organization's zone on every page;
    // having the list cached before render keeps server and client text equal.
    // A failure only leaves times in labelled UTC, so it must not block the page.
    // The sidebar's unread message count renders on every page too: the
    // first request waits for it so the document has it, later navigations
    // refresh it without waiting. Failing, it is only missing. The top bar's
    // unread notification count, and the viewer's customer access (which
    // decides whether a page explains "not on a team yet"), follow the same rule.
    const organizationId = session.data.session.activeOrganizationId;

    const unreadMessages = organizationId
      ? messagesQueries.unread(organizationId)
      : null;

    const unreadNotifications = organizationId
      ? notificationsQueries.unreadCount(organizationId)
      : null;

    const unreadMessagesCached =
      unreadMessages !== null &&
      context.queryClient.getQueryData(unreadMessages.queryKey) !== undefined;

    const customerAccess = organizationId
      ? teamsQueries.access(organizationId)
      : null;

    const customerAccessCached =
      customerAccess !== null &&
      context.queryClient.getQueryData(customerAccess.queryKey) !== undefined;

    const unreadNotificationsCached =
      unreadNotifications !== null &&
      context.queryClient.getQueryData(unreadNotifications.queryKey) !==
        undefined;

    const unreadMessagesRefresh = unreadMessages
      ? context.queryClient.prefetchQuery(unreadMessages)
      : undefined;

    const unreadNotificationsRefresh = unreadNotifications
      ? context.queryClient.prefetchQuery(unreadNotifications)
      : undefined;

    const customerAccessRefresh = customerAccess
      ? context.queryClient.prefetchQuery(customerAccess)
      : undefined;

    const [organizations] = await Promise.allSettled([
      context.queryClient.query(
        organizationsQueries.listLoggedInUserOrganizations()
      ),
      unreadMessagesCached ? undefined : unreadMessagesRefresh,
      unreadNotificationsCached ? undefined : unreadNotificationsRefresh,
      customerAccessCached ? undefined : customerAccessRefresh,
    ]);

    const { data } = session;

    // Someone who belongs to no organization has nothing to open here, so
    // they are sent to create their own. Platform admins manage organizations
    // without belonging to one, and a failed list proves nothing.
    const belongsToNoOrganization =
      organizations.status === "fulfilled" && organizations.value.length === 0;

    if (
      !organizationId &&
      belongsToNoOrganization &&
      !isPlatformAdmin(data.user.role)
    ) {
      throw redirect({ replace: true, to: "/welcome" });
    }

    return { user: data.user, session: data.session };
  },
});

function RouteComponent() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
