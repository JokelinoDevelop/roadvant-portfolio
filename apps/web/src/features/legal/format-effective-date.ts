const effectiveDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** A document version (`YYYY-MM-DD`) as a calendar date, the same on server and client. */
export function formatEffectiveDate(version: string) {
  return effectiveDateFormat.format(new Date(`${version}T00:00:00Z`));
}
