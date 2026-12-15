import { View } from "react-native";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { isRequestListView } from "../driver.keys";
import type { DriverListView } from "../driver.keys";

/** The request card's shape: broker, route strip, money row. */
function RequestCardSkeleton() {
  return (
    <Card className="gap-y-4 p-5">
      <View className="flex-row items-center gap-x-3">
        <Skeleton className="h-9 w-9 rounded-full" />
        <View className="flex-1 gap-y-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-24" />
        </View>
        <Skeleton className="h-6 w-24 rounded-full" />
      </View>
      <View className="flex-row items-center justify-between gap-x-3">
        <View className="gap-y-1.5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-28" />
        </View>
        <Skeleton className="h-1 flex-1" />
        <View className="items-end gap-y-1.5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-28" />
        </View>
      </View>
      <View className="border-border flex-row items-center justify-between border-t pt-4">
        <Skeleton className="h-7 w-24" />
        <View className="flex-row gap-x-1.5">
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </View>
      </View>
    </Card>
  );
}

function DeliverySkeleton() {
  return (
    <Card className="gap-y-[18px] p-5">
      <Skeleton className="h-4 w-28" />
      <View className="gap-y-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-7 w-36" />
      </View>
      <Skeleton className="rounded-panel h-16" />
    </Card>
  );
}

type DriverListSkeletonProps = { listView: DriverListView };

/** Stable placeholder in the shape of the list that is loading. */
export function DriverListSkeleton({ listView }: DriverListSkeletonProps) {
  const isRequests = isRequestListView(listView);

  return (
    <View
      accessible
      accessibilityLabel={
        isRequests ? "Loading requests" : "Loading deliveries"
      }
      accessibilityRole="progressbar"
      className="gap-y-3"
    >
      {[0, 1, 2].map((placeholder) =>
        isRequests ? (
          <RequestCardSkeleton key={placeholder} />
        ) : (
          <DeliverySkeleton key={placeholder} />
        )
      )}
    </View>
  );
}
