// oxlint-disable typescript/consistent-type-definitions
import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { setupApiClient } from "@/lib/api-client";
import { createQueryClient } from "@/lib/query-client";

import { routeTree } from "./routeTree.gen";

setupApiClient();

export function getRouter() {
  // Per router, which under SSR means per request — see `lib/query-client.ts`.
  const queryClient = createQueryClient();

  const router = createTanStackRouter({
    context: {
      queryClient,
    },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    // A change of page fades the page area (styles.css, "Page changes"). A
    // search-only change (a tab, a filter, the next page of a list) is the
    // same page updating in place, so it never starts a transition.
    defaultViewTransition: {
      types: ({ pathChanged }) => (pathChanged ? ["page"] : false),
    },
    routeTree,
    scrollRestoration: true,
  });

  // Dehydrates loader-warmed queries into the SSR payload and rehydrates them
  // on the client. Also mounts `QueryClientProvider` (`wrapQueryClient`) and
  // forwards `redirect()`s thrown from queries (`handleRedirects`).
  setupRouterSsrQueryIntegration({ queryClient, router });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
