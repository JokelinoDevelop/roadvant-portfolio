import { LoadingScreen } from "@/components/loading-screen";
import { VerifyPhoneForm } from "@/features/account/phone-number/verify-phone-form";
import { useSession } from "@/features/auth/hooks/use-session";

import { SetupStepShell } from "./setup-step-shell";
import { useSignUpSetupStore } from "./sign-up-setup.store";

/**
 * Last setup step: the one SMS a driver normally receives. Verifying or
 * skipping ends setup, and the root navigator opens the app.
 */
export function SetupPhoneScreen() {
  const { data: session } = useSession();
  const finishSetup = useSignUpSetupStore((state) => state.finishSetup);

  if (!session) {
    return <LoadingScreen />;
  }

  const verifiedPhone = session.user.phoneNumberVerified
    ? (session.user.phoneNumber ?? null)
    : null;

  return (
    <SetupStepShell
      progress="Step 2 of 2"
      title="Add your phone"
      next={{ kind: verifiedPhone ? "continue" : "skip", onPress: finishSetup }}
    >
      <VerifyPhoneForm verifiedPhone={verifiedPhone} onVerified={finishSetup} />
    </SetupStepShell>
  );
}
