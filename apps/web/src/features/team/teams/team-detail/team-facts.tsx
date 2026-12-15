import {
  FactRow,
  FactsList,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import { OrganizationDate } from "@/components/app/organization-time";

import { TeamActivityFeed } from "../team-activity/team-activity-feed";
import type { TeamDetail } from "./team-detail.types";

type TeamFactsProps = {
  organizationId: string;
  team: TeamDetail;
  /** Opens the Activity tab; absent for those who cannot change the team. */
  onViewAllActivity?: () => void;
};

/** Beside the team: when it was made, and who changed it lately. */
export function TeamFacts({
  organizationId,
  team,
  onViewAllActivity,
}: TeamFactsProps) {
  return (
    <FactsPanel aria-label="Team properties">
      <FactsSection title="Details">
        <FactsList>
          <FactRow label="Created">
            <OrganizationDate value={team.createdAt} />
          </FactRow>
          <FactRow label="Last changed">
            <OrganizationDate value={team.updatedAt} />
          </FactRow>
        </FactsList>
      </FactsSection>
      {onViewAllActivity ? (
        <FactsSection title="Latest activity">
          <TeamActivityFeed
            onViewAll={onViewAllActivity}
            organizationId={organizationId}
            teamId={team.id}
          />
        </FactsSection>
      ) : null}
    </FactsPanel>
  );
}
