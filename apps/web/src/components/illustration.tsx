import allOnTrackDarkUrl from "@/assets/illustrations/all-on-track-dark.svg?url";
import allOnTrackUrl from "@/assets/illustrations/all-on-track.svg?url";
import linkExpiredDarkUrl from "@/assets/illustrations/link-expired-dark.svg?url";
import linkExpiredUrl from "@/assets/illustrations/link-expired.svg?url";
import noRequestsDarkUrl from "@/assets/illustrations/no-requests-dark.svg?url";
import noRequestsUrl from "@/assets/illustrations/no-requests.svg?url";
import noResultsDarkUrl from "@/assets/illustrations/no-results-dark.svg?url";
import noResultsUrl from "@/assets/illustrations/no-results.svg?url";
import { cn } from "@/lib/utils";

/** Empty-state art from brand/empty-states, drawn at 160×120. */
const ILLUSTRATIONS = {
  "no-requests": { dark: noRequestsDarkUrl, light: noRequestsUrl },
  "all-on-track": { dark: allOnTrackDarkUrl, light: allOnTrackUrl },
  "no-results": { dark: noResultsDarkUrl, light: noResultsUrl },
  "link-expired": { dark: linkExpiredDarkUrl, light: linkExpiredUrl },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

type IllustrationProps = { name: IllustrationName; className?: string };

/**
 * Decorative: the text beside it carries the meaning. Both theme variants
 * render and CSS shows the one matching the `.dark` class, so it needs no
 * client-side theme read.
 */
export function Illustration({ name, className }: IllustrationProps) {
  const { dark, light } = ILLUSTRATIONS[name];

  return (
    <span className={cn("inline-block h-[120px] w-[160px]", className)}>
      <img alt="" className="size-full dark:hidden" src={light} />
      <img alt="" className="hidden size-full dark:block" src={dark} />
    </span>
  );
}
