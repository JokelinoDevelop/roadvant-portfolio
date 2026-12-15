import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";

import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";

/** `draft`: an unfinished load an old link pointed the builder at. */
const newLoadSearchSchema = z.object({ draft: z.string().optional() });

export const Route = createFileRoute("/_protected/deliveries/new")({
  component: RouteComponent,
  validateSearch: newLoadSearchSchema,
});

/**
 * Kept so old links work. A new load is a dialog now: this lands on the
 * board with it open, and a link to an unfinished load opens that load's
 * page. A role that cannot create loads just lands on the board.
 */
function RouteComponent() {
  const openCreateDelivery = useOpenCreateDelivery();
  const { draft } = Route.useSearch();

  useEffect(() => {
    if (!draft) {
      openCreateDelivery?.();
    }
  }, [draft, openCreateDelivery]);

  if (draft) {
    return <Navigate params={{ id: draft }} replace to="/deliveries/$id" />;
  }

  return <Navigate replace to="/deliveries" />;
}
