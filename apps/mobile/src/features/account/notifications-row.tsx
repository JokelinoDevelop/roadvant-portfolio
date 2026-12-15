import { Linking } from "react-native";
import Toast from "react-native-toast-message";

import { ListRow } from "@/components/ui/list-row";
import { requestPushPermission } from "@/features/notifications/push-notifications";
import { registerThisPhone } from "@/features/notifications/push-token";
import { usePushPermission } from "@/features/notifications/use-push-permission";
import { logger } from "@/lib/logger";

const PERMISSION_LABELS = {
  granted: "On",
  denied: "Off",
  undetermined: "Off",
} as const;

/**
 * Whether this phone shows load requests and messages. Tapping opens Settings
 * when they are on (where the driver turns them off), and otherwise asks for
 * permission, registering the phone once it is granted.
 */
export function NotificationsRow() {
  const { permission, refresh } = usePushPermission();

  async function changePermission() {
    try {
      if (permission === "granted") {
        await Linking.openSettings();

        return;
      }

      if ((await requestPushPermission()) === "granted") {
        await registerThisPhone();
      }

      await refresh();
    } catch (error) {
      logger.error("Could not change notification permission", error);

      Toast.show({
        type: "error",
        text1: "Couldn’t open notification settings",
      });
    }
  }

  return (
    <ListRow
      position="first"
      title="Notifications"
      value={permission ? PERMISSION_LABELS[permission] : undefined}
      accessibilityRole="button"
      accessibilityHint={
        permission === "granted"
          ? "Opens this app's system settings"
          : "Turns on notifications for load requests and messages"
      }
      onPress={() => {
        void changePermission();
      }}
    />
  );
}
