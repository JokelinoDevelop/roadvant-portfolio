import { View } from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/ui/illustration";

type SessionErrorScreenProps = { onRetry: () => void };

export function SessionErrorScreen({ onRetry }: SessionErrorScreenProps) {
  return (
    <SafeAreaView className="bg-background flex-1">
      {/* SafeAreaView owns its padding for the insets; spacing lives inside. */}
      <View className="flex-1 justify-center gap-y-5 px-6">
        {/* Centred like EmptyState: the art carries its own side margins. */}
        <View className="items-center">
          <Illustration name="session-error" />
        </View>
        <View className="gap-y-2">
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className="text-title text-center"
          >
            Can’t reach Roadvant
          </AppText>
          <AppText className="text-body text-muted-foreground text-center">
            We couldn’t check your account. Check your connection and try again.
          </AppText>
        </View>
        <Button title="Try again" onPress={onRetry} />
      </View>
    </SafeAreaView>
  );
}
