/** Stable event ID for a document action; each happens at most once per document. */
export function documentActivityId(
  documentId: string,
  action: "uploaded" | "deleted"
) {
  return `document:${documentId}:${action}`;
}
