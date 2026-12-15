import { createFileRoute, redirect } from "@tanstack/react-router";

import { VerifyEmailPage } from "@/features/onboarding/verify-email/verify-email-page";
import { authClient } from "@/lib/better-auth/auth-client";

/** Where a signed-in user proves their email address before opening an organization. */
export const Route = createFileRoute("/verify-email")({
  component: RouteComponent,
  beforeLoad: async ({ location }) => {
    const session = await authClient.getSession();

    if (session.data === null) {
      throw redirect({ to: "/", search: { redirect: location.href } });
    }

    if (session.data.user.emailVerified) {
      throw redirect({ replace: true, to: "/welcome" });
    }

    return { email: session.data.user.email };
  },
});

function RouteComponent() {
  const { email } = Route.useRouteContext();

  return <VerifyEmailPage email={email} />;
}
