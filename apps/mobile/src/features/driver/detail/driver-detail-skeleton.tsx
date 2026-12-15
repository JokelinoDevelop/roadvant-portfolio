import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";

/** The request detail's shape while it loads: route, rate, then the stops. */
export function DriverDetailSkeleton() {
  return (
    <View
      accessible
      accessibilityLabel="Loading details"
      accessibilityRole="progressbar"
      className="gap-y-6"
    >
      <View className="gap-y-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-11 w-36" />
        <Skeleton className="h-4 w-48" />
      </View>
      <View className="border-border border-t" />
      {[0, 1, 2].map((placeholder) => (
        <View key={placeholder} className="flex-row gap-x-4">
          <Skeleton className="h-6 w-6 rounded-full" />
          <View className="flex-1 gap-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-56" />
          </View>
        </View>
      ))}
    </View>
  );
}
