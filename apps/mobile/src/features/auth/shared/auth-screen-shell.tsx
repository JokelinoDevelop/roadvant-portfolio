import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { BrandMark } from "@/components/ui/brand-mark";

type AuthScreenShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** The signed-out screen layout: brand tile, hero title, then the form. */
export function AuthScreenShell({
  title,
  description,
  children,
}: AuthScreenShellProps) {
  return (
    <SafeAreaView className="bg-surface flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow px-6 pt-12 pb-6"
        >
          <BrandMark />
          <View className="mt-9 gap-y-2.5">
            <AppText
              accessibilityRole="header"
              weight="semibold"
              className="text-hero"
            >
              {title}
            </AppText>
            <AppText className="text-muted-foreground text-[16px] leading-[23px]">
              {description}
            </AppText>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
