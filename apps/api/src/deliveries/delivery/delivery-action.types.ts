// oxlint-disable-next-line eslint/no-redeclare
export const DeliveryAction = {
  /** Update delivery details. */
  Edit: "edit",
  /** Replace the ordered delivery stop plan. */
  ReplaceStops: "replace_stops",
  /** Cancel the delivery. */
  Cancel: "cancel",
  /** Send or reassign a driver request. */
  SendRequest: "send_request",
  /** Revoke the active driver request. */
  RevokeRequest: "revoke_request",
  /** Retry the latest failed driver request email. */
  RetryEmail: "retry_email",
  /** Mark a departed delivery complete. */
  Complete: "complete",
  /** Record, correct, or clear a stop arrival or departure. */
  RecordStopProgress: "record_stop_progress",
} as const;

export type DeliveryAction =
  (typeof DeliveryAction)[keyof typeof DeliveryAction];

// SAFETY: DeliveryAction contains eight values, so Object.values returns a non-empty tuple.
export const deliveryActionValues = Object.values(DeliveryAction) as [
  DeliveryAction,
  ...DeliveryAction[],
];
