import {
  AuthHeading,
  AuthSplitLayout,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { cn } from "@/lib/utils";

import { VerifyEmailForm } from "./verify-email-form";

type VerifyEmailPageProps = {
  /** The signed-in account's address, which the code is sent to. */
  email: string;
};

export function VerifyEmailPage({ email }: VerifyEmailPageProps) {
  const { isPending, mutate: signOut } = useSignOut();

  return (
    <AuthSplitLayout>
      <AuthHeading
        description={
          <>
            Before you set up your company, enter the 6-digit code we email to{" "}
            <span className="text-foreground font-medium break-words">
              {email}
            </span>
            .
          </>
        }
        title="Verify your email"
      />

      <VerifyEmailForm email={email} />

      <p className="text-muted-foreground border-border border-t pt-5 text-sm">
        Wrong address?{" "}
        <button
          className={cn(authLinkClassName, "disabled:opacity-50")}
          disabled={isPending}
          onClick={() => signOut()}
          type="button"
        >
          Sign out
        </button>{" "}
        and register with the right one.
      </p>
    </AuthSplitLayout>
  );
}
