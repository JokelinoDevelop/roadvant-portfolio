import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "index" };

export default function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name="index" options={{ title: "Requests" }} />
      <Stack.Screen name="[requestId]" options={{ title: "Request details" }} />
    </Stack>
  );
}
