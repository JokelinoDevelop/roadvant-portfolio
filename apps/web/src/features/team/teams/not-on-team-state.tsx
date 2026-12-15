import { EmptyState } from "@/components/app/empty-state";

/**
 * Shown instead of a page's records to a member set to Team customers who is
 * on no team: the API returns nothing for them, and this says why.
 */
export function NotOnTeamState() {
  return (
    <div className="px-4 py-16">
      <EmptyState
        description="Ask an owner or manager to add you to a team to see its customers and loads."
        illustration="no-requests"
        title="You're not on a team yet"
      />
    </div>
  );
}
