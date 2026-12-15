import { focusManager } from "@tanstack/react-query";
import { useEffect } from "react";
import type { PropsWithChildren } from "react";
import { AppState, Platform } from "react-native";
import type { AppStateStatus } from "react-native";

import { authClient } from "@/lib/auth-client";
import { configureReactNativeQuery } from "@/lib/tanstack-query/configure-react-native-query";

import { SessionQueryProvider } from "./session-query-provider";

function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== "web") {
    focusManager.setFocused(status === "active");
  }
}

export function QueryProvider({ children }: PropsWithChildren) {
  const { data: session } = authClient.useSession();

  useEffect(() => {
    configureReactNativeQuery();

    const subscription = AppState.addEventListener("change", onAppStateChange);

    return () => subscription.remove();
  }, []);

  return (
    <SessionQueryProvider sessionId={session?.session.id ?? null}>
      {children}
    </SessionQueryProvider>
  );
}
