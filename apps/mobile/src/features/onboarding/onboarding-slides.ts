import type { ComponentType } from "react";

import {
  ProofVisual,
  RequestsVisual,
  SharingVisual,
} from "./onboarding-visuals";

export type OnboardingSlide = {
  title: string;
  description: string;
  Visual: ComponentType;
};

/** What Roadvant does for a driver, in the order a load happens. */
export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    title: "Loads from your brokers, in one place",
    description:
      "Requests sent to your email land here. Check the rate and stops, then slide to accept.",
    Visual: RequestsVisual,
  },
  {
    title: "Your broker sees the truck. No check calls.",
    description:
      "While a delivery is running, Roadvant shares your location with the broker on that load. It stops when the delivery ends.",
    Visual: SharingVisual,
  },
  {
    title: "Snap the paperwork, get paid faster",
    description:
      "Photograph the BOL at the dock. It uploads by itself when you have signal.",
    Visual: ProofVisual,
  },
];
