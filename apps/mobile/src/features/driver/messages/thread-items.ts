/** A new group starts when the same sender pauses longer than this. */
const GROUP_GAP_MS = 5 * 60_000;

type GroupableMessage = {
  id: string;
  sender: { id: string };
  createdAt: string;
};

export type ThreadItem<TMessage> =
  | { kind: "day"; key: string; label: string }
  | {
      kind: "message";
      key: string;
      message: TMessage;
      /** First of a run from one sender: shows the sender's name. */
      startsGroup: boolean;
      /** Last of the run: shows the time. */
      endsGroup: boolean;
    };

const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>();
const dayLabelFormatters = new Map<string, Intl.DateTimeFormat>();

/** "2026-11-12": the calendar day of an instant in `timeZone`. */
function dayKey(instant: Date, timeZone: string) {
  let formatter = dayKeyFormatters.get(timeZone);

  if (!formatter) {
    // en-CA formats dates as YYYY-MM-DD.
    formatter = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
      year: "numeric",
    });

    dayKeyFormatters.set(timeZone, formatter);
  }

  return formatter.format(instant);
}

/** The calendar day before `key`, by date arithmetic rather than 24 hours. */
function previousDayKey(key: string) {
  const day = new Date(`${key}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);

  return day.toISOString().slice(0, 10);
}

function dayLabel(instant: Date, key: string, timeZone: string, now: Date) {
  const today = dayKey(now, timeZone);

  if (key === today) {
    return "Today";
  }

  if (key === previousDayKey(today)) {
    return "Yesterday";
  }

  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  const cacheKey = `${timeZone}:${sameYear}`;
  let formatter = dayLabelFormatters.get(cacheKey);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      month: "short",
      timeZone,
      year: sameYear ? undefined : "numeric",
    });

    dayLabelFormatters.set(cacheKey, formatter);
  }

  return formatter.format(instant);
}

/**
 * Lays a thread (oldest first) out for reading: a divider before each
 * calendar day in `timeZone`, and runs of one sender's messages grouped so
 * the name shows once at the start and the time once at the end. A sender
 * change, a new day or a pause over five minutes starts a new run.
 */
export function toThreadItems<TMessage extends GroupableMessage>(
  messages: TMessage[],
  timeZone: string,
  now: Date
): ThreadItem<TMessage>[] {
  const items: ThreadItem<TMessage>[] = [];

  for (const [index, message] of messages.entries()) {
    const sentAt = new Date(message.createdAt);
    const key = dayKey(sentAt, timeZone);
    const previous = messages[index - 1];
    const next = messages[index + 1];

    if (!previous || dayKey(new Date(previous.createdAt), timeZone) !== key) {
      items.push({
        key: `day-${key}`,
        kind: "day",
        label: dayLabel(sentAt, key, timeZone, now),
      });
    }

    items.push({
      endsGroup: !(next && continuesGroup(message, next, timeZone)),
      key: message.id,
      kind: "message",
      message,
      startsGroup: !(previous && continuesGroup(previous, message, timeZone)),
    });
  }

  return items;
}

function continuesGroup(
  earlier: GroupableMessage,
  later: GroupableMessage,
  timeZone: string
) {
  const earlierAt = new Date(earlier.createdAt);
  const laterAt = new Date(later.createdAt);

  return (
    earlier.sender.id === later.sender.id &&
    laterAt.getTime() - earlierAt.getTime() <= GROUP_GAP_MS &&
    dayKey(earlierAt, timeZone) === dayKey(laterAt, timeZone)
  );
}
