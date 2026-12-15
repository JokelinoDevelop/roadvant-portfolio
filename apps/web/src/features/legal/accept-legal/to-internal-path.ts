const FALLBACK_PATH = "/dashboard";

/**
 * The path to continue to after accepting, limited to this site: a value that
 * is not a same-site path (`https://…`, `//host`, `/\host`) falls back to the
 * dashboard, so the redirect cannot send anyone elsewhere.
 */
export function toInternalPath(value: string | undefined) {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return FALLBACK_PATH;
  }

  return value;
}
