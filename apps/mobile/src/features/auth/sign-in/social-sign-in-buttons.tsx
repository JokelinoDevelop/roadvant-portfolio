import { Button } from "@/components/ui/button";

import type { SocialProvider } from "./sign-in-social.mutation";
import { useSocialSignIn } from "./sign-in-social.mutation";

type SocialSignInButtonsProps = {
  /** Clears the form's error before a provider opens. */
  onStart: () => void;
  onError: (message: string) => void;
};

/**
 * Google and Facebook sign-in. The provider creates the account on first use,
 * so the same buttons serve sign-in and sign-up.
 */
export function SocialSignInButtons({
  onStart,
  onError,
}: SocialSignInButtonsProps) {
  const { mutateAsync, isPending, variables } = useSocialSignIn();
  const activeProvider = isPending ? variables?.provider : null;

  return (
    <>
      <Button
        variant="secondary"
        size="large"
        title="Continue with Google"
        loadingTitle="Opening Google..."
        loading={activeProvider === "google"}
        disabled={isPending}
        onPress={() => signInWith("google")}
      />
      <Button
        variant="secondary"
        size="large"
        title="Continue with Facebook"
        loadingTitle="Opening Facebook..."
        loading={activeProvider === "facebook"}
        disabled={isPending}
        onPress={() => signInWith("facebook")}
      />
    </>
  );

  async function signInWith(provider: SocialProvider) {
    onStart();

    try {
      await mutateAsync({ provider });
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again."
      );
    }
  }
}
