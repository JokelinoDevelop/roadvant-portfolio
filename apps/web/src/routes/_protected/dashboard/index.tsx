import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * The dashboard became the dispatch board. Sign-in and old links still land
 * here, so this forwards them, on the server for the first request.
 */
export const Route = createFileRoute("/_protected/dashboard/")({
  beforeLoad: () => {
    throw redirect({ replace: true, to: "/deliveries" });
  },
});
