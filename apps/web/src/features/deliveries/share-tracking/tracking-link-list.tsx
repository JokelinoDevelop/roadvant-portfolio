import type { TrackingLinksControllerListResponse } from "@roadvant/api-client";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { OrganizationDateTime } from "@/components/app/organization-time";
import { useDialogState } from "@/components/app/use-dialog-state";
import { Button } from "@/components/ui/button";

import {
  useRevokeTrackingLink,
  usePendingRevokedLinkIds,
} from "./revoke-tracking-link/revoke-tracking-link.mutation";

type TrackingLink = TrackingLinksControllerListResponse["data"][number];

type TrackingLinkListProps = {
  organizationId: string;
  deliveryId: string;
  links: TrackingLink[];
};

/**
 * The load's working links, oldest first. The first one that can be copied
 * leads with its address spelled out; the rest are a line each.
 */
export function TrackingLinkList({
  organizationId,
  deliveryId,
  links,
}: TrackingLinkListProps) {
  const revoke = useRevokeTrackingLink(organizationId, deliveryId);
  const pendingIds = usePendingRevokedLinkIds(organizationId, deliveryId);
  const turnOff = useDialogState<TrackingLink>();

  const lead = links.find((link) => link.url !== null);

  return (
    <ul className="divide-y rounded-lg border">
      {links.map((link) => (
        <li className="space-y-2 p-3" key={link.id}>
          {link === lead && link.url ? (
            <input
              aria-label="Tracking link"
              className="bg-muted/40 text-control w-full truncate rounded-md border px-2.5 py-1.5"
              onFocus={(event) => event.currentTarget.select()}
              readOnly
              value={link.url}
            />
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-sm font-medium">
                {link.label ?? "Tracking link"}
              </p>
              <p className="text-subtle-foreground text-xs">
                <LinkViews link={link} />
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                aria-label={`Turn off the link for ${link.label ?? "this load"}`}
                disabled={pendingIds.includes(link.id)}
                onClick={() => turnOff.show(link)}
                size="sm"
                type="button"
                variant="ghost"
              >
                Turn off
              </Button>
              {link.url ? (
                <CopyLinkButton lead={link === lead} url={link.url} />
              ) : null}
            </div>
          </div>
        </li>
      ))}
      {turnOff.payload ? (
        <ConfirmDialog
          confirmLabel="Turn off"
          description="Anyone who has this link stops seeing the load. It cannot be turned back on; a new link can be made."
          destructive
          onConfirm={() => {
            if (turnOff.payload) {
              revoke.mutate({ linkId: turnOff.payload.id });
            }
          }}
          onOpenChange={(open) => {
            if (!open) {
              turnOff.hide();
            }
          }}
          onOpenChangeComplete={turnOff.handleTransitionComplete}
          open={turnOff.open}
          title={`Turn off the link for ${turnOff.payload.label ?? "this load"}?`}
        />
      ) : null}
    </ul>
  );
}

type LinkViewsProps = { link: TrackingLink };

function LinkViews({ link }: LinkViewsProps) {
  if (link.url === null) {
    return "An older link that cannot be copied again. It still works.";
  }

  if (link.lastViewedAt === null) {
    return "Not opened yet";
  }

  return (
    <>
      Opened {link.viewCount === 1 ? "once" : `${link.viewCount} times`}, last{" "}
      <OrganizationDateTime value={link.lastViewedAt} />
    </>
  );
}

type CopyLinkButtonProps = { url: string; lead: boolean };

function CopyLinkButton({ url, lead }: CopyLinkButtonProps) {
  return (
    <Button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast.success("Tracking link copied.");
        } catch {
          toast.error(
            "Couldn't copy the link. Select it and copy it yourself."
          );
        }
      }}
      size="sm"
      type="button"
      variant={lead ? "default" : "outline"}
    >
      <Copy aria-hidden="true" />
      Copy link
    </Button>
  );
}
