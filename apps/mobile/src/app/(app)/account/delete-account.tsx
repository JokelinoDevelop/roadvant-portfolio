import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";

import { LoadingScreen } from "@/components/loading-screen";
import { SafeAreaView } from "@/components/safe-area-view";
import { DeleteAccountScreen } from "@/features/account/delete-account/delete-account-screen";
import { useSession } from "@/features/auth/hooks/use-session";

export default function DeleteAccountRoute() {
  const { data: session } = useSession();

  if (!session) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaView
      className="bg-background flex-1"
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
          <DeleteAccountScreen userId={session.user.id} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
