import { useQuery } from "@tanstack/react-query";
import { SplashScreen, Stack } from "expo-router";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, useState } from "react";
import { Platform, StatusBar, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import "./global.css";
import "@/lib/api-client";
// Registers the background location task before any screen mounts (headless launches included).
import "@/features/driver/tracking/tracking-task";
import "@/features/driver/tracking/tracking-proximity-task";
import "@/features/driver/tracking/tracking-wake-task";
// Applies the saved light/dark choice before the first screen paints.
import "@/features/account/appearance/appearance.store";
import Toast from "react-native-toast-message";

import { AppDialogProvider } from "@/components/dialog/app-dialog-provider";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/features/auth/hooks/use-session";
import { SessionErrorScreen } from "@/features/auth/session-error-screen";
import {
  isAccountInSetup,
  useSignUpSetupStore,
} from "@/features/auth/sign-up/sign-up-setup.store";
import { listenForProofUploads } from "@/features/driver/proof/proof-upload-triggers";
import { listenForTrackingSync } from "@/features/driver/tracking/tracking-sync-triggers";
import { readCachedAcceptance } from "@/features/legal/legal-acceptance-cache";
import { legalQueries } from "@/features/legal/legal.queries";
import { selectRootStack } from "@/features/legal/select-root-stack";
import { OnboardingErrorScreen } from "@/features/onboarding/onboarding-error-screen";
import { useOnboardingStore } from "@/features/onboarding/onboarding.store";
import { AppFonts } from "@/lib/app-fonts";
import { QueryProvider } from "@/lib/tanstack-query/query-provider";
import { useThemeColors } from "@/lib/theme-colors";

const isWeb = Platform.OS === "web";

if (!isWeb) {
  SplashScreen.preventAutoHideAsync();
}

listenForTrackingSync();
listenForProofUploads();

function RootNavigator() {
  const { hasCompletedOnboarding, hydrationStatus } = useOnboardingStore();
  const setupEmail = useSignUpSetupStore((state) => state.setupEmail);

  const { data: session, isPending, error, refetch } = useSession();

  const isLoggedIn = !!session;
  const isSettingUp = isAccountInSetup(setupEmail, session?.user.email);

  const userId = session?.user.id ?? "";

  const legalAcceptance = useQuery({
    ...legalQueries.acceptance(userId),
    enabled: isLoggedIn && !isSettingUp,
  });

  // Until the server answers (or while offline), a driver this phone saw
  // accept may open the app; nobody is let in on a cached "no".
  const acceptedOnThisPhone = useMemo(
    () => isLoggedIn && readCachedAcceptance(userId),
    [isLoggedIn, userId]
  );

  const rootStack = selectRootStack({
    hasAcceptedCurrentTerms:
      legalAcceptance.data?.hasAcceptedCurrent ??
      (acceptedOnThisPhone ? true : null),
    hasCompletedOnboarding,
    isLoggedIn,
    isSettingUp,
  });

  useEffect(() => {
    if (hydrationStatus !== "loading" && !isWeb) {
      void SplashScreen.hideAsync();
    }
  }, [hydrationStatus]);

  if (hydrationStatus === "loading" && !isWeb) {
    return null;
  }

  if (hydrationStatus === "error" && !isWeb) {
    return <OnboardingErrorScreen />;
  }

  if (isPending) {
    return <LoadingScreen />;
  }

  if (!session && error && error.status !== 401) {
    return <SessionErrorScreen onRetry={() => refetch()} />;
  }

  if (rootStack === null && legalAcceptance.isError) {
    return <SessionErrorScreen onRetry={() => legalAcceptance.refetch()} />;
  }

  if (rootStack === null) {
    return <LoadingScreen />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      {/* Sign-up starts setup before its session arrives, so a new account opens here rather than in the app. */}
      <Stack.Protected guard={rootStack === "setup"}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      {/* Google sign-ups, existing drivers and new terms versions stop here before the app. */}
      <Stack.Protected guard={rootStack === "legal"}>
        <Stack.Screen name="legal" />
      </Stack.Protected>
      <Stack.Protected guard={rootStack === "app"}>
        <Stack.Screen name="(app)" />
        <Stack.Screen
          name="verify-email"
          options={{ headerShown: true, title: "Email verification" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={rootStack === "auth"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={rootStack === "onboarding"}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const colors = useThemeColors();
  const [fontAttempt, setFontAttempt] = useState(0);

  // The window behind the edge-to-edge system bars follows the theme too.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppFonts
        key={fontAttempt}
        onRetry={() => setFontAttempt((attempt) => attempt + 1)}
      >
        <QueryProvider>
          <AppDialogProvider>
            <RootNavigator />
          </AppDialogProvider>
          <StatusBar
            barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          />
          <Toast topOffset={insets.top + 8} />
        </QueryProvider>
      </AppFonts>
    </GestureHandlerRootView>
  );
}
