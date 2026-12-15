/** Mirrors `adminRoles` in the API's Better Auth admin plugin config. */
const PLATFORM_ADMIN_ROLES = new Set(["admin", "superadmin"]);

/** Better Auth stores several roles as one comma-separated string. */
export function isPlatformAdmin(role: string | null | undefined) {
  return (role ?? "")
    .split(",")
    .some((candidate) => PLATFORM_ADMIN_ROLES.has(candidate.trim()));
}
