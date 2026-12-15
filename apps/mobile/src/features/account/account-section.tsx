import type { ReactNode } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

type AccountSectionProps = { title: string; children: ReactNode };

export function AccountSection({ title, children }: AccountSectionProps) {
  return (
    <View className="gap-y-2.5">
      <AppText
        accessibilityRole="header"
        weight="semibold"
        className="text-section px-1"
      >
        {title}
      </AppText>
      <View>{children}</View>
    </View>
  );
}
