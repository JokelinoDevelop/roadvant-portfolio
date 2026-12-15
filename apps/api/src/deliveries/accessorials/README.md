# Accessorials (detention and lumper)

Charges on top of the linehaul. Each row in `delivery_accessorials` belongs to one stop of one organization's delivery and has a `party`: `receivable` (the customer pays the broker) or `payable` (the broker pays the carrier).

- **Detention:** the shipper or receiver pays when a truck waits beyond the free time at its dock. Calculated automatically from the stop's arrival and departure taps.
- **Lumper:** a paid unloading service. The driver pays at the dock and reports the amount with a receipt photo; the broker bills it back.

Lumper charges are receivable only. Detention can be both: the automatic charge to the customer, and the detention owed to the carrier. The carriers migration added `party` with a `receivable` default, which marks every existing row receivable; one detention row per stop and party is allowed.

## Rules

Organization defaults live in `organization_accessorial_settings` (a missing row means the defaults): currency (ISO 4217 with two decimal places, since amounts are stored in hundredths; default USD), free minutes (default 120), hourly rate in minor units (no default: **without a rate, detention is not calculated**), and a rounding increment (default 15 minutes, always rounded down). A customer may override free minutes and rate; each override replaces only the default it covers.

Per stop (`detention/detention-calculation.ts`):

```text
counted wait = departedAt − max(arrivedAt, appointmentStart)
billable     = max(0, counted wait − free minutes), rounded down to the increment
amount       = billable × hourly rate / 60, rounded to the cent
```

- Waiting before the appointment starts is not billable: an early arrival starts the clock at the appointment start.
- A late arrival still counts from arrival; the broker sees the arrival and can waive.
- Unknown until both taps exist.

## Automatic detention

`MilestonesService.set` calls `DetentionService.syncStop` inside the milestone transaction, while it holds the delivery lock, so a charge commits or rolls back with the timestamps it came from. This covers both broker milestone edits and driver taps. Stop-plan edits that move a retained stop's appointment start resync it the same way. The plan (`detention/detention-sync-plan.ts`):

- Create a pending row only when the charge is more than zero (billable minutes at a configured, non-zero rate; a customer rate of 0 means they never pay detention); it snapshots the rules (rate, free minutes, increment, currency, source) and the counted window.
- Recalculate a pending, unadjusted row from its own snapshot when the taps are corrected; remove it when the wait is no longer billable or a tap is cleared.
- Never touch approved, waived, billed or broker-adjusted rows.

Each change appends an `accessorial` activity event (`calculated`, `recalculated`, `removed`).

A stop that carries any charge is archived, not deleted, when it leaves the plan, so the charge and its receipt survive (as milestone history does).

## Detention owed to the carrier

A payable is owed to the carrier whose driver was assigned to the wait, kept on the row (`carrierId`) so a later carrier change never moves it; performance and the review card use it.

**Who is owed** (`detention/carrier-payee.ts`). Each driver request records the load's carrier and detention terms when it was sent. Among assignments still running when the wait started, the one accepted latest before it is the payee's; when none had been accepted yet (times are often entered afterwards, earlier than the driver's accept), the first one accepted after it. A request without a carrier is the organization's own driver: nobody is owed. Without any such assignment (progress recorded by hand), the load's current carrier is.

**Terms.** A load copies its carrier's detention terms when the carrier is assigned, like a rate confirmation, so later edits to the carrier's defaults never change a booked load. Each term the carrier has replaces the customer's; rounding and currency stay the organization's.

**How much**, depending on the payee's terms:

- **With its own terms**, the payable is calculated from the stop's taps by the same sync as the customer's charge (`CarrierDetentionService.syncStop`, called from `DetentionService.syncStop` in the milestone transaction): created when the charge is more than zero, recalculated from its snapshot while pending and unadjusted, removed when no longer billable. It does not depend on the customer being charged. `ruleSource` is `carrier`.
- **Without terms**, the carrier is owed what the customer was charged: approving the receivable creates a pending payable with its minutes and amount as approved (adjustments included) and its rule snapshot, linked by `sourceAccessorialId` (`detention/carrier-detention-plan.ts`).

There is at most one payable per stop, so approving again after a waiver never owes twice. Approved, waived, paid and adjusted payables are never recalculated; waiving the receivable leaves the payable for the broker to decide. Lumper charges have no payable. Activity events carry the `party`. Both links (`sourceAccessorialId`, `carrierId`) are composite foreign keys within the organization.

Carrier pay is hidden from actors without `rate:read`: the review omits payable rows, payable totals and the load's carrier terms for them, and carrier performance omits detention owed.

## Lumper receipts

The driver photographs the receipt (`lumper_receipt` proof file) and enters the amount and how they paid. The amount travels with the file in the phone's upload queue and is sent on finalize (`lumper` in the finalize body; required for a receipt, rejected for other files, and the body stays optional for older app versions). Finalize marks the file uploaded and records the pending lumper charge in one transaction, in the organization's currency, idempotently per receipt (`reported` activity).

## Broker review

`GET /deliveries/:deliveryId/accessorials` (`delivery:read`) returns the current rules, the load's carrier with its detention terms, each current stop's wait under the rules with who recorded its times, presence evidence, the charges of both parties (with the decider's name and a 15-minute receipt link) and totals per currency and party excluding waived charges.

Presence evidence comes from the geofence engine's confirmed visits to the stop (`deliveries/geofencing`): the visit a detected time rests on (`arrivalVisitId`/`departureVisitId`), else the visit overlapping the recorded arrival and departure longest (`detention/presence-evidence.ts`). It is flagged when its dwell differs from the recorded one by more than 30 minutes. Each recorded time carries its source (`driver`, `broker`, `detected`), so a charge resting on detected times says so. Evidence never creates or changes a charge, and visits outlive the three-year purge of the route's points.

Decisions (`approve`, `waive`, `adjust` need `accessorial:decide`; `bill` and `mark-paid` need `accessorial:settle`; all lock the delivery first):

| Action | Allowed from | Effect |
| --- | --- | --- |
| `approve` | pending, waived | approved |
| `waive` | pending, approved | waived |
| `adjust` | pending, approved | new minutes (detention; amount from the snapshotted rate) or amount, with a required note; stops recalculation |
| `bill` | approved receivable | billed (final) |
| `mark_paid` (`POST .../mark-paid`) | approved payable | paid (final) |

The transitions live in `@roadvant/shared/accessorials` (`canApplyAccessorialAction(party, status, action)`) so the web app offers the same actions. A delivered (`completed`) load with any pending charge of either party shows **Detention to review** in Needs attention.

Settings: `GET /accessorial-settings` (`delivery:read`) and `PUT /accessorial-settings` (`organization:update`). Changing them never rewrites existing charges.
