import { useState } from "react";

import type { useTrackingControl } from "../progress/tracking-control.mutation";
import { useLocationDisclosure } from "../tracking/use-location-disclosure";

type TrackingControl = ReturnType<typeof useTrackingControl>;

/**
 * Starts or resumes recording once the driver acted on the location
 * disclosure. The open disclosure counts as pending, so the start slider holds
 * while it shows and springs back if the driver leaves without starting.
 */
export function useStartRecording(trackingControl: TrackingControl) {
  const afterLocationDisclosure = useLocationDisclosure();
  const [isDisclosing, setIsDisclosing] = useState(false);

  function startRecording(onStarted?: () => void) {
    setIsDisclosing(true);

    void afterLocationDisclosure({
      access: "always",
      proceed: () => {
        setIsDisclosing(false);
        trackingControl.mutate("start", { onSuccess: onStarted });
      },
      onDecline: () => setIsDisclosing(false),
    });
  }

  return {
    startRecording,
    /** Starting, or waiting on the driver at the disclosure. */
    isPending: trackingControl.isPending || isDisclosing,
  };
}
