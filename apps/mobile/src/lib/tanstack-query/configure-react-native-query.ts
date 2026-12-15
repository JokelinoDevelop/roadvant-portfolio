import { onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";

import { logger } from "@/lib/logger";

let isConfigured = false;

export function configureReactNativeQuery() {
  if (isConfigured) {
    return;
  }

  isConfigured = true;

  onlineManager.setEventListener((setOnline) => {
    let initialised = false;

    const eventSubscription = Network.addNetworkStateListener((state) => {
      initialised = true;
      setOnline(!!state.isConnected);
    });

    async function readInitialNetworkState() {
      try {
        const state = await Network.getNetworkStateAsync();

        if (!initialised) {
          setOnline(!!state.isConnected);
        }
      } catch (error) {
        // Survivable: some platforms reject the initial read, and the listener
        // above still reports the first connectivity change.
        logger.warn("Could not read the initial network state", error);
      }
    }

    void readInitialNetworkState();

    return eventSubscription.remove;
  });
}
