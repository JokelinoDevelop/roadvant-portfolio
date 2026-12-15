import { ApiError } from "@roadvant/api-client";
import { ArrowRight } from "lucide-react";

import { FormAlert } from "@/components/app/form-alert";
import { useAppForm } from "@/components/form/hooks";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import { authLinkClassName } from "@/features/auth/auth-split-layout";
import { PasswordLengthHint } from "@/features/auth/shared/password-length-hint";
import { useDesktopAutoFocus } from "@/features/auth/shared/use-desktop-auto-focus";
import { SocialSignInButtons } from "@/features/auth/social-sign-in/social-sign-in-buttons";
import { useSocialSignIn } from "@/features/auth/social-sign-in/social-sign-in.mutation";

import { registerFormOptions } from "./register-form.options";
import { useRegister } from "./register.mutation";

type RegisterFormProps = {
  redirect?: string;
  /**
   * The address an invitation was sent to. Only that account can accept it,
   * so the field is filled in and fixed.
   */
  invitedEmail?: string;
};

export function RegisterForm({ redirect, invitedEmail }: RegisterFormProps) {
  const { mutateAsync } = useRegister();
  const socialSignIn = useSocialSignIn();

  const form = useAppForm({
    ...registerFormOptions,
    defaultValues: { email: invitedEmail ?? "", name: "", password: "" },
    onSubmit: async ({ value }) => {
      socialSignIn.reset();

      await mutateAsync({
        email: value.email,
        name: value.name,
        password: value.password,
        redirect,
      });
    },
  });

  useDesktopAutoFocus("name");

  return (
    <form
      className="flex flex-col gap-5"
      // The fields show their own errors; the browser's bubbles would cover them.
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        event.stopPropagation();

        try {
          await form.handleSubmit();
        } catch (error) {
          // Mutation toasts own request errors; Form retains the failed draft.
          if (!(error instanceof ApiError)) {
            throw error;
          }
        }
      }}
    >
      {socialSignIn.error ? (
        <FormAlert title={socialSignIn.error.message} tone="error" />
      ) : null}

      <SocialSignInButtons
        onSelect={(provider) => socialSignIn.mutate({ provider, redirect })}
        pendingProvider={
          socialSignIn.isPending ? socialSignIn.variables.provider : null
        }
      />

      <FieldSeparator>or</FieldSeparator>

      <FieldGroup>
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField
              autoComplete="name"
              label="Full name"
              placeholder="Mara Petrov"
            />
          )}
        />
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
              label="Work email"
              placeholder="mara@company.com"
              readOnly={invitedEmail !== undefined}
              type="email"
            />
          )}
        />
        <form.AppField
          name="password"
          children={(field) => (
            <field.PasswordField
              autoComplete="new-password"
              // Once the field shows its error, the error says the same thing.
              description={
                field.state.meta.isTouched &&
                !field.state.meta.isValid ? null : (
                  <PasswordLengthHint password={field.state.value} />
                )
              }
              label="Password"
              placeholder="Choose a password"
            />
          )}
        />
      </FieldGroup>

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Create account
          <ArrowRight data-icon="inline-end" />
        </form.SubmitButton>
      </form.AppForm>

      <p className="text-muted-foreground text-center text-xs">
        By continuing you agree to the{" "}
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
        .
      </p>
    </form>
  );
}
