import type { LucideIcon } from "lucide-react-native";
import { BatteryCharging, Bell, Check, MapPin } from "lucide-react-native";
import { Pressable, View } from "react-native";
import Toast from "react-native-toast-message";

import { AppText } from "@/components/ui/app-text";
import { useLocationDisclosure } from "@/features/driver/tracking/use-location-disclosure";
import {
  openBatterySettings,
  requestAlwaysLocation,
  useTrackingReadiness,
} from "@/features/driver/tracking/use-tracking-readiness";
import { requestPushPermission } from "@/features/notifications/push-notifications";
import { usePushPermission } from "@/features/notifications/use-push-permission";
import { logger } from "@/lib/logger";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

/**
 * The last onboarding page: what location sharing and notifications need
 * from this phone, with a way to grant each. Nothing here blocks the driver;
 * Account shows the same status later.
 */
export function OnboardingPermissions() {
  const { state, refresh } = useTrackingReadiness();
  const readiness = state.status === "ready" ? state.readiness : null;
  const notifications = usePushPermission();
  const afterLocationDisclosure = useLocationDisclosure();

  return (
    <View className="gap-y-3">
      <PermissionRow
        icon={Bell}
        title="Notifications"
        description="Get new load requests and messages from your broker."
        isDone={notifications.permission === "granted"}
        actionLabel="Allow"
        onPress={async () => {
          await requestPushPermission();
          await notifications.refresh();
        }}
      />
      <PermissionRow
        icon={MapPin}
        title="Location: Allow all the time"
        description="So sharing keeps going with the screen off, only during a delivery you start."
        isDone={readiness?.location === "always"}
        actionLabel="Allow"
        onPress={() =>
          afterLocationDisclosure({
            access: "always",
            proceed: async () => {
              await requestAlwaysLocation();
              await refresh();
            },
          })
        }
      />
      {/* Android only; hidden until known so iOS never flashes it. */}
      {!readiness || readiness.batteryOptimization === null ? null : (
        <PermissionRow
          icon={BatteryCharging}
          title="Battery: Unrestricted"
          description="Android pauses restricted apps to save battery, which leaves gaps on the broker’s map."
          isDone={readiness?.batteryOptimization === "unrestricted"}
          actionLabel="Fix"
          onPress={openBatterySettings}
        />
      )}
    </View>
  );
}

type PermissionRowProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  isDone: boolean;
  actionLabel: string;
  onPress: () => Promise<void>;
};

function PermissionRow({
  icon: Icon,
  title,
  description,
  isDone,
  actionLabel,
  onPress,
}: PermissionRowProps) {
  const colors = useThemeColors();

  return (
    <View className="bg-surface border-border rounded-group flex-row items-center gap-x-3 border p-4">
      <View
        className={cn(
          "h-10 w-10 items-center justify-center rounded-full",
          isDone ? "bg-success-muted" : "bg-chip"
        )}
      >
        {isDone ? (
          <Check color={colors.success} size={18} strokeWidth={2.6} />
        ) : (
          <Icon color={colors.foreground} size={18} strokeWidth={1.8} />
        )}
      </View>
      <View className="min-w-0 flex-1 gap-y-0.5">
        <AppText weight="semibold" className="text-label">
          {title}
        </AppText>
        <AppText className="text-meta text-muted-foreground">
          {description}
        </AppText>
      </View>
      {isDone ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}: ${title}`}
          onPress={() => {
            void runSafely(onPress, title);
          }}
          className="bg-primary min-h-10 items-center justify-center rounded-full px-4 active:opacity-80"
        >
          <AppText
            weight="semibold"
            className="text-primary-foreground text-label"
          >
            {actionLabel}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** A failed permission request or Settings hand-off is reported, not swallowed. */
async function runSafely(action: () => Promise<void>, title: string) {
  try {
    await action();
  } catch (error) {
    logger.error(`Could not complete "${title}"`, error);

    Toast.show({
      type: "error",
      text1: "That didn’t work",
      text2: "Try again, or change it later in Account.",
    });
  }
}
