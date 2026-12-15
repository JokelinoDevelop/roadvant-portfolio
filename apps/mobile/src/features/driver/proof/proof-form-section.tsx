import type { ReactNode } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

import type { StopProofState } from "./stop-proof-state";

/** What the section asks for beyond the BOL tile, which marks itself required. */
export function photoHint(role: StopProofState["role"]) {
  switch (role) {
    case "final_dropoff": {
      return "A receiver signature on screen is optional.";
    }

    case "pickup": {
      return;
    }

    default: {
      return "Everything here is optional at this stop.";
    }
  }
}

type ProofFormSectionProps = {
  title: string;
  hint?: string;
  children: ReactNode;
};

export function ProofFormSection({
  title,
  hint,
  children,
}: ProofFormSectionProps) {
  return (
    <View className="gap-y-3">
      <View className="gap-y-0.5">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          className="text-body"
        >
          {title}
        </AppText>
        {hint ? (
          <AppText className="text-muted-foreground text-meta">{hint}</AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}
