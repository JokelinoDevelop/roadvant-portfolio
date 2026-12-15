import { CircleHelp } from "lucide-react-native";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { useThemeColors } from "@/lib/theme-colors";

type DriverDecisionNoticeProps = {
  message?: string;
  requiresStatusCheck: boolean;
  isChecking: boolean;
  disabled: boolean;
  onCheckStatus: () => Promise<void>;
};

export function DriverDecisionNotice({
  message,
  requiresStatusCheck,
  isChecking,
  disabled,
  onCheckStatus,
}: DriverDecisionNoticeProps) {
  const colors = useThemeColors();

  if (!message) {
    return null;
  }

  return (
    <View className="gap-y-3">
      <View
        accessibilityLiveRegion="polite"
        className="bg-raised flex-row items-start gap-x-3 rounded-xl p-4"
      >
        <CircleHelp color={colors.mutedForeground} size={20} />
        <AppText className="min-w-0 flex-1 text-sm leading-6">
          {message}
        </AppText>
      </View>
      {requiresStatusCheck ? (
        <Button
          title="Check request status"
          loading={isChecking}
          disabled={disabled}
          onPress={() => {
            void onCheckStatus();
          }}
        />
      ) : null}
    </View>
  );
}
