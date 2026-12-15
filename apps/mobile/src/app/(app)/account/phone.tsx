import { useRouter } from "expo-router";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";

import { LoadingScreen } from "@/components/loading-screen";
import { SafeAreaView } from "@/components/safe-area-view";
import { VerifyPhoneForm } from "@/features/account/phone-number/verify-phone-form";
import { useSession } from "@/features/auth/hooks/use-session";

export default function PhoneNumberScreen() {
  const { data: session } = useSession();
  const router = useRouter();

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
          contentContainerClassName="flex-grow px-6 pt-8 pb-6"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-y-8">
            <Text className="text-foreground text-3xl font-semibold">
              Phone number
            </Text>
            <VerifyPhoneForm
              onVerified={() => router.back()}
              verifiedPhone={
                session.user.phoneNumberVerified
                  ? (session.user.phoneNumber ?? null)
                  : null
              }
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
