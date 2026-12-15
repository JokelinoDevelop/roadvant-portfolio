import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import {
  SectionCard,
  SectionCardNote,
  SectionRow,
} from "@/components/app/section-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";

import type { DeliveryDetail } from "../deliveries.types";
import { formatMinutes, formatTotals } from "./accessorial-format";
import { AccessorialRow } from "./accessorial-row";
import { accessorialsQueries } from "./accessorials.queries";
import type { DeliveryAccessorials } from "./accessorials.queries";
import { useDecideAccessorial } from "./decide-accessorial.mutation";
import { usePendingAccessorialIds } from "./use-pending-accessorial-ids";

type DeliveryChargesCardProps = {
  delivery: DeliveryDetail;
  /** The active organization, which keys every query on the page. */
  organizationId: string;
};

type Charge = DeliveryAccessorials["accessorials"][number];

/**
 * What the customer is charged: the linehaul, detention and lumper, and the
 * total; what the carrier is owed beside it. Each detention or lumper charge
 * is reviewed stop by stop beside this card; charges whose stop left the
 * plan are reviewed here.
 */
export function DeliveryChargesCard({
  delivery,
  organizationId,
}: DeliveryChargesCardProps) {
  const hasDriver = delivery.status !== "draft";

  const { data, error, isError, isPending, refetch } = useQuery({
    ...accessorialsQueries.delivery(organizationId, delivery.id),
    enabled: hasDriver,
  });

  const decide = useDecideAccessorial(organizationId, delivery.id);
  const pendingIds = usePendingAccessorialIds(organizationId, delivery.id);

  const receivable = (data?.accessorials ?? []).filter(
    (charge) => charge.party === "receivable" && charge.status !== "waived"
  );

  const planStopIds = new Set(data?.stops.map(({ stopId }) => stopId));

  const orphans =
    data?.accessorials.filter(({ stopId }) => !planStopIds.has(stopId)) ?? [];

  const detention = receivable.filter((charge) => charge.kind === "detention");
  const lumper = receivable.filter((charge) => charge.kind === "lumper");

  return (
    <SectionCard aria-label="Charges" id="charges" title="Charges">
      <div className="grid gap-3">
        <SectionRow
          label="Linehaul"
          value={
            delivery.rateCents === null
              ? "Not set"
              : formatMoney(delivery.rateCents, "USD")
          }
        />
        <SectionRow label="Detention" value={chargeTotal(detention)} />
        <SectionRow label="Lumper" value={chargeTotal(lumper)} />
        {data ? (
          <SectionRow
            label="Customer total"
            total
            value={customerTotal(delivery.rateCents, receivable)}
          />
        ) : null}
      </div>

      {hasDriver ? null : (
        <SectionCardNote>
          Detention and lumper appear once a driver has the load.
        </SectionCardNote>
      )}

      {hasDriver && isPending ? (
        <Skeleton aria-label="Loading charges" className="h-5" />
      ) : null}

      {isError && !data ? (
        <DataTableError
          description="Check your connection and try loading the charges again."
          error={error}
          onRetry={() => {
            refetch();
          }}
          title="Couldn't load charges"
        />
      ) : null}

      {data ? <ChargesNotes charges={data} /> : null}

      {orphans.length > 0 ? (
        <div className="grid gap-2">
          <SectionCardNote>Charges on removed stops</SectionCardNote>
          {orphans.map((accessorial) => (
            <AccessorialRow
              accessorial={accessorial}
              deliveryId={delivery.id}
              isPending={pendingIds.has(accessorial.id)}
              key={accessorial.id}
              onDecide={(decision) =>
                decide.mutate({ accessorialId: accessorial.id, decision })
              }
              organizationId={organizationId}
            />
          ))}
        </div>
      ) : null}
    </SectionCard>
  );
}

type ChargesNotesProps = { charges: DeliveryAccessorials };

/** What the carrier is owed and on what terms, and a missing detention rate. */
function ChargesNotes({ charges }: ChargesNotesProps) {
  return (
    <>
      {charges.carrier || charges.totals.payable.length > 0 ? (
        <SectionCardNote>
          Owed to {charges.carrier?.name ?? "carriers"}:{" "}
          {charges.totals.payable.length > 0
            ? formatTotals(charges.totals.payable)
            : "nothing yet"}
          {charges.carrier ? ` · ${carrierTerms(charges.carrier)}` : ""}
        </SectionCardNote>
      ) : null}

      {charges.currentRules.rateCents === null ? (
        <SectionCardNote>
          Detention isn&apos;t calculated until an hourly rate is set.{" "}
          <Link to="/settings">Set it in organization settings</Link> or on the
          customer.
        </SectionCardNote>
      ) : null}
    </>
  );
}

/** "$90.00", "$90.00 · 1 to review", or "—" without charges. */
function chargeTotal(charges: Charge[]) {
  if (charges.length === 0) {
    return "—";
  }

  const cents = charges.reduce((sum, charge) => sum + charge.amountCents, 0);

  const toReview = charges.filter(
    (charge) => charge.status === "pending"
  ).length;

  const amount = formatMoney(cents, charges[0]?.currency ?? "USD");

  return toReview > 0 ? `${amount} · ${toReview} to review` : amount;
}

function customerTotal(rateCents: number | null, charges: Charge[]) {
  if (rateCents === null && charges.length === 0) {
    return "—";
  }

  const extras = charges.reduce((sum, charge) => sum + charge.amountCents, 0);

  return formatMoney((rateCents ?? 0) + extras, charges[0]?.currency ?? "USD");
}

function carrierTerms(carrier: NonNullable<DeliveryAccessorials["carrier"]>) {
  const { detentionFreeMinutes, detentionRateCents } = carrier;

  if (detentionFreeMinutes === null && detentionRateCents === null) {
    return "detention mirrors the customer charge";
  }

  const free =
    detentionFreeMinutes === null
      ? "customer's free time"
      : `${formatMinutes(detentionFreeMinutes)} free`;

  const rate =
    detentionRateCents === null
      ? "customer's rate"
      : `${formatMoney(detentionRateCents, "USD")}/h`;

  return `carrier terms: ${free}, ${rate}`;
}
