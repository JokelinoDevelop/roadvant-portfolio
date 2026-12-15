import { useQuery } from "@tanstack/react-query";

import { SectionCard, SectionCardNote } from "@/components/app/section-card";
import { useDialogState } from "@/components/app/use-dialog-state";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";

import type { DeliveryDetail } from "../deliveries.types";
import {
  getStopDisplayName,
  sortAndNumberStopsByPosition,
} from "../stops/stop-format";
import { ProofLightbox } from "./proof-lightbox";
import type { ProofLightboxPayload } from "./proof-lightbox";
import { proofQueries } from "./proof.queries";
import { StopProofItem } from "./stop-proof-item";

type DeliveryProofCardProps = {
  delivery: DeliveryDetail;
  /** The active organization, which keys every query on the page. */
  organizationId: string;
};

/**
 * What the driver captured at each stop: the outcome, who received the
 * freight, and the photos and signature. A stop appears once the truck has
 * reached it, or as soon as it has proof.
 */
export function DeliveryProofCard({
  delivery,
  organizationId,
}: DeliveryProofCardProps) {
  const lightbox = useDialogState<ProofLightboxPayload>();
  // Drafts never had a driver, so they have no proof to load.
  const hasDriver = delivery.status !== "draft";

  const { data, error, isError, isPending, refetch } = useQuery({
    ...proofQueries.delivery(organizationId, delivery.id),
    enabled: hasDriver,
  });

  const expectsProof =
    delivery.status === "active" || delivery.status === "completed";

  const shown = sortAndNumberStopsByPosition(delivery.stops).flatMap(
    ({ stop, number }) => {
      const stopProof = data?.stops.find(({ stopId }) => stopId === stop.id);

      if (!stopProof) {
        return [];
      }

      const hasEvidence =
        stopProof.proof !== null || stopProof.files.length > 0;

      return hasEvidence || (expectsProof && stop.arrivedAt)
        ? [{ name: stopHeading(stop, number), stop, stopProof }]
        : [];
    }
  );

  return (
    <SectionCard aria-label="Proof of delivery" title="Proof of delivery">
      {hasDriver && isPending ? (
        <Skeleton aria-label="Loading proof of delivery" className="h-5" />
      ) : null}

      {isError && !data ? (
        <DataTableError
          description="Check your connection and try loading the proof again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load proof of delivery"
        />
      ) : null}

      {shown.length === 0 && !(hasDriver && isPending) && !isError ? (
        <SectionCardNote>
          The driver&apos;s photos and signatures appear here after each stop.
        </SectionCardNote>
      ) : null}

      {shown.length > 0 ? (
        <ul className="divide-border-soft grid divide-y">
          {shown.map(({ name, stop, stopProof }) => (
            <li className="py-4 first:pt-0 last:pb-0" key={stop.id}>
              <StopProofItem
                onOpenFile={(files, index) =>
                  lightbox.show({ files, startIndex: index, stopName: name })
                }
                stopName={name}
                stopProof={stopProof}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <ProofLightbox
        onOpenChange={(open) => {
          if (!open) {
            lightbox.hide();
          }
        }}
        onOpenChangeComplete={lightbox.handleTransitionComplete}
        open={lightbox.open}
        payload={lightbox.payload}
      />
    </SectionCard>
  );
}

/** "Pickup · Acme DC": names a stop's proof and its files. */
function stopHeading(stop: DeliveryDetail["stops"][number], number: number) {
  return `${stop.type === "pickup" ? "Pickup" : "Drop-off"} · ${getStopDisplayName(stop, number)}`;
}
