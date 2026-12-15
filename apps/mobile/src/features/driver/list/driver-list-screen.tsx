import { Link, useIsFocused } from "expo-router";
import { MailCheck } from "lucide-react-native";
import type { ReactElement } from "react";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { useFloatingTabBarClearance } from "@/components/navigation/floating-tab-bar";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { IllustrationName } from "@/components/ui/illustration";
import { listRowPosition } from "@/components/ui/list-row";
import type { ListRowPosition } from "@/components/ui/list-row";
import { useSession } from "@/features/auth/hooks/use-session";
import { listEntering, listExiting, listLayout } from "@/lib/motion/motion";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { formatAppointmentMonth } from "../appointments/format-appointment-day";
import { isRequestListView } from "../driver.keys";
import type { DriverListPosition, DriverListView } from "../driver.keys";
import { DriverActiveHeroCard } from "./driver-active-hero-card";
import {
  completionAppointment,
  DriverDeliveryRow,
} from "./driver-delivery-row";
import { DriverListSkeleton } from "./driver-list-skeleton";
import { DriverRequestCard } from "./driver-request-card";
import type { DriverListItem } from "./route-labels";
import { useDriverList } from "./use-driver-list";

const emptyStates = {
  requests: {
    illustration: "all-on-track",
    title: "You’re all caught up",
    message: "New requests sent to your verified email will appear here.",
  },
  expiring_soon: {
    illustration: "all-on-track",
    title: "Nothing expiring soon",
    message: "Requests that expire within a day will appear here.",
  },
  near_me: {
    illustration: "no-results",
    title: "Nothing near you",
    message: "No open requests have a first pickup within 100 miles.",
  },
  active: {
    illustration: "no-requests",
    title: "No active deliveries",
    message: "Accepted requests will appear here.",
  },
  history: {
    illustration: "no-requests",
    title: "No completed deliveries",
    message: "Your completed deliveries will appear here.",
  },
} satisfies Record<
  DriverListView,
  { illustration: IllustrationName; title: string; message: string }
>;

type DriverListItemViewProps = {
  item: DriverListItem;
  /** Neighbours in the list, for grouping history by month. */
  previous: DriverListItem | undefined;
  next: DriverListItem | undefined;
  index: number;
  count: number;
  listView: DriverListView;
};

/**
 * Requests render as cards. Active deliveries feature the first delivery and
 * group the rest under "Upcoming"; history is one grouped list.
 */
