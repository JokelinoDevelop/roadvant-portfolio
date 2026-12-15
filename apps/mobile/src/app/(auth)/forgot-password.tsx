import { View } from "react-native";

import { ForgotPasswordForm } from "@/features/auth/forgot-password/forgot-password-form";
import { AuthScreenShell } from "@/features/auth/shared/auth-screen-shell";

const ForgotPasswordScreen = () => (
  <AuthScreenShell
    title="Reset password"
    description="Enter your email and we'll send you a 6-digit code."
  >
    <View className="mt-9">
      <ForgotPasswordForm />
    </View>
  </AuthScreenShell>
);

export default ForgotPasswordScreen;
