import {
  BarChart3,
  Building2,
  CircleUserRound,
  Container,
  IdCard,
  LayoutGrid,
  MapPinned,
  Settings,
  SquareKanban,
  Users,
} from "lucide-react";

import type { CommandMenuDestination } from "@/components/app/command-menu";

/** Operations, first part: the loads themselves, on one board. */
export const dispatchNavigation: CommandMenuDestination[] = [
  { icon: <SquareKanban />, label: "Dispatch board", to: "/deliveries" },
];

/** Operations, second part: who and where loads go. */
export const recordsNavigation: CommandMenuDestination[] = [
  { icon: <Building2 />, label: "Customers", to: "/customers" },
  { icon: <Container />, label: "Carriers", to: "/carriers" },
  { icon: <IdCard />, label: "Drivers", to: "/drivers" },
  { icon: <MapPinned />, label: "Zones", to: "/zones" },
];

export const insightsNavigation: CommandMenuDestination[] = [
  { icon: <BarChart3 />, label: "Analytics", to: "/analytics" },
];

export const workspaceNavigation: CommandMenuDestination[] = [
  { icon: <Users />, label: "People", to: "/team" },
  { icon: <Settings />, label: "Settings", to: "/settings" },
];

/** Shown only to platform admins. */
export const platformAdminNavigation: CommandMenuDestination[] = [
  { icon: <CircleUserRound />, label: "Users", to: "/users" },
  { icon: <LayoutGrid />, label: "Organizations", to: "/organizations" },
];
