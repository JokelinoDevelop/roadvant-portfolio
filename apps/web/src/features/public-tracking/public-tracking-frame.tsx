import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/brand-mark";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getInitials } from "@/utils/get-initials";

type PublicTrackingFrameProps = {
  /** The sender; null when the link is unknown and nothing can be named. */
  organizationName: string | null;
  /** Right of the name, e.g. the live indicator. */
  status?: ReactNode;
  children: ReactNode;
};

/**
 * The public page around a shipment: who sent the link, the content, and a
 * footer that says what the link can show.
 */
export function PublicTrackingFrame({
  organizationName,
  status,
  children,
}: PublicTrackingFrameProps) {
  return (
    <div className="bg-muted text-foreground min-h-svh">
      <div className="mx-auto flex w-full max-w-280 flex-col gap-4.5 px-4 pt-4.5 pb-10 sm:px-5">
        <header className="flex flex-wrap items-center gap-3">
          {organizationName ? (
            <Avatar shape="brand">
              <AvatarFallback>{getInitials(organizationName)}</AvatarFallback>
            </Avatar>
          ) : (
            <BrandMark />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {organizationName ?? "Roadvant"}
            </p>
            <p className="text-muted-foreground text-xs">Shipment tracking</p>
          </div>
          {status}
        </header>

        <main className="flex flex-col gap-4.5">{children}</main>

        <footer className="text-muted-foreground text-meta flex flex-wrap justify-between gap-x-4 gap-y-1">
          <span>Tracking by Roadvant</span>
          <span>
            <Link
              className="hover:text-foreground underline underline-offset-2"
              to="/legal/privacy"
            >
              Privacy
            </Link>{" "}
            · This link shows this shipment only
          </span>
        </footer>
      </div>
    </div>
  );
}
