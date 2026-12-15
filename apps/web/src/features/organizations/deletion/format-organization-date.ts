/** A date in the organization's own zone, e.g. "December 17, 2026". */
export function formatOrganizationDate(instant: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone,
  }).format(new Date(instant));
}
