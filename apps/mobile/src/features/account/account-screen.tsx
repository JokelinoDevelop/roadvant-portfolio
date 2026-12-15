import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Link } from "expo-router";
import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { FormErrorBanner } from "@/components/form/form-error-banner";
import { useFloatingTabBarClearance } from "@/components/navigation/floating-tab-bar";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { useSession } from "@/features/auth/hooks/use-session";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { driverKeys } from "@/features/driver/driver.keys";
import { useTrackingReadiness } from "@/features/driver/tracking/use-tracking-readiness";
import { useOnboardingStore } from "@/features/onboarding/onboarding.store";
import { useThemeColors } from "@/lib/theme-colors";

import { AccountHeader } from "./account-header";
import { AccountSection } from "./account-section";
import { AppearanceRow } from "./appearance/appearance-row";
import { DriverStatsTiles } from "./driver-stats-tiles";
import { LegalSection } from "./legal-section";
import { NotificationsRow } from "./notifications-row";
import { PhoneNumberSection } from "./phone-number/phone-number-section";
import { TrackingSettingsGroup } from "./tracking-readiness/tracking-settings-group";

export function AccountScreen() {
  const colors = useThemeColors();

  const { data: session, error, isRefetching, refetch } = useSession();
  const client = useQueryClient();
  const { resetOnboarding } = useOnboardingStore();
  const tabBarClearance = useFloatingTabBarClearance();
  const [isPulling, setIsPulling] = useState(false);

  const { mutate: signOut, isPending: isSigningOut } = useSignOut();
  const showDialog = useAppDialog();
  const { state: tracking } = useTrackingReadiness();

  const isSharingLocation =
    tracking.status === "ready" && tracking.readiness.recording === "recording";

  const userId = session?.user.id ?? "";

  async function refreshAccount() {
    setIsPulling(true);

    try {
      await Promise.all([
        client.refetchQueries({ queryKey: driverKeys.stats(userId) }),
        refetch({ query: { disableCookieCache: true } }),
      ]);
    } finally {
      setIsPulling(false);
    }
  }

  return (
    <SafeAreaView
      className="bg-background flex-1"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ paddingBottom: tabBarClearance }}
        refreshControl={
          <RefreshControl
            refreshing={isPulling}
            onRefresh={() => {
              void refreshAccount();
            }}
            tintColor={colors.foreground}
          />
        }
      >
        <View className="gap-y-6 px-4 pt-6">
          {session ? (
            <View className="px-1">
              <AccountHeader user={session.user} />
            </View>
          ) : null}

          {userId ? <DriverStatsTiles userId={userId} /> : null}

          {session && error ? (
            <View className="gap-y-2.5">
              <FormErrorBanner message="Unable to refresh your account. Check your connection and try again." />
              <Button
                variant="secondary"
                disabled={isRefetching}
                title={isRefetching ? "Refreshing..." : "Refresh account"}
                onPress={() => refetch({ query: { disableCookieCache: true } })}
              />
            </View>
          ) : null}

          {session?.user.emailVerified ? null : (
            <Link href="/verify-email" asChild>
              <Button accessibilityRole="link" title="Verify email" />
            </Link>
          )}

          <TrackingSettingsGroup accountId={userId} />

          <PhoneNumberSection user={session?.user} />

          <AccountSection title="App">
            <NotificationsRow />
            <AppearanceRow />
            <ListRow
              position="last"
              title="Help and support"
              accessibilityRole="button"
              onPress={() =>
                showDialog({
                  title: "Help and support",
                  message:
                    "For questions about a load, contact the broker who sent it. Their name is on every request.",
                  actions: [],
                  cancelLabel: "OK",
                })
              }
            />
          </AccountSection>

          <LegalSection />

          <View className="gap-y-3">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isSigningOut }}
              disabled={isSigningOut}
              onPress={confirmSignOut}
              className="bg-surface rounded-group active:bg-raised min-h-14 flex-row items-center gap-x-3 px-4"
            >
              <LogOut color={colors.destructive} size={20} strokeWidth={1.8} />
              <AppText weight="semibold" className="text-body text-destructive">
                {isSigningOut ? "Signing out…" : "Sign out"}
              </AppText>
            </Pressable>
            <AppText
              tabular
              className="text-caption text-muted-foreground text-center"
            >
              Version {Constants.expoConfig?.version ?? "unknown"}
            </AppText>
            {__DEV__ ? (
              <Pressable
                accessibilityRole="button"
                onPress={confirmRestartOnboarding}
                className="min-h-11 items-center justify-center"
              >
                <AppText className="text-caption text-muted-foreground underline">
                  Restart onboarding (development)
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  function confirmRestartOnboarding() {
    showDialog({
      title: "Restart onboarding?",
      message: "You'll see the welcome pages again on the next screen.",
      actions: [
        { label: "Restart", tone: "primary", onPress: resetOnboarding },
      ],
      cancelLabel: "Cancel",
    });
  }

  function confirmSignOut() {
    showDialog({
      title: "Sign out?",
      message: isSharingLocation
        ? "You're sharing your location on an active delivery. Signing out stops it, and the broker stops seeing your truck."
        : "You'll need your email and password to sign back in.",
      actions: [
        {
          label: isSharingLocation ? "Stop sharing and sign out" : "Sign out",
          tone: "destructive",
          onPress: () => signOut(),
        },
      ],
      cancelLabel: "Cancel",
    });
  }
}
