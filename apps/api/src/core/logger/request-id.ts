import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { z } from "zod";

export const REQUEST_ID_HEADER = "X-Request-Id";

/**
 * Accepted incoming ids: what a load balancer or client generates (UUIDs,
 * random tokens), nothing that could smuggle text into the logs.
 */
const incomingRequestIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/u);

/**
 * The request's id for pino-http: the caller's `X-Request-Id` when it looks
 * like an id, otherwise a new UUID. Echoed on the response so a client error
 * report and the server's log line can be matched.
 */
export function assignRequestId(
  request: IncomingMessage,
  response: ServerResponse
) {
  const incoming = incomingRequestIdSchema.safeParse(
    request.headers["x-request-id"]
  );

  const requestId = incoming.success ? incoming.data : randomUUID();

  response.setHeader(REQUEST_ID_HEADER, requestId);

  return requestId;
}
