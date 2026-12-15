import { View } from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";

import { useOnboardingStore } from "./onboarding.store";

export function OnboardingErrorScreen() {
  return (
    <SafeAreaView className="bg-background flex-1 justify-center px-6">
      <View className="gap-y-5">
        <AppText
          accessibilityRole="alert"
          weight="semibold"
          className="text-xl"
        >
          Unable to load your preferences
        </AppText>
        <AppText className="text-muted-foreground text-base">
          Your saved onboarding progress could not be read. Please try again.
        </AppText>
        <Button
          title="Retry"
          onPress={() => {
            void useOnboardingStore.persist.rehydrate();
          }}
        />
      </View>
    </SafeAreaView>
  );
}
