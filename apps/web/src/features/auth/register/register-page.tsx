import { Link } from "@tanstack/react-router";

import {
  AuthFootnote,
  AuthHeading,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";

import { RegisterForm } from "./register-form";

type RegisterPageProps = {
  redirect?: string;
  /** The address an invitation was sent to, when the user came from one. */
  invitedEmail?: string;
};

export function RegisterPage({ redirect, invitedEmail }: RegisterPageProps) {
  return (
    <>
      <AuthHeading
        description="Manage routes, coordinate your team and follow every load from one place."
        title="Create your account"
      />

      <RegisterForm invitedEmail={invitedEmail} redirect={redirect} />

      <AuthFootnote>
        Already have an account?{" "}
        <Link
          className={authLinkClassName}
          search={{ invitedEmail, redirect }}
          to="/"
        >
          Sign in
        </Link>
      </AuthFootnote>
    </>
  );
}
