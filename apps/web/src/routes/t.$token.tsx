import { createFileRoute, notFound } from "@tanstack/react-router";

import { PublicTrackingPage } from "@/features/public-tracking/public-tracking-page";
import { PublicTrackingUnavailable } from "@/features/public-tracking/public-tracking-unavailable";
import {
  isLinkUnavailable,
  publicTrackingQueries,
} from "@/features/public-tracking/public-tracking.queries";

export const Route = createFileRoute("/t/$token")({
  component: RouteComponent,
  // The token is a credential: keep this page out of caches and search
  // indexes, and stop the browser sending it onward in a Referer header (the
  // map tiles are a third-party request).
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.query(publicTrackingQueries.get(params.token));
    } catch (error) {
      if (error instanceof Error && isLinkUnavailable(error)) {
        // Renders the unavailable state with a real 404 status.
        throw notFound();
      }

      throw error;
    }
  },
  head: () => ({
    meta: [
      { title: "Shipment tracking" },
      { content: "noindex, nofollow", name: "robots" },
      { content: "no-referrer", name: "referrer" },
    ],
  }),
  headers: () => ({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  }),
  notFoundComponent: PublicTrackingUnavailable,
});

function RouteComponent() {
  const { token } = Route.useParams();

  return <PublicTrackingPage token={token} />;
}
