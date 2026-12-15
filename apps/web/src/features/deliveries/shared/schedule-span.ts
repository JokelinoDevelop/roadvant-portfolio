/** How much time the schedule shows at once: one day by the hour, or a week. */
export const scheduleSpans = ["day", "week"] as const;

export type ScheduleSpan = (typeof scheduleSpans)[number];
