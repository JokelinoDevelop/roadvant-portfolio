import { createFileRoute, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { RegisterPage } from "@/features/auth/register/register-page";

export const Route = createFileRoute("/(auth)/register")({
  component: RouteComponent,
  validateSearch: z.object({
    redirect: z.string().optional(),
    /** The address an invitation was sent to, from the invitation page. */
    invitedEmail: z.string().optional(),
  }),
});

function RouteComponent() {
  const { redirect, invitedEmail } = useSearch({ from: "/(auth)/register" });

  return <RegisterPage invitedEmail={invitedEmail} redirect={redirect} />;
}
