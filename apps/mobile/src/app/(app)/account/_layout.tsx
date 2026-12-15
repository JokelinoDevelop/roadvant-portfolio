import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "index" };

export default function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name="index" options={{ title: "Account" }} />
      <Stack.Screen
        name="phone"
        options={{ headerShown: true, title: "Phone number" }}
      />
      <Stack.Screen
        name="delete-account"
        options={{ headerShown: true, title: "Delete account" }}
      />
    </Stack>
  );
}
