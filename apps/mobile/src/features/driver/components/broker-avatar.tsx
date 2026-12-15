import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

import { nameInitials } from "../list/route-labels";

/** A stable hue for a broker, so the same broker always wears the same colour. */
function brokerHue(name: string) {
  let hash = 0;

  for (const character of name) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 360;
  }

  return hash;
}

type BrokerAvatarProps = { name: string; size?: number };

/** The broker's initials on a tinted tile; decorative, so hidden from screen readers. */
export function BrokerAvatar({ name, size = 36 }: BrokerAvatarProps) {
  const hue = brokerHue(name);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: `hsl(${hue}, 70%, 92%)`,
      }}
    >
      <AppText
        weight="semibold"
        className="text-meta"
        style={{ color: `hsl(${hue}, 55%, 30%)` }}
      >
        {nameInitials(name)}
      </AppText>
    </View>
  );
}
