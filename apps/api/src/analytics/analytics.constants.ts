/** A stop whose dwell exceeds this is a detention candidate (strictly greater). */
export const DETENTION_THRESHOLD_MINUTES = 120;

/** Longest date range one request may cover, inclusive of both ends. */
export const MAX_RANGE_DAYS = 366;

/** Ranges up to this many days trend per day; longer ones trend per week. */
export const DAILY_TREND_MAX_DAYS = 31;

export const METERS_PER_MILE = 1609.344;

/** Delivery rates are stored in US cents; deliveries carry no currency of their own. */
export const DELIVERY_RATE_CURRENCY = "USD";

/** The By lane table lists at most this many lanes, the busiest first. */
export const MAX_LANES = 20;
