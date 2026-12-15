import { View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { withForm } from "@/components/form/form-hooks";
import { AuthSwitchLink } from "@/features/auth/shared/auth-switch-link";

import { requestOtpFormOptions } from "./forgot-password-form.options";

type RequestPasswordResetFormProps = { error: string | null };
const defaultProps: RequestPasswordResetFormProps = { error: null };

export const RequestPasswordResetForm = withForm({
  ...requestOtpFormOptions,
  props: defaultProps,
  // oxlint-disable-next-line func-name-matching -- Name the form component in React DevTools.
  render: function RequestPasswordResetForm({ form, error }) {
    return (
      <View className="gap-y-4">
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              autoComplete="email"
              keyboardType="email-address"
              label="Email"
              returnKeyType="send"
              textContentType="emailAddress"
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
            loadingTitle="Sending..."
            title="Send reset code"
          />
        </form.AppForm>

        <AuthSwitchLink
          href="/sign-in"
          prompt="Remembered it?"
          action="Sign in"
        />
      </View>
    );
  },
});
