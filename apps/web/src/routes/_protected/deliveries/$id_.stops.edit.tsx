import { createFileRoute, redirect } from "@tanstack/react-router";

import { deliveryListSearchSchema } from "@/features/deliveries/shared/delivery-list-search";

// Preserve old bookmarks while stop management lives on delivery details.
export const Route = createFileRoute("/_protected/deliveries/$id_/stops/edit")({
  validateSearch: deliveryListSearchSchema,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: "/deliveries/$id",
      params: { id: params.id },
      search,
      replace: true,
    });
  },
});
