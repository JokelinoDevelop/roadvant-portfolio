import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AcceptLegalPage } from "@/features/legal/accept-legal/accept-legal-page";
import { toInternalPath } from "@/features/legal/accept-legal/to-internal-path";
import { legalQueries } from "@/features/legal/legal.queries";
import { authClient } from "@/lib/better-auth/auth-client";

/** Where a signed-in user who has not accepted the current terms must stop. */
export const Route = createFileRoute("/legal/accept")({
  component: RouteComponent,
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ context, location, search }) => {
    const session = await authClient.getSession();

    if (session.data === null) {
      throw redirect({ to: "/", search: { redirect: location.href } });
    }

    const acceptance = await context.queryClient.query(
      legalQueries.acceptance()
    );

    if (acceptance.hasAcceptedCurrent) {
      throw redirect({ href: toInternalPath(search.redirect), replace: true });
    }

    return { email: session.data.user.email, versions: acceptance.current };
  },
  head: () => ({ meta: [{ title: "Review our terms · Roadvant" }] }),
});

function RouteComponent() {
  const { email, versions } = Route.useRouteContext();
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <AcceptLegalPage email={email} redirect={redirectTo} versions={versions} />
  );
}
