import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";

type SetupStepShellProps = {
  /** e.g. "Step 1 of 2"; omitted when setup has a single step. */
  progress: string | null;
  title: string;
  children: ReactNode;
  /** Primary "Continue" once the step is done, otherwise a quiet skip. */
  next: { kind: "continue" | "skip"; onPress: () => void };
};

/** Layout for the steps a driver sees right after creating an account. */
export function SetupStepShell({
  progress,
  title,
  children,
  next,
}: SetupStepShellProps) {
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
          <View className="gap-y-2.5">
            {progress ? (
              <AppText
                weight="semibold"
                className="text-muted-foreground text-label"
              >
                {progress}
              </AppText>
            ) : null}
            <AppText
              accessibilityRole="header"
              weight="semibold"
              className="text-hero"
            >
              {title}
            </AppText>
          </View>
          <View className="mt-8">{children}</View>
          <View className="mt-auto pt-8">
            {next.kind === "continue" ? (
              <Button
                size="large"
                title="Continue"
                onPress={() => next.onPress()}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                className="min-h-12 items-center justify-center"
                onPress={() => next.onPress()}
              >
                <AppText
                  weight="semibold"
                  className="text-muted-foreground text-label"
                >
                  Skip for now
                </AppText>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
