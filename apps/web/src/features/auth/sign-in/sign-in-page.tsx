import { Link } from "@tanstack/react-router";

import { FormAlert } from "@/components/app/form-alert";
import {
  AuthFootnote,
  AuthHeading,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";
import { SignInForm } from "@/features/auth/sign-in/sign-in-form";

type SignInPageProps = {
  redirect?: string;
  /** Confirms an account deletion that just happened. */
  accountDeleted: boolean;
  /** Google or Microsoft sent the user back with an error instead of a session. */
  socialSignInFailed: boolean;
  /** The address an invitation was sent to, when the user came from one. */
  invitedEmail?: string;
};

export function SignInPage({
  redirect,
  accountDeleted,
  socialSignInFailed,
  invitedEmail,
}: SignInPageProps) {
  return (
    <>
      <AuthHeading
        description="Welcome back. Use your work email."
        title="Sign in"
      />

      {accountDeleted ? (
        <FormAlert title="Your account has been deleted." tone="success">
          You have been signed out, and your personal data is being erased now.
        </FormAlert>
      ) : null}

      <SignInForm
        invitedEmail={invitedEmail}
        redirect={redirect}
        socialSignInFailed={socialSignInFailed}
      />

      <AuthFootnote>
        New to Roadvant?{" "}
        <Link
          className={authLinkClassName}
          search={{ invitedEmail, redirect }}
          to="/register"
        >
          Create an account
        </Link>
      </AuthFootnote>
    </>
  );
}
