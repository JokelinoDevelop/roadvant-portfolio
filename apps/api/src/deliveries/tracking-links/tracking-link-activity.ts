/** Stable event ID for a link action; each action happens at most once per link. */
export function trackingLinkActivityId(
  linkId: string,
  action: "created" | "emailed" | "revoked"
) {
  return `tracking-link:${linkId}:${action}`;
}
