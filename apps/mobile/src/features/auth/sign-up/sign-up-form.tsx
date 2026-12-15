import { useRef, useState } from "react";
import { View } from "react-native";
import type { TextInput } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { useAppForm } from "@/components/form/form-hooks";
import { SignUpConsent } from "@/features/legal/sign-up-consent";

import { AuthSwitchLink } from "../shared/auth-switch-link";
import { SocialSignInButtons } from "../sign-in/social-sign-in-buttons";
import { signUpFormOptions } from "./sign-up-form.options";
import { useSignUp } from "./sign-up.mutation";

export function SignUpForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const { mutateAsync } = useSignUp();

  const form = useAppForm({
    ...signUpFormOptions,
    onSubmit: async ({ value }) => {
      setFormError(null);

      try {
        await mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Unable to create your account. Please try again."
        );
      }
    },
  });

  return (
    <View className="flex-1">
      <View className="mt-9 gap-y-3.5">
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField
              label="Full name"
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="next"
              textContentType="name"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
          )}
        />
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              ref={emailRef}
              label="Email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="next"
              textContentType="emailAddress"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          )}
        />
        <form.AppField
          name="password"
          children={(field) => (
            <field.PasswordField
              ref={passwordRef}
              label="Password"
              autoComplete="new-password"
              returnKeyType="done"
              textContentType="newPassword"
              onSubmitEditing={() => form.handleSubmit()}
            />
          )}
        />
        {formError ? <FormErrorBanner message={formError} /> : null}
      </View>

      <View className="mt-auto gap-y-2.5 pt-8">
        <form.AppForm>
          <form.SubmitButton
            loadingTitle="Creating account..."
            title="Create account"
            size="large"
          />
        </form.AppForm>
        <SocialSignInButtons
          onStart={() => setFormError(null)}
          onError={setFormError}
        />
        <SignUpConsent onError={setFormError} />
        <AuthSwitchLink
          href="/sign-in"
          prompt="Already have an account?"
          action="Sign in"
        />
      </View>
    </View>
  );
}
