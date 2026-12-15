import { createFileRoute, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { SignInPage } from "@/features/auth/sign-in/sign-in-page";

export const Route = createFileRoute("/(auth)/")({
  component: RouteComponent,
  validateSearch: z.object({
    redirect: z.string().optional(),
    /** Set after the user deleted their account, to confirm it. */
    accountDeleted: z.boolean().optional(),
    /** Better Auth's code when a provider's sign-in came back without a session. */
    error: z.string().optional(),
    /** The address an invitation was sent to, from the invitation page. */
    invitedEmail: z.string().optional(),
  }),
});

function RouteComponent() {
  const { redirect, accountDeleted, error, invitedEmail } = useSearch({
    from: "/(auth)/",
  });

  return (
    <SignInPage
      accountDeleted={accountDeleted === true}
      invitedEmail={invitedEmail}
      redirect={redirect}
      socialSignInFailed={error !== undefined}
    />
  );
}
