import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { detentionSettingsQueries } from "@/features/settings/detention-settings/detention-settings.queries";
import { notificationSettingsQueries } from "@/features/settings/notification-settings/notification-settings.queries";
import { SettingsPage } from "@/features/settings/settings-page";
import { settingsSearchSchema } from "@/features/settings/shared/settings-search";

export const Route = createFileRoute("/_protected/settings/")({
  component: SettingsPage,
  validateSearch: settingsSearchSchema,
  search: {
    middlewares: [stripSearchParams(settingsSearchSchema.parse({}))],
  },
  // A query first started during SSR would hydrate as a fetch that never
  // settles; the section shows its own error if this prefetch fails.
  loader: async ({ context }) => {
    const organizationId = context.session.activeOrganizationId;

    if (organizationId) {
      await Promise.allSettled([
        context.queryClient.query(
          detentionSettingsQueries.organization(organizationId)
        ),
        context.queryClient.query(
          notificationSettingsQueries.organization(organizationId)
        ),
      ]);
    }

    return null;
  },
  staticData: { crumb: "Settings" },
});
