import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Skeleton } from "@/components/ui/skeleton";

/** The delivery screen's shape while it loads: a quiet map area under the sheet. */
export function DeliveryScreenSkeleton() {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessible
      accessibilityLabel="Loading delivery"
      accessibilityRole="progressbar"
      className="bg-raised flex-1 justify-end"
    >
      <View
        className="bg-surface border-border gap-y-4 rounded-t-[28px] border px-5 pt-3"
        style={{ paddingBottom: insets.bottom + 20 }}
      >
        <View className="bg-border h-1 w-9 self-center rounded-full" />
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-44" />
        <View className="flex-row gap-x-2 pt-1">
          <Skeleton className="h-12 flex-1 rounded-full" />
          <Skeleton className="h-12 w-12 rounded-full" />
        </View>
        <Skeleton className="h-15 rounded-full" />
      </View>
    </View>
  );
}
