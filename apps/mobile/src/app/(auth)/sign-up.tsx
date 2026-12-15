import { AuthScreenShell } from "@/features/auth/shared/auth-screen-shell";
import { SignUpForm } from "@/features/auth/sign-up/sign-up-form";

const SignUpScreen = () => (
  <AuthScreenShell
    title="Create your account"
    description="Use the email your brokers send delivery requests to."
  >
    <SignUpForm />
  </AuthScreenShell>
);

export default SignUpScreen;
