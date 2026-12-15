function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getErrorMessages(error: unknown): string[] {
  if (Array.isArray(error)) {
    return error.flatMap(getErrorMessages);
  }

  if (typeof error === "string") {
    return error ? [error] : [];
  }

  if (isRecord(error)) {
    if (Array.isArray(error.issues)) {
      return error.issues.flatMap(getErrorMessages);
    }

    if (typeof error.message === "string") {
      return error.message ? [error.message] : [];
    }
  }

  if (error === null || error === undefined) {
    return [];
  }

  return [String(error)];
}
