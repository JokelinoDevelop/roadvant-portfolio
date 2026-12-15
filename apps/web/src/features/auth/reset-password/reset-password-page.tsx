import { Link, useSearch } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { FormAlert } from "@/components/app/form-alert";
import { Button } from "@/components/ui/button";
import { AuthHeading } from "@/features/auth/auth-split-layout";
import { ResetPasswordForm } from "@/features/auth/reset-password/reset-password-form";

type Step = "reset-password" | "success";

export function ResetPasswordPage() {
  const { error, token } = useSearch({
    from: "/(auth)/reset-password",
  });

  const [step, setStep] = useState<Step>("reset-password");

  if (error === "INVALID_TOKEN" || !token) {
    return (
      <>
        <AuthHeading title="Reset password" />
        <FormAlert
          title="This reset link is invalid or has expired."
          tone="error"
        >
          Ask for a new one below.
        </FormAlert>
        <Button
          className="w-full"
          nativeButton={false}
          render={<Link to="/forgot-password" />}
          size="lg"
        >
          Request a new link
          <ArrowRight data-icon="inline-end" />
        </Button>
      </>
    );
  }

  if (step === "success") {
    return (
      <>
        <AuthHeading
          description="Your password has been reset. Sign in with the new one."
          title="Password updated"
        />
        <Button
          className="w-full"
          nativeButton={false}
          render={<Link to="/" />}
          size="lg"
        >
          Continue to sign in
          <ArrowRight data-icon="inline-end" />
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        description="Choose a new password for your account."
        title="Reset password"
      />
      <ResetPasswordForm onSuccess={() => setStep("success")} token={token} />
    </>
  );
}
