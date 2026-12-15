import { Button } from "@/components/ui/button";
import {
  AuthHeading,
  AuthSplitLayout,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { cn } from "@/lib/utils";

import { useAcceptLegal } from "./accept-legal.mutation";

type AcceptLegalPageProps = {
  /** The signed-in account, shown so a person on the wrong one can leave. */
  email: string;
  /** Where to continue once accepted. */
  redirect: string | undefined;
  /** The versions published now, as the API reported them. */
  versions: { termsVersion: string; privacyVersion: string };
};

/** Blocks the app until the signed-in user accepts the current documents. */
export function AcceptLegalPage({
  email,
  redirect,
  versions,
}: AcceptLegalPageProps) {
  const acceptLegal = useAcceptLegal(versions, redirect);
  const signOut = useSignOut();
  const isBusy = acceptLegal.isPending || signOut.isPending;

  return (
    <AuthSplitLayout>
      <AuthHeading
        description={
          <>
            To keep using Roadvant, read and accept the current{" "}
            <a
              className={authLinkClassName}
              href="/legal/terms"
              rel="noopener"
              target="_blank"
            >
              Terms of Service
            </a>{" "}
            and{" "}
            <a
              className={authLinkClassName}
              href="/legal/privacy"
              rel="noopener"
              target="_blank"
            >
              Privacy Policy
            </a>
            . The privacy policy explains what we collect, including drivers’
            location, and who can see it.
          </>
        }
        title="Review and accept our terms"
      />

      <Button
        className="w-full"
        disabled={isBusy}
        onClick={() => acceptLegal.mutate()}
        size="lg"
      >
        Accept and continue
      </Button>

      <p className="text-muted-foreground border-border mt-2 border-t pt-4.5 text-sm">
        Signed in as <span className="text-foreground">{email}</span>.{" "}
        <button
          className={cn(authLinkClassName, "disabled:opacity-50")}
          disabled={isBusy}
          onClick={() => signOut.mutate()}
          type="button"
        >
          Sign out
        </button>
      </p>
    </AuthSplitLayout>
  );
}
