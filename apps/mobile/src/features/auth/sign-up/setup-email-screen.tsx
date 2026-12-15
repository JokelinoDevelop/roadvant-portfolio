import { useRouter } from "expo-router";

import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/features/auth/hooks/use-session";
import { VerifyEmailForm } from "@/features/auth/verify-email/verify-email-form";
import { isPhoneVerificationEnabled } from "@/lib/env";

import { SetupStepShell } from "./setup-step-shell";
import { useSignUpSetupStore } from "./sign-up-setup.store";

/** First setup step: verify the email so delivery requests can match it. */
export function SetupEmailScreen() {
  const { data: session } = useSession();
  const router = useRouter();
  const finishSetup = useSignUpSetupStore((state) => state.finishSetup);

  if (!session) {
    return <LoadingScreen />;
  }

  const goToNextStep = () => {
    if (isPhoneVerificationEnabled) {
      router.push("/setup/phone");

      return;
    }

    finishSetup();
  };

  return (
    <SetupStepShell
      progress={isPhoneVerificationEnabled ? "Step 1 of 2" : null}
      title="Verify your email"
      next={{
        kind: session.user.emailVerified ? "continue" : "skip",
        onPress: goToNextStep,
      }}
    >
      <VerifyEmailForm
        key={session.user.email}
        userId={session.user.id}
        email={session.user.email}
        verified={session.user.emailVerified}
      />
    </SetupStepShell>
  );
}
