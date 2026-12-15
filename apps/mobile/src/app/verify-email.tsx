import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { LoadingScreen } from "@/components/loading-screen";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { useSession } from "@/features/auth/hooks/use-session";
import { VerifyEmailForm } from "@/features/auth/verify-email/verify-email-form";

export default function VerifyEmailScreen() {
  const { data: session } = useSession();

  if (!session) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaView
      className="bg-surface flex-1"
      edges={["bottom", "left", "right"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow px-6 pt-8 pb-8"
        >
          <View className="gap-y-8">
            <AppText
              accessibilityRole="header"
              weight="semibold"
              className="text-hero"
            >
              Verify your email
            </AppText>
            <VerifyEmailForm
              key={session.user.email}
              userId={session.user.id}
              email={session.user.email}
              verified={session.user.emailVerified}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
