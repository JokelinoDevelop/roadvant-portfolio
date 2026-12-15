import { AuthScreenShell } from "@/features/auth/shared/auth-screen-shell";
import { SignInForm } from "@/features/auth/sign-in/sign-in-form";

const SignInScreen = () => (
  <AuthScreenShell
    title="Welcome back"
    description="Sign in with the email your brokers send delivery requests to."
  >
    <SignInForm />
  </AuthScreenShell>
);

export default SignInScreen;
