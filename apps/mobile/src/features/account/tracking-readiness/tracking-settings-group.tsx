import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { PulsingDot } from "@/components/ui/pulsing-dot";
import { LOCATION_DISCLOSURE } from "@/features/driver/tracking/location-disclosure";
import { useLocationDisclosure } from "@/features/driver/tracking/use-location-disclosure";
import {
  openAppSettings,
  openBatterySettings,
  requestAlwaysLocation,
  useTrackingReadiness,
} from "@/features/driver/tracking/use-tracking-readiness";
import type {
  LocationAccess,
  RecordingReadiness,
} from "@/features/driver/tracking/use-tracking-readiness";
import { openLegalDocumentFromTap } from "@/features/legal/open-legal-document";

import { AccountSection } from "../account-section";
import { AutoStartRow } from "./auto-start-row";

const locationLabels: Record<LocationAccess, string> = {
  always: "Always",
  while_using: "While using",
  off: "Off",
};

const recordingLabels: Record<RecordingReadiness, string> = {
  recording: "Sharing now",
  ready: "Ready",
  needs_location: "Needs “Always” location",
  services_off: "Location services off",
  unsupported: "Not available in this build",
};

/** What background recording depends on, with a way to fix each in Settings. */
export function TrackingSettingsGroup({ accountId }: { accountId: string }) {
  const { state, refresh } = useTrackingReadiness();
  const afterLocationDisclosure = useLocationDisclosure();

  if (state.status === "loading") {
    return (
      <AccountSection title="Tracking">
        <ListRow position="only" title="Checking this phone…" />
      </AccountSection>
    );
  }

  if (state.status === "failed") {
    return (
      <AccountSection title="Tracking">
        <ListRow
          position="only"
          title="Couldn’t read tracking status"
          subtitle="Open Settings to check location access."
          onPress={() => {
            void openAppSettings();
          }}
        />
      </AccountSection>
    );
  }

  const { location, batteryOptimization, recording } = state.readiness;

  async function fixTracking(setting: "battery" | "location") {
    if (setting === "battery") {
      await openBatterySettings();

      return;
    }

    await afterLocationDisclosure({
      access: "always",
      proceed: async () => {
        await requestAlwaysLocation();
        await refresh();
      },
    });
  }

  const isReady = recording === "ready" || recording === "recording";

  return (
    <AccountSection title="Tracking">
      {batteryOptimization === "restricted" || location !== "always" ? (
        <TrackingWarning
          message={
            location === "always"
              ? "Android may pause location sharing to save battery, leaving gaps on the broker’s map."
              : "Location isn’t set to “Allow all the time”, so sharing stops when the screen turns off."
          }
          actionLabel={
            location === "always" ? "Fix battery setting" : "Allow location"
          }
          onPress={() => {
            void fixTracking(location === "always" ? "battery" : "location");
          }}
        />
      ) : null}
      <ListRow
        position="first"
        title="Location access"
        subtitle={
          location === "always"
            ? undefined
            : "“Always” lets recording continue with the screen off."
        }
        value={locationLabels[location]}
        accessibilityRole={location === "always" ? undefined : "button"}
        onPress={
          location === "always"
            ? undefined
            : () => {
                void openAppSettings();
              }
        }
      />
      {batteryOptimization === null ? null : (
        <ListRow
          position="middle"
          title="Battery"
          value={
            batteryOptimization === "restricted" ? "Restricted" : "Unrestricted"
          }
          accessibilityRole={
            batteryOptimization === "restricted" ? "button" : undefined
          }
          onPress={
            batteryOptimization === "restricted"
              ? () => {
                  void openBatterySettings();
                }
              : undefined
          }
        />
      )}
      <ListRow
        position={accountId ? "middle" : "last"}
        title="Location sharing"
        value={isReady ? undefined : recordingLabels[recording]}
        trailing={
          isReady ? (
            <View className="flex-row items-center gap-x-2">
              <PulsingDot />
              <AppText className="text-body text-muted-foreground">
                {recordingLabels[recording]}
              </AppText>
            </View>
          ) : undefined
        }
      />
      {accountId ? <AutoStartRow accountId={accountId} /> : null}
      <TrackingDisclosureNote />
    </AccountSection>
  );
}

/** Who sees the driver's location and for how long, as the disclosure said. */
function TrackingDisclosureNote() {
  return (
    <View className="gap-y-1.5 px-1 pt-3">
      <AppText className="text-meta text-muted-foreground">
        {LOCATION_DISCLOSURE.collection} {LOCATION_DISCLOSURE.audience}{" "}
        {LOCATION_DISCLOSURE.retention}
      </AppText>
      <AppText
        accessibilityRole="link"
        weight="semibold"
        className="text-meta text-foreground"
        onPress={() => {
          void openLegalDocumentFromTap("privacy");
        }}
      >
        Read the privacy policy
      </AppText>
    </View>
  );
}

type TrackingWarningProps = {
  message: string;
  actionLabel: string;
  onPress: () => void;
};

/** The setting most likely to break location sharing, put first with its fix. */
function TrackingWarning({
  message,
  actionLabel,
  onPress,
}: TrackingWarningProps) {
  return (
    <View
      accessibilityRole="alert"
      className="bg-warning-muted rounded-group mb-3 gap-y-3 p-4"
    >
      <AppText weight="medium" className="text-warning text-label">
        {message}
      </AppText>
      <Button title={actionLabel} onPress={onPress} />
    </View>
  );
}
