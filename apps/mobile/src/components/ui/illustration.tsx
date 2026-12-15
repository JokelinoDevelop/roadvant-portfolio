import { useColorScheme, View } from "react-native";

import AllOnTrackDark from "./illustrations/all-on-track-dark.svg";
import AllOnTrackLight from "./illustrations/all-on-track.svg";
import LinkExpiredDark from "./illustrations/link-expired-dark.svg";
import LinkExpiredLight from "./illustrations/link-expired.svg";
import NoRequestsDark from "./illustrations/no-requests-dark.svg";
import NoRequestsLight from "./illustrations/no-requests.svg";
import NoResultsDark from "./illustrations/no-results-dark.svg";
import NoResultsLight from "./illustrations/no-results.svg";
import OfflineDark from "./illustrations/offline-dark.svg";
import OfflineLight from "./illustrations/offline.svg";
import SessionErrorDark from "./illustrations/session-error-dark.svg";
import SessionErrorLight from "./illustrations/session-error.svg";

/** Empty-state art from brand/empty-states, drawn at 160×120. */
const ILLUSTRATIONS = {
  "no-requests": { dark: NoRequestsDark, light: NoRequestsLight },
  "all-on-track": { dark: AllOnTrackDark, light: AllOnTrackLight },
  "no-results": { dark: NoResultsDark, light: NoResultsLight },
  offline: { dark: OfflineDark, light: OfflineLight },
  "link-expired": { dark: LinkExpiredDark, light: LinkExpiredLight },
  "session-error": { dark: SessionErrorDark, light: SessionErrorLight },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

type IllustrationProps = { name: IllustrationName };

/** Decorative: the title and message beside it carry the meaning. */
export function Illustration({ name }: IllustrationProps) {
  const Art =
    ILLUSTRATIONS[name][useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Art height={120} width={160} />
    </View>
  );
}
