import { createFileRoute, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { ForgotPasswordPage } from "@/features/auth/forgot-password/forgot-password-page";

export const Route = createFileRoute("/(auth)/forgot-password")({
  component: RouteComponent,
  validateSearch: z.object({
    /** What was typed on the sign-in page, so it is not typed twice. */
    email: z.string().optional(),
  }),
});

function RouteComponent() {
  const { email } = useSearch({ from: "/(auth)/forgot-password" });

  return <ForgotPasswordPage initialEmail={email} />;
}
