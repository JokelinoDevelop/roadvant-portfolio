import { Tabs } from "expo-router";
import { Inbox, Truck, UserRound } from "lucide-react-native";

import { FloatingTabBar } from "@/components/navigation/floating-tab-bar";
import { useSession } from "@/features/auth/hooks/use-session";
import { usePendingRequestCount } from "@/features/driver/list/use-pending-request-count";
import { useTrackingProximity } from "@/features/driver/tracking/use-tracking-proximity";
import { usePushNotifications } from "@/features/notifications/use-push-notifications";

export const unstable_settings = { initialRouteName: "requests" };

export default function AppLayout() {
  const hasPendingRequests = (usePendingRequestCount() ?? 0) > 0;
  const { data: session } = useSession();

  usePushNotifications(session?.user.id ?? "");
  useTrackingProximity(session?.user.id ?? "");

  return (
    <Tabs
      // Every tab mounts up front so the first switch never builds a screen; hidden
      // screens are frozen and skip re-renders (theme changes, refetches) until shown.
      screenOptions={{ headerShown: false, lazy: false, freezeOnBlur: true }}
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          attentionRouteNames={hasPendingRequests ? ["requests"] : []}
        />
      )}
    >
      <Tabs.Screen
        name="requests"
        options={{
          title: "Requests",
          tabBarIcon: ({ color, size }) => (
            <Inbox color={color} size={size} strokeWidth={1.8} />
          ),
        }}
      />
      <Tabs.Screen
        name="deliveries"
        options={{
          title: "Deliveries",
          tabBarIcon: ({ color, size }) => (
            <Truck color={color} size={size} strokeWidth={1.8} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, size }) => (
            <UserRound color={color} size={size} strokeWidth={1.8} />
          ),
        }}
      />
    </Tabs>
  );
}
