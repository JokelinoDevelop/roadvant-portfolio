import { Stack } from "expo-router";

import { isPhoneVerificationEnabled } from "@/lib/env";

export const unstable_settings = { initialRouteName: "index" };

export default function SetupLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={isPhoneVerificationEnabled}>
        <Stack.Screen name="phone" />
      </Stack.Protected>
    </Stack>
  );
}
