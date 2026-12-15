import { createFileRoute, redirect } from "@tanstack/react-router";

import { CreateOwnOrganizationPage } from "@/features/onboarding/create-own-organization/create-own-organization-page";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import { authClient } from "@/lib/better-auth/auth-client";

/** Where a signed-in user who belongs to no organization opens their own. */
export const Route = createFileRoute("/welcome")({
  component: RouteComponent,
  beforeLoad: async ({ context, location }) => {
    const session = await authClient.getSession();

    if (session.data === null) {
      throw redirect({ to: "/", search: { redirect: location.href } });
    }

    if (session.data.session.activeOrganizationId) {
      throw redirect({ replace: true, to: "/deliveries" });
    }

    const organizations = await context.queryClient.query(
      organizationsQueries.listLoggedInUserOrganizations()
    );

    // A member whose session has no active organization picks one in the app.
    if (organizations.length > 0) {
      throw redirect({ replace: true, to: "/deliveries" });
    }

    // Opening an organization needs a verified address; the API enforces it.
    if (!session.data.user.emailVerified) {
      throw redirect({ replace: true, to: "/verify-email" });
    }

    return { email: session.data.user.email };
  },
});

function RouteComponent() {
  const { email } = Route.useRouteContext();

  return <CreateOwnOrganizationPage email={email} />;
}
