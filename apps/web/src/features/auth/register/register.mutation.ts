import { Legal } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { getInvitationRedirect } from "@/features/auth/accept-invitation/auth-redirect";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type RegisterInput = {
  email: string;
  name: string;
  password: string;
  redirect?: string;
};

export function useRegister() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ email, name, password }: RegisterInput) => {
      const { data, error } = await authClient.signUp.email({
        email,
        name,
        password,
      });

      if (error) {
        throw toAuthError(error, "Failed to create your account.");
      }

      await recordSignUpAcceptance();

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (data, variables) => {
      await queryClient.cancelQueries();
      queryClient.clear();
      toast.success(`Welcome aboard, ${data.user.name}!`);

      await navigate({
        ...(getInvitationRedirect(variables.redirect) ?? { to: "/dashboard" }),
        reloadDocument: true,
        replace: true,
      });
    },
  });
}

/**
 * Signing up is agreeing to the terms linked under the button, which are the
 * versions the API publishes now. The account already exists at this point,
 * so a failed record must not fail sign-up: the app's terms gate asks again
 * before anything else opens. The failure is still reported to the browser.
 */
async function recordSignUpAcceptance() {
  try {
    const { data } = await Legal.get({ throwOnError: true });

    await Legal.accept({ body: data.current, throwOnError: true });
  } catch (error) {
    globalThis.reportError(error);
  }
}
