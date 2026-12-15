import {
  Building2,
  Eye,
  Pencil,
  Sparkles,
  Trash2,
  UserRoundMinus,
  UserRoundPlus,
} from "lucide-react";
import type { ReactNode } from "react";

import type { TeamActivityEvent } from "./team-activity";

/** The mark beside each kind of change, in the panel and on the Activity tab. */
export const teamActivityIcons: Record<
  TeamActivityEvent["details"]["kind"],
  ReactNode
> = {
  team_created: <Sparkles />,
  team_renamed: <Pencil />,
  team_deleted: <Trash2 />,
  member_added: <UserRoundPlus />,
  member_removed: <UserRoundMinus />,
  customer_assigned: <Building2 />,
  customer_unassigned: <Building2 />,
  member_access_changed: <Eye />,
};
