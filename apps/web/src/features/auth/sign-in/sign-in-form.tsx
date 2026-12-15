import { ApiError } from "@roadvant/api-client";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { FormAlert } from "@/components/app/form-alert";
import { useAppForm } from "@/components/form/hooks";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import { authLinkClassName } from "@/features/auth/auth-split-layout";
import { useDesktopAutoFocus } from "@/features/auth/shared/use-desktop-auto-focus";
import { SocialSignInButtons } from "@/features/auth/social-sign-in/social-sign-in-buttons";
import { useSocialSignIn } from "@/features/auth/social-sign-in/social-sign-in.mutation";
import { cn } from "@/lib/utils";

import { signInFormOptions } from "./sign-in-form.options";
import { useSignIn } from "./sign-in.mutation";

type SignInFormProps = {
  redirect?: string;
  /** Set when Google or Microsoft sent the user back without signing them in. */
  socialSignInFailed?: boolean;
  /**
   * The address an invitation was sent to. Only that account can accept it,
   * so the field is filled in and fixed.
   */
  invitedEmail?: string;
};

const UNAUTHORIZED = 401;

export function SignInForm({
  redirect,
  socialSignInFailed = false,
  invitedEmail,
}: SignInFormProps) {
  const signIn = useSignIn();
  const socialSignIn = useSocialSignIn();

  const form = useAppForm({
    ...signInFormOptions,
    defaultValues: { email: invitedEmail ?? "", password: "" },
    onSubmit: async ({ value }) => {
      socialSignIn.reset();
      await signIn.mutateAsync({ ...value, redirect });
    },
  });

  useDesktopAutoFocus(invitedEmail ? "password" : "email");

  return (
    <form
      className="flex flex-col gap-5"
      // The fields show their own errors; the browser's bubbles would cover them.
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        e.stopPropagation();

        try {
          await form.handleSubmit();
        } catch (error) {
          // The alert above the form shows request errors; Form keeps the draft.
          if (!(error instanceof ApiError)) {
            throw error;
          }
        }
      }}
    >
      <SignInAlert
        emailError={signIn.error}
        socialError={socialSignIn.error}
        socialSignInFailed={socialSignInFailed}
      />

      <SocialSignInButtons
        onSelect={(provider) => {
          signIn.reset();
          socialSignIn.mutate({ provider, redirect });
        }}
        pendingProvider={
          socialSignIn.isPending ? socialSignIn.variables.provider : null
        }
      />

      <FieldSeparator>or</FieldSeparator>

      <FieldGroup>
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              autoComplete="email"
              description={
                invitedEmail
                  ? "Your invitation was sent to this address."
                  : undefined
              }
              id="email"
              label="Email"
              placeholder="you@company.com"
              readOnly={invitedEmail !== undefined}
              type="email"
            />
          )}
        />
        <form.AppField
          name="password"
          children={(field) => (
            <field.PasswordField
              autoComplete="current-password"
              id="password"
              label="Password"
              labelAction={
                <form.Subscribe selector={(state) => state.values.email}>
                  {(email) => (
                    <Link
                      className={cn(authLinkClassName, "text-control")}
                      search={{ email: email.trim() || undefined }}
                      to="/forgot-password"
                    >
                      Forgot password?
                    </Link>
                  )}
                </form.Subscribe>
              }
              placeholder="Enter your password"
            />
          )}
        />
      </FieldGroup>

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Sign in
          <ArrowRight data-icon="inline-end" />
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

type SignInAlertProps = {
  emailError: ApiError | null;
  socialError: ApiError | null;
  socialSignInFailed: boolean;
};

/** The latest failure, in the API's own words. */
function SignInAlert({
  emailError,
  socialError,
  socialSignInFailed,
}: SignInAlertProps) {
  if (emailError) {
    return (
      <FormAlert title={emailError.message} tone="error">
        {emailError.status === UNAUTHORIZED
          ? "Check for typos, or reset your password."
          : null}
      </FormAlert>
    );
  }

  if (socialError) {
    return <FormAlert title={socialError.message} tone="error" />;
  }

  if (socialSignInFailed) {
    return (
      <FormAlert title="That sign-in did not finish." tone="error">
        Try again, or sign in with your email and password.
      </FormAlert>
    );
  }

  return null;
}
