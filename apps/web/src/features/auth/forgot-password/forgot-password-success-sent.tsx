import { ArrowLeft, RotateCw } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { AppButton } from "@/components/app/app-button";
import { AuthHeading } from "@/features/auth/auth-split-layout";

import { useForgotPassword } from "./forgot-password-mutation";
import type { Step } from "./forgot-password-page";

type ForgotPasswordSuccessSentProps = {
  email: string;
  setStep: Dispatch<SetStateAction<Step>>;
};

export function ForgotPasswordSuccessSent({
  email,
  setStep,
}: ForgotPasswordSuccessSentProps) {
  const { mutate, isPending } = useForgotPassword();

  return (
    <>
      <AuthHeading
        description={
          <>
            If an account uses{" "}
            <span className="text-foreground font-medium break-words">
              {email}
            </span>
            , a link to reset its password is on its way.
          </>
        }
        title="Check your email"
      />

      <div className="bg-wash border-border text-control rounded-lg border px-3.5 py-3">
        <p className="font-medium">No email after a few minutes?</p>
        <ul className="text-muted-foreground mt-1 list-disc pl-4">
          <li>Check your spam or junk folder</li>
          <li>Make sure the address above is right</li>
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <AppButton
          className="w-full"
          isLoading={isPending}
          onClick={handleResendEmail}
          size="lg"
          variant="outline"
        >
          {isPending ? null : <RotateCw data-icon="inline-start" />}
          Send the email again
        </AppButton>

        <AppButton
          className="w-full"
          onClick={handleBack}
          size="lg"
          variant="ghost"
        >
          <ArrowLeft data-icon="inline-start" />
          Use a different email
        </AppButton>
      </div>
    </>
  );

  function handleResendEmail() {
    mutate({ email });
  }

  function handleBack() {
    setStep("forgot-password");
  }
}