function DriverListItemView({
  item,
  previous,
  next,
  index,
  count,
  listView,
}: DriverListItemViewProps) {
  if (isRequestListView(listView)) {
    return <DriverRequestCard item={item} />;
  }

  if (listView === "history") {
    const month = completionMonth(item);
    const startsMonth = !previous || completionMonth(previous) !== month;
    const endsMonth = !next || completionMonth(next) !== month;

    return (
      <View>
        {startsMonth ? (
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className={cn("text-section px-1 pb-2.5", index > 0 && "pt-6")}
          >
            {month ?? "Not completed"}
          </AppText>
        ) : null}
        <DriverDeliveryRow
          item={item}
          variant="history"
          position={groupPosition(startsMonth, endsMonth)}
        />
      </View>
    );
  }

  if (index === 0) {
    return (
      <View className="gap-y-[22px]">
        <DriverActiveHeroCard item={item} />
        {count > 1 ? (
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className="text-section px-1 pb-0.5"
          >
            Upcoming
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <DriverDeliveryRow
      item={item}
      variant="upcoming"
      position={listRowPosition(index - 1, count - 1)}
    />
  );
}

type DriverListScreenProps = {
  listView: DriverListView;
  /** The driver's position; required by, and only used for, the `near_me` view. */
  position?: DriverListPosition | null;
  /** Scrolls with the list, above its rows. */
  header: ReactElement;
};

export function DriverListScreen({
  listView,
  position = null,
  header,
}: DriverListScreenProps) {
  const colors = useThemeColors();

  const { data: session } = useSession();
  const isFocused = useIsFocused();
  const tabBarClearance = useFloatingTabBarClearance();

  const needsVerification =
    isRequestListView(listView) && !session?.user.emailVerified;

  const list = useDriverList(
    session?.user.id ?? "",
    listView,
    isFocused && !needsVerification,
    position
  );

  // Rows stagger in on the list's first load only; later rows (refresh, load
  // more) simply appear, and rows that leave fade while the rest close up.
  // The flag flips once the first rows have rendered, keeping their entry.
  const [hasShownRows, setHasShownRows] = useState(false);
  const [shownListView, setShownListView] = useState(listView);

  // Switching lists (e.g. Active → History) is the new list's first load.
  if (shownListView !== listView) {
    setShownListView(listView);
    setHasShownRows(false);
  }

  const retry = (
    <Button
      title="Try again"
      disabled={list.isFetching}
      onPress={() => {
        void list.refresh();
      }}
    />
  );

  if (needsVerification) {
    return (
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: tabBarClearance }}
      >
        {header}
        <EmptyState
          icon={MailCheck}
          title="Verify your email"
          message="Verify your account email to see requests sent to you."
          action={
            <Link href="/verify-email" asChild>
              <Button title="Verify email" accessibilityRole="link" />
            </Link>
          }
        />
      </ScrollView>
    );
  }

  let emptyContent;

  if (list.isLoading) {
    emptyContent = <DriverListSkeleton listView={listView} />;
  } else if (list.error) {
    emptyContent = (
      <EmptyState
        illustration="offline"
        title="Couldn’t load this list"
        message="Check your connection, then try again."
        action={retry}
      />
    );
  } else {
    emptyContent = <EmptyState {...emptyStates[listView]} />;
  }

  return (
    <Animated.FlatList
      className="flex-1"
      itemLayoutAnimation={listLayout}
      onContentSizeChange={() => {
        if (!hasShownRows && list.items.length > 0) {
          setHasShownRows(true);
        }
      }}
      contentContainerStyle={{ paddingBottom: tabBarClearance }}
      data={list.items}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefreshing}
          onRefresh={() => {
            void list.refresh();
          }}
          tintColor={colors.foreground}
        />
      }
      renderItem={({ item, index }) => (
        <Animated.View
          entering={hasShownRows ? undefined : listEntering(index)}
          exiting={listExiting}
        >
          <View className={isRequestListView(listView) ? "px-4 pb-3" : "px-4"}>
            <DriverListItemView
              item={item}
              previous={list.items[index - 1]}
              next={list.items[index + 1]}
              index={index}
              count={list.items.length}
              listView={listView}
            />
          </View>
        </Animated.View>
      )}
      ListHeaderComponent={
        <View>
          {header}
          {list.error && list.items.length > 0 ? (
            <View className="gap-y-3 px-4 pb-4">
              <FormErrorBanner message="Unable to refresh. Your previously loaded deliveries are still shown." />
              {retry}
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={<View className="px-4">{emptyContent}</View>}
      ListFooterComponent={
        list.hasMore ? (
          <View className="px-4 pt-4">
            <Button
              variant="secondary"
              title="Load more"
              loading={list.isFetching && !list.isRefreshing}
              disabled={list.isRefreshing}
              onPress={() => list.loadMore()}
            />
          </View>
        ) : null
      }
    />
  );
}

/** History is ordered by completion, so it is grouped by the month each load was completed. */
function completionMonth(item: DriverListItem) {
  const completion = completionAppointment(item);

  return completion ? formatAppointmentMonth(completion) : null;
}

function groupPosition(isFirst: boolean, isLast: boolean): ListRowPosition {
  if (isFirst && isLast) {
    return "only";
  }

  if (isFirst) {
    return "first";
  }

  return isLast ? "last" : "middle";
}
