import { canApplyAccessorialAction } from "@roadvant/shared/accessorials";
import type { AccessorialAction } from "@roadvant/shared/accessorials";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { OrganizationDateTime } from "@/components/app/organization-time";
import { useDialogState } from "@/components/app/use-dialog-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { formatMoney } from "@/lib/money";

import {
  ACCESSORIAL_KIND_LABELS,
  ACCESSORIAL_STATUS_BADGES,
  formatMinutes,
} from "./accessorial-format";
import type { Accessorial } from "./accessorials.queries";
import { AdjustAccessorialDialog } from "./adjust-accessorial/adjust-accessorial-dialog";
import type { AccessorialDecision } from "./decide-accessorial.mutation";

const DECISION_LABELS: Record<AccessorialDecision, string> = {
  approve: "Approve",
  bill: "Mark billed",
  mark_paid: "Mark paid",
  waive: "Waive",
};

type AccessorialRowProps = {
  accessorial: Accessorial;
  deliveryId: string;
  organizationId: string;
  /** A decision or adjustment on this charge is in flight. */
  isPending: boolean;
  onDecide: (decision: AccessorialDecision) => void;
};

/** One charge: what it bills and why, its review status and the actions it allows. */
export function AccessorialRow({
  accessorial,
  deliveryId,
  organizationId,
  isPending,
  onDecide,
}: AccessorialRowProps) {
  const status = ACCESSORIAL_STATUS_BADGES[accessorial.status];

  const canDecide = useOrganizationPermission({ accessorial: ["decide"] });
  const canSettle = useOrganizationPermission({ accessorial: ["settle"] });

  // Approving, waiving and adjusting are decisions; billing and paying settle.
  const roleAllows = (action: AccessorialAction) =>
    action === "bill" || action === "mark_paid" ? canSettle : canDecide;

  const can = (action: AccessorialAction) =>
    roleAllows(action) &&
    canApplyAccessorialAction(accessorial.party, accessorial.status, action);

  const settled =
    accessorial.status === "billed" || accessorial.status === "paid";

  const confirm = useDialogState<AccessorialDecision>();
  const question = decisionQuestion(accessorial, confirm.payload ?? "approve");

  // The step that moves the charge forward stands out; the rest stay quiet.
  const forward = (["approve", "bill", "mark_paid"] as const).filter(can);

  return (
    <div className="grid gap-1.5 px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {ACCESSORIAL_KIND_LABELS[accessorial.kind]}
          </span>
          <Badge variant={status.variant}>{status.label}</Badge>
          {accessorial.adjustedAt ? (
            <Badge variant="outline-muted">Adjusted</Badge>
          ) : null}
        </div>
        <span
          className={
            accessorial.status === "waived"
              ? "text-muted-foreground font-medium tabular-nums line-through"
              : "text-control font-semibold tabular-nums"
          }
        >
          {formatMoney(accessorial.amountCents, accessorial.currency)}
        </span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="grid min-w-0 gap-1">
          <ChargeBasis accessorial={accessorial} />
          {accessorial.note ? (
            <p className="text-sm whitespace-pre-line">{accessorial.note}</p>
          ) : null}
          {accessorial.decidedAt ? (
            <p className="text-subtle-foreground text-xs">
              {status.label} by {accessorial.decidedByName ?? "a teammate"} ·{" "}
              <OrganizationDateTime value={accessorial.decidedAt} />
            </p>
          ) : null}
        </div>
        {settled ? null : (
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {can("waive") ? (
              <Button
                disabled={isPending}
                onClick={() => confirm.show("waive")}
                size="sm"
                variant="ghost"
              >
                Waive
              </Button>
            ) : null}
            {can("adjust") ? (
              <AdjustAccessorialDialog
                accessorial={accessorial}
                deliveryId={deliveryId}
                disabled={isPending}
                organizationId={organizationId}
              />
            ) : null}
            {forward.map((decision) => (
              <Button
                disabled={isPending}
                key={decision}
                onClick={() => confirm.show(decision)}
                size="sm"
                variant="outline"
              >
                {DECISION_LABELS[decision]}
              </Button>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        confirmLabel={DECISION_LABELS[confirm.payload ?? "approve"]}
        description={question.description}
        destructive={confirm.payload === "waive"}
        onConfirm={() => {
          if (confirm.payload) {
            onDecide(confirm.payload);
          }
        }}
        onOpenChange={(open) => {
          if (!open) {
            confirm.hide();
          }
        }}
        onOpenChangeComplete={confirm.handleTransitionComplete}
        open={confirm.open}
        title={question.title}
      />
    </div>
  );
}

/** What a decision does to the charge, asked before it is made. */
function decisionQuestion(
  accessorial: Accessorial,
  decision: AccessorialDecision
) {
  const amount = formatMoney(accessorial.amountCents, accessorial.currency);
  const charge = `${amount} ${ACCESSORIAL_KIND_LABELS[accessorial.kind].toLowerCase()}`;
  const payable = accessorial.party === "payable";
  const carrier = accessorial.carrierName ?? "the carrier";

  switch (decision) {
    case "waive": {
      return {
        description: payable
          ? `${carrier} will not be paid for it.`
          : "The customer will not be charged for it.",
        title: `Waive the ${charge}?`,
      };
    }

    case "bill": {
      return {
        description:
          "This records that the customer was invoiced for it. It cannot be changed here afterwards.",
        title: `Mark the ${charge} as billed?`,
      };
    }

    case "mark_paid": {
      return {
        description: payable
          ? `This records that ${carrier} was paid. It cannot be changed here afterwards.`
          : "This records that the customer paid it. It cannot be changed here afterwards.",
        title: `Mark the ${charge} as paid?`,
      };
    }

    default: {
      return {
        description: payable
          ? `It becomes owed to ${carrier} and can then be marked paid.`
          : "It becomes a charge to the customer and can then be marked billed.",
        title: `Approve the ${charge}?`,
      };
    }
  }
}

type ChargeBasisProps = { accessorial: Accessorial };

/** How the amount came about: billable time at the snapshotted rate, or the driver's receipt. */
function ChargeBasis({ accessorial }: ChargeBasisProps) {
  if (accessorial.kind === "lumper") {
    return (
      <p className="text-muted-foreground text-sm">
        Paid by the driver
        {accessorial.paymentNote ? ` · ${accessorial.paymentNote}` : ""}
        {accessorial.receiptUrl ? (
          <>
            {" · "}
            <a
              className="text-primary-text font-medium underline-offset-4 hover:underline"
              href={accessorial.receiptUrl}
              rel="noreferrer"
              target="_blank"
            >
              Driver&apos;s receipt
            </a>
          </>
        ) : null}
      </p>
    );
  }

  const { minutes, rateCents, freeMinutes, roundingMinutes, ruleSource } =
    accessorial;

  return (
    <p className="text-muted-foreground text-sm">
      {formatMinutes(minutes ?? 0)}{" "}
      {accessorial.party === "payable" ? "owed" : "billable"}
      {rateCents === null
        ? null
        : ` at ${formatMoney(rateCents, accessorial.currency)}/h`}
      {freeMinutes === null ? null : ` · ${formatMinutes(freeMinutes)} free`}
      {roundingMinutes === null
        ? null
        : ` · rounded down to ${roundingMinutes} m`}
      {ruleSource === "customer" ? " · customer rate" : null}
      {ruleSource === "carrier" ? " · carrier rate" : null}
    </p>
  );
}
