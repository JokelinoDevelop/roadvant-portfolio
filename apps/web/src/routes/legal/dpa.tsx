import { createFileRoute } from "@tanstack/react-router";

import { DpaPage } from "@/features/legal/dpa-page";

export const Route = createFileRoute("/legal/dpa")({
  component: DpaPage,
  head: () => ({ meta: [{ title: "Data Processing Agreement · Roadvant" }] }),
});
