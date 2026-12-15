import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { useFonts } from "expo-font";
import { SplashScreen } from "expo-router";
import { useEffect } from "react";
import type { PropsWithChildren } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { LoadingScreen } from "@/components/loading-screen";

import { fontFamilies } from "./fonts";

type AppFontsProps = PropsWithChildren<{ onRetry: () => void }>;

export function AppFonts({ children, onRetry }: AppFontsProps) {
  const [loaded, error] = useFonts({
    [fontFamilies.regular]: Geist_400Regular,
    [fontFamilies.medium]: Geist_500Medium,
    [fontFamilies.semibold]: Geist_600SemiBold,
  });

  useEffect(() => {
    if (error && Platform.OS !== "web") {
      void SplashScreen.hideAsync();
    }
  }, [error]);

  if (error) {
    return (
      <View className="bg-background flex-1 items-center justify-center gap-4 p-6">
        <Text
          accessibilityRole="alert"
          className="text-foreground text-body text-center"
        >
          Unable to load the app’s fonts.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          className="bg-primary min-h-12 justify-center rounded-full px-6"
        >
          <Text className="text-primary-foreground text-body">Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!loaded) {
    return Platform.OS === "web" ? <LoadingScreen /> : null;
  }

  return children;
}
