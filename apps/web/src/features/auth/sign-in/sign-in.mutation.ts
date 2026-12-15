import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { getInvitationRedirect } from "@/features/auth/accept-invitation/auth-redirect";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type useSignInProps = {
  email: string;
  password: string;
  redirect?: string;
};

export function useSignIn() {
  const queryClient = useQueryClient();

  const navigate = useNavigate();

  // A failure is shown inline above the form (`SignInForm`), not as a toast:
  // the message stays next to the fields the user is about to correct.
  return useMutation({
    mutationFn: async ({ email, password }: useSignInProps) => {
      // No "remember me" choice: Better Auth keeps the session across browser
      // restarts unless told otherwise, which suits a tool opened every day.
      const { data, error } = await authClient.signIn.email({
        email,
        password,
      });

      if (error) {
        throw toAuthError(error, "Failed to sign in.");
      }

      return data;
    },
    onSuccess: async (data, variables) => {
      await queryClient.cancelQueries();
      queryClient.clear();
      toast.success(`Welcome back ${data?.user.name}!`);

      await navigate({
        ...(getInvitationRedirect(variables.redirect) ?? { to: "/dashboard" }),
        reloadDocument: true,
        replace: true,
      });
    },
  });
}
