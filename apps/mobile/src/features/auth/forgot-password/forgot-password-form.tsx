import { useState } from "react";
import { View } from "react-native";

import { useAppForm } from "@/components/form/form-hooks";
import { AppText } from "@/components/ui/app-text";
import { AuthSwitchLink } from "@/features/auth/shared/auth-switch-link";

import {
  requestOtpFormOptions,
  resetPasswordFormOptions,
} from "./forgot-password-form.options";
import {
  useRequestPasswordResetOtp,
  useResetPasswordWithOtp,
} from "./forgot-password.mutation";
import { RequestPasswordResetForm } from "./request-password-reset-form";
import { ResetPasswordForm } from "./reset-password-form";

type PasswordResetStep = "email" | "reset" | "success";

export function ForgotPasswordForm() {
  const [step, setStep] = useState<PasswordResetStep>("email");
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const { mutateAsync: requestPasswordResetOtp } = useRequestPasswordResetOtp();
  const { mutateAsync: resetPasswordWithOtp } = useResetPasswordWithOtp();

  const requestOtpForm = useAppForm({
    ...requestOtpFormOptions,
    onSubmit: async ({ value }) => {
      setFormError(null);

      try {
        await requestPasswordResetOtp(value);
        setEmail(value.email);
        setStep("reset");
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Unable to send reset code. Please try again."
        );
      }
    },
  });

  const resetPasswordForm = useAppForm({
    ...resetPasswordFormOptions,
    onSubmit: async ({ value }) => {
      setFormError(null);

      try {
        await resetPasswordWithOtp({
          email,
          otp: value.otp,
          password: value.password,
        });

        setStep("success");
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Unable to reset password. Please try again."
        );
      }
    },
  });

  if (step === "success") {
    return (
      <View className="gap-y-6">
        <View className="bg-success-muted rounded-panel gap-y-1 px-4 py-4">
          <AppText weight="semibold" className="text-success text-body">
            Password updated
          </AppText>
          <AppText className="text-success text-label">
            You can now sign in with your new password.
          </AppText>
        </View>

        <AuthSwitchLink href="/sign-in" prompt="All set?" action="Sign in" />
      </View>
    );
  }

  if (step === "reset") {
    return (
      <ResetPasswordForm
        form={resetPasswordForm}
        email={email}
        error={formError}
        onChangeEmail={() => {
          setFormError(null);
          setStep("email");
        }}
      />
    );
  }

  return <RequestPasswordResetForm form={requestOtpForm} error={formError} />;
}
