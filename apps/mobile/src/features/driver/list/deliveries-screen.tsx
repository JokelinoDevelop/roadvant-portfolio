import { useState } from "react";
import { View } from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { SegmentedControl } from "@/components/ui/segmented-control";

import { DriverListScreen } from "./driver-list-screen";

const deliveryViews = [
  { value: "active", label: "Active" },
  { value: "history", label: "History" },
] as const;

type DeliveryView = (typeof deliveryViews)[number]["value"];

export function DeliveriesScreen() {
  const [listView, setListView] = useState<DeliveryView>("active");

  return (
    <SafeAreaView
      className="bg-background flex-1"
      edges={["top", "left", "right"]}
    >
      <DriverListScreen
        listView={listView}
        header={
          <View className="flex-row items-end justify-between gap-3 px-5 pt-4 pb-[22px]">
            <AppText
              accessibilityRole="header"
              weight="semibold"
              numberOfLines={1}
              adjustsFontSizeToFit
              className="text-hero shrink"
            >
              Deliveries
            </AppText>
            <SegmentedControl
              accessibilityLabel="Delivery lists"
              options={deliveryViews}
              value={listView}
              onChange={setListView}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}
