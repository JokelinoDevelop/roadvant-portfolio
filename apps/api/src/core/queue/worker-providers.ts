import type { Provider } from "@nestjs/common";

import { env } from "@/env";

/** Whether this process runs queue processors and scheduled jobs. */
export function runsWorkers() {
  return env.PROCESS_ROLE !== "api";
}

/**
 * The providers that only a worker runs: `@Processor` classes, reconcilers,
 * classes that register job schedulers, and the attention scan. An `api`
 * process leaves them out, so it serves HTTP and enqueues jobs but never
 * processes one. Queue producers (`*.queue.ts` classes that only add jobs) stay
 * unconditional: the API must be able to enqueue.
 *
 * Nothing an API-side provider injects may be listed here, or an `api`
 * process fails to start (the `PROCESS_ROLE=api` e2e test checks this).
 */
export function workerProviders(providers: Provider[]): Provider[] {
  return runsWorkers() ? providers : [];
}
