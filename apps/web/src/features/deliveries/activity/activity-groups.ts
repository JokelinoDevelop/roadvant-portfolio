import type { DeliveryActivityEvent } from "../deliveries.types";

type CheckInEvent = Extract<DeliveryActivityEvent, { kind: "check_in" }>;

/** Fewer than two asks with no reply read fine as their own rows. */
const MIN_GROUPED_EVENTS = 4;

export type ActivityItem =
  | { kind: "event"; key: string; event: DeliveryActivityEvent }
  /**
   * A run of check-ins nobody answered: the same ask and "no reply" over and
   * over while a phone is silent, shown as one row that opens.
   */
  | {
      kind: "unanswered_check_ins";
      key: string;
      /** Newest first, as the page lists them. */
      events: CheckInEvent[];
      /** How many of them went without a reply. */
      unanswered: number;
    };

/**
 * A page of activity with each run of unanswered check-ins folded into one
 * row. An answer ends a run, as does anything else that happened in between.
 */
export function groupActivity(events: DeliveryActivityEvent[]): ActivityItem[] {
  const items: ActivityItem[] = [];
  let run: CheckInEvent[] = [];

  const closeRun = () => {
    const [newest] = run;

    if (newest && run.length >= MIN_GROUPED_EVENTS) {
      items.push({
        events: run,
        key: `check-ins:${newest.id}`,
        kind: "unanswered_check_ins",
        unanswered: run.filter(({ action }) => action === "expired").length,
      });
    } else {
      items.push(
        ...run.map((event) => ({
          event,
          key: event.id,
          kind: "event" as const,
        }))
      );
    }

    run = [];
  };

  for (const event of events) {
    if (event.kind === "check_in" && event.action !== "answered") {
      run.push(event);
    } else {
      closeRun();
      items.push({ event, key: event.id, kind: "event" });
    }
  }

  closeRun();

  return items;
}
