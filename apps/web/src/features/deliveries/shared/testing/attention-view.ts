import type { QueryClient } from "@tanstack/react-query";

import { deliveriesKeys } from "../../deliveries.queries";
import { attentionViewParams } from "../delivery-list-views";

const emptyPage = (pageSize: number) => ({
  data: [],
  meta: {
    attentionCount: 0,
    listAttentionCount: 0,
    page: 1,
    pageCount: 0,
    pageSize,
    statusCounts: {},
    today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
    total: 0,
  },
});

/**
 * Caches an empty Needs attention page, so list tests see the Active default
 * and their mocked requests serve only the list under test.
 */
export function seedEmptyAttentionView(
  queryClient: QueryClient,
  organizationIds: string[]
) {
  for (const organizationId of organizationIds) {
    queryClient.setQueryData(
      deliveriesKeys.list({ organizationId, query: attentionViewParams }),
      emptyPage(attentionViewParams.pageSize)
    );
  }
}
