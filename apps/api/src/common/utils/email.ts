/** Normalizes an email address for case-insensitive comparisons and storage. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
