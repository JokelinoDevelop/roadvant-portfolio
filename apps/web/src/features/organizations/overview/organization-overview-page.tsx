import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { OrganizationDate } from "@/components/app/organization-time";
import { PlatformEyebrow } from "@/components/app/platform-eyebrow";
import { RecordHeader } from "@/components/app/record-header";
import { RecordNotFound } from "@/components/app/record-not-found";
import { StatusChip } from "@/components/app/status-badge";
import { TopBar } from "@/components/app/top-bar";
import { DataTableError } from "@/components/table/data-table-error";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { isMissingRecordError } from "@/lib/missing-record";

import { DeleteOrganizationDialog } from "../delete-organization/delete-organization-dialog";
import { EditOrganizationDialog } from "../edit-organization/edit-organization-dialog";
import { organizationsQueries } from "../organizations.queries";
import type { OrganizationOverview } from "../organizations.types";
import {
  DeletionChip,
  OrganizationMark,
} from "../shared/organization-identity-cell";
import { OrganizationFacts } from "./organization-facts";
import { OrganizationMembersCard } from "./organization-members-card";

type OrganizationOverviewPageProps = {
  organizationId: string;
};

/** One organization as the platform admin sees it: size, activity, people. */
export function OrganizationOverviewPage({
  organizationId,
}: OrganizationOverviewPageProps) {
  const { data, error, isError, isPending, refetch } = useQuery(
    organizationsQueries.overview(organizationId)
  );

  const notFound = isError && isMissingRecordError(error);

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar
        current={data?.name}
        parent={<Link to="/organizations">Organizations</Link>}
      />

      {isPending ? (
        <div className="grid gap-5 px-4 pt-5 md:px-6">
          <Skeleton className="h-60" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
            <Skeleton className="h-80" />
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : null}

      {notFound ? <OrganizationNotFound /> : null}

      {isError && !notFound ? (
        <div className="p-6">
          <DataTableError
            description="Check your connection and try loading this organization again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load organization"
          />
        </div>
      ) : null}

      {data ? <OrganizationDocument organization={data} /> : null}
    </div>
  );
}

/** An organization id that is malformed, or of one that no longer exists. */
export function OrganizationNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/organizations"
        >
          <ArrowLeft />
          Back to organizations
        </Link>
      }
      description="This organization doesn't exist, or has been deleted."
      title="Organization not found"
    />
  );
}

type OrganizationDocumentProps = { organization: OrganizationOverview };

function OrganizationDocument({ organization }: OrganizationDocumentProps) {
  return (
    <div className="flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6">
      <OrganizationHeader organization={organization} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <OrganizationMembersCard members={organization.members} />
        <OrganizationFacts organization={organization} />
      </div>
    </div>
  );
}

type OrganizationHeaderProps = { organization: OrganizationOverview };

/** The organization's mark, state, name and actions, numbers underneath. */
function OrganizationHeader({ organization }: OrganizationHeaderProps) {
  const navigate = useNavigate();

  const [activeDialog, setActiveDialog] = useState<"edit" | "delete" | null>(
    null
  );

  return (
    <>
      <RecordHeader
        actions={
          <>
            <Button onClick={() => setActiveDialog("edit")} variant="outline">
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <DropdownMenu>
              <MoreMenuTrigger
                aria-label={`More actions for ${organization.name}`}
              />
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  onClick={() => setActiveDialog("delete")}
                  variant="destructive"
                >
                  <Trash2 aria-hidden="true" />
                  Delete organization
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
        mark={<OrganizationMark organization={organization} shape="record" />}
        meta={
          <>
            <span className="text-control">
              <PlatformEyebrow />
            </span>
            {organization.deletionScheduledFor ? (
              <DeletionChip scheduledFor={organization.deletionScheduledFor} />
            ) : null}
            {organization.owner ? null : (
              <StatusChip tone="at-risk">No owner</StatusChip>
            )}
          </>
        }
        name={organization.name}
        stats={<OrganizationNumbers organization={organization} />}
        subtitle={
          <>
            {organization.slug} · on Roadvant since{" "}
            <OrganizationDate value={organization.createdAt} />
          </>
        }
      />

      <EditOrganizationDialog
        onOpenChange={(open) => setActiveDialog(open ? "edit" : null)}
        open={activeDialog === "edit"}
        organization={organization}
      />
      <DeleteOrganizationDialog
        onDeleted={() => {
          void navigate({ to: "/organizations" });
        }}
        onOpenChange={(open) => setActiveDialog(open ? "delete" : null)}
        open={activeDialog === "delete"}
        organization={organization}
      />
    </>
  );
}

type OrganizationNumbersProps = { organization: OrganizationOverview };

/** How big and how busy the organization is, live from the API. */
function OrganizationNumbers({ organization }: OrganizationNumbersProps) {
  return (
    <KpiTiles className="rounded-none border-0 shadow-none" columns={5}>
      <KpiTile
        detail={
          organization.memberCount === 1
            ? "Just the owner"
            : "People who sign in"
        }
        label="Members"
        value={organization.memberCount}
      />
      <KpiTile
        detail="Waiting for a driver or under way"
        label="Active loads"
        tone="accent"
        value={organization.activeDeliveryCount}
      />
      <KpiTile
        detail="Completed in the last 30 days"
        label="Delivered"
        tone="on-time"
        value={organization.completedDeliveriesLast30Days}
      />
      <KpiTile
        detail="Not archived"
        label="Customers"
        value={organization.customerCount}
      />
      <KpiTile
        detail={
          organization.carrierCount === 1
            ? "And 1 carrier"
            : `And ${organization.carrierCount} carriers`
        }
        label="Drivers"
        value={organization.driverCount}
      />
    </KpiTiles>
  );
}
