/** Checks whether PostgreSQL rejected a named unique constraint. */
export function isUniqueViolation(cause: unknown, constraint: string): boolean {
  const databaseError = getDatabaseError(cause);

  return (
    databaseError?.code === "23505" && databaseError.constraint === constraint
  );
}

type DatabaseError = { code?: string; constraint?: string };

function isDatabaseError(value: unknown): value is DatabaseError {
  return (
    typeof value === "object" &&
    value !== null &&
    (!("code" in value) || typeof value.code === "string") &&
    (!("constraint" in value) || typeof value.constraint === "string")
  );
}

function getDatabaseError(cause: unknown): DatabaseError | null {
  if (isWrappedError(cause)) {
    return isDatabaseError(cause.cause) ? cause.cause : null;
  }

  return isDatabaseError(cause) ? cause : null;
}

function isWrappedError(value: unknown): value is { cause: object } {
  return (
    typeof value === "object" &&
    value !== null &&
    "cause" in value &&
    typeof value.cause === "object" &&
    value.cause !== null
  );
}
