import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

type FormErrorBannerProps = {
  message: string;
};

export function FormErrorBanner({ message }: FormErrorBannerProps) {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      className="bg-destructive-muted rounded-panel px-4 py-3"
    >
      <AppText selectable className="text-label text-destructive">
        {message}
      </AppText>
    </View>
  );
}
