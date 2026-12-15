import { useQuery } from "@tanstack/react-query";
import { Building2, Share2, Truck, UsersRound } from "lucide-react";

import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";

import { teamsQueries } from "../teams.queries";

type TeamNumbersProps = {
  organizationId: string;
  teamId: string;
  memberCount: number;
};

/** The team in four numbers: its people, its customers and their work. */
export function TeamNumbers({
  organizationId,
  teamId,
  memberCount,
}: TeamNumbersProps) {
  const { data: customers, isPending } = useQuery(
    teamsQueries.customers(organizationId, teamId)
  );

  const openLoadCount = customers?.reduce(
    (total, customer) => total + customer.openLoadCount,
    0
  );

  const sharedCount = customers?.filter(
    (customer) => customer.teams.length > 1
  ).length;

  return (
    <KpiTiles className="rounded-none border-0 shadow-none" columns={4}>
      <KpiTile icon={<UsersRound />} label="Members" value={memberCount} />
      <KpiTile
        icon={<Building2 />}
        label="Customers"
        loading={isPending}
        value={customers?.length ?? "—"}
      />
      <KpiTile
        icon={<Truck />}
        label="Open loads"
        loading={isPending}
        tone="accent"
        value={openLoadCount ?? "—"}
      />
      <KpiTile
        icon={<Share2 />}
        label="Shared with other teams"
        loading={isPending}
        value={sharedCount ?? "—"}
      />
    </KpiTiles>
  );
}
