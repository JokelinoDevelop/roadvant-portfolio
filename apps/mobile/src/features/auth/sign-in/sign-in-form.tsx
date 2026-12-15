import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import type { TextInput } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { useAppForm } from "@/components/form/form-hooks";
import { AppText } from "@/components/ui/app-text";

import { AuthSwitchLink } from "../shared/auth-switch-link";
import { signInFormOptions } from "./sign-in-form.options";
import { useSignIn } from "./sign-in.mutation";
import { SocialSignInButtons } from "./social-sign-in-buttons";

export function SignInForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);

  const { mutateAsync } = useSignIn();

  const form = useAppForm({
    ...signInFormOptions,
    onSubmit: async ({ value }) => {
      setFormError(null);

      try {
        await mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Unable to sign in. Please try again."
        );
      }
    },
  });

  return (
    <View className="flex-1">
      <View className="mt-9 gap-y-3.5">
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              label="Email"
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
              autoComplete="password"
              returnKeyType="done"
              textContentType="password"
              onSubmitEditing={() => form.handleSubmit()}
            />
          )}
        />
        <Link href="/forgot-password" asChild>
          <Pressable
            accessibilityRole="link"
            className="min-h-11 justify-center self-end"
          >
            <AppText weight="semibold" className="text-label">
              Forgot password?
            </AppText>
          </Pressable>
        </Link>
        {formError ? <FormErrorBanner message={formError} /> : null}
      </View>

      <View className="mt-auto gap-y-2.5 pt-8">
        <form.AppForm>
          <form.SubmitButton
            loadingTitle="Signing in..."
            title="Sign in"
            size="large"
          />
        </form.AppForm>
        <SocialSignInButtons
          onStart={() => setFormError(null)}
          onError={setFormError}
        />
        <AuthSwitchLink
          href="/sign-up"
          prompt="New here?"
          action="Create an account"
        />
      </View>
    </View>
  );
}
