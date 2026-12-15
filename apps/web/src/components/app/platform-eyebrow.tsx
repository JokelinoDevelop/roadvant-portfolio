import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

type PlatformEyebrowProps = {
  /** The count after the scope: "6 users". */
  children?: ReactNode;
};

/**
 * Marks a page as platform-wide, above its title, so it is never mistaken for
 * the active organization's data: "Platform admin · 6 users".
 */
export function PlatformEyebrow({ children }: PlatformEyebrowProps) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-primary-text inline-flex items-center gap-1 font-medium">
        <ShieldCheck aria-hidden="true" className="size-3.5" />
        Platform admin
      </span>
      {children ? (
        <>
          <span aria-hidden="true">·</span>
          {children}
        </>
      ) : null}
    </span>
  );
}
