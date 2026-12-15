import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";

/**
 * The visitor's address during SSR, or `undefined` in the browser. Server-side
 * calls to the API otherwise all arrive from the web server's own address, so
 * the API's per-client rate limits would pool every visitor into one bucket.
 */
export const getIncomingClientIp = createIsomorphicFn().server(() =>
  getRequestIP({ xForwardedFor: true })
);
