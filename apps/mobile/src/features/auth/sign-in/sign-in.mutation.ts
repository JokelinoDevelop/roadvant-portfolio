import { useMutation } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

type SignInInput = {
  email: string;
  password: string;
  rememberMe: boolean;
};

export function useSignIn() {
  return useMutation({
    mutationFn: async ({ email, password, rememberMe }: SignInInput) => {
      const { data, error } = await authClient.signIn.email({
        email,
        password,
        rememberMe,
      });

      if (error) {
        throw new Error(
          error.message ?? "Unable to sign in. Please try again."
        );
      }

      return data;
    },
  });
}
