import { useState } from "react";

import { AuthHeading } from "@/features/auth/auth-split-layout";
import { ForgotPasswordForm } from "@/features/auth/forgot-password/forgot-password-form";
import type { ForgotPasswordFormValue } from "@/features/auth/forgot-password/forgot-password-form.options";
import { ForgotPasswordSuccessSent } from "@/features/auth/forgot-password/forgot-password-success-sent";

export type Step = "forgot-password" | "success-sent";

type ForgotPasswordPageProps = {
  /** What was already typed on the sign-in page. */
  initialEmail?: string;
};

export function ForgotPasswordPage({ initialEmail }: ForgotPasswordPageProps) {
  const [step, setStep] = useState<Step>("forgot-password");
  const [email, setEmail] = useState(initialEmail ?? "");

  if (step === "success-sent") {
    return <ForgotPasswordSuccessSent email={email} setStep={setStep} />;
  }

  return (
    <>
      <AuthHeading
        description="Enter your email and we will send you a link to choose a new password."
        title="Reset your password"
      />
      <ForgotPasswordForm
        initialEmail={email}
        onSuccess={handleForgotPasswordSuccess}
      />
    </>
  );

  function handleForgotPasswordSuccess(value: ForgotPasswordFormValue) {
    setEmail(value.email);
    setStep("success-sent");
  }
}
