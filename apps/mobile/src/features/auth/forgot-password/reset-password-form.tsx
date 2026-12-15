import { useRef } from "react";
import { Pressable, View } from "react-native";
import type { TextInput } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { withForm } from "@/components/form/form-hooks";
import { AppText } from "@/components/ui/app-text";

import { resetPasswordFormOptions } from "./forgot-password-form.options";

type ResetPasswordFormProps = {
  email: string;
  error: string | null;
  onChangeEmail: () => void;
};

const defaultProps: ResetPasswordFormProps = {
  email: "",
  error: null,
  onChangeEmail: (): void => undefined,
};

export const ResetPasswordForm = withForm({
  ...resetPasswordFormOptions,
  props: defaultProps,
  // oxlint-disable-next-line func-name-matching -- This form render callback owns the native input refs.
  render: function ResetPasswordForm({ form, email, error, onChangeEmail }) {
    const passwordRef = useRef<TextInput>(null);
    const confirmPasswordRef = useRef<TextInput>(null);

    return (
      <View className="gap-y-4">
        <View className="bg-raised rounded-panel px-4 py-3">
          <AppText className="text-muted-foreground text-label">
            We sent a 6-digit code to{" "}
            <AppText weight="semibold" className="text-foreground text-label">
              {email}
            </AppText>
            . Enter it with your new password.
          </AppText>
        </View>

        <form.AppField
          name="otp"
          children={(field) => (
            <field.TextField
              autoComplete="one-time-code"
              keyboardType="number-pad"
              label="Verification code"
              maxLength={6}
              textContentType="oneTimeCode"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          )}
        />

        <form.AppField
          name="password"
          children={(field) => (
            <field.PasswordField
              ref={passwordRef}
              autoComplete="new-password"
              label="New password"
              returnKeyType="next"
              textContentType="newPassword"
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            />
          )}
        />

        <form.AppField
          name="confirmPassword"
          children={(field) => (
            <field.PasswordField
              ref={confirmPasswordRef}
              autoComplete="new-password"
              label="Confirm password"
              returnKeyType="done"
              textContentType="newPassword"
              onSubmitEditing={() => {
                if (!form.state.isSubmitting) {
                  void form.handleSubmit();
                }
              }}
            />
          )}
        />

        {error ? <FormErrorBanner message={error} /> : null}

        <form.AppForm>
          <form.SubmitButton
            loadingTitle="Resetting..."
            title="Reset password"
          />
        </form.AppForm>

        <Pressable
          accessibilityRole="button"
          onPress={onChangeEmail}
          className="min-h-11 items-center justify-center"
        >
          <AppText weight="semibold" className="text-label">
            Use a different email
          </AppText>
        </Pressable>
      </View>
    );
  },
});
