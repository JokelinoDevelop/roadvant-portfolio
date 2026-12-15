import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "index" };

export default function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name="index" options={{ title: "Deliveries" }} />
      <Stack.Screen
        name="[requestId]/index"
        options={{ title: "Delivery details" }}
      />
      <Stack.Screen
        name="[requestId]/messages"
        options={{ title: "Messages" }}
      />
      <Stack.Screen
        name="[requestId]/proof/[stopId]"
        options={{ title: "Proof of delivery" }}
      />
    </Stack>
  );
}
