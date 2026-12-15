import type { FindLoggedInUserOrganizationsResponseDtoOutput } from "@roadvant/api-client";
import { Link } from "@tanstack/react-router";

import { OrganizationDangerZone } from "@/features/organizations/deletion/organization-danger-zone";
import { OrganizationExportCard } from "@/features/organizations/export/organization-export-card";
import {
  canDeleteOrganization,
  canManageOrganizationSettings,
} from "@/features/organizations/organization-permissions";
import { formatTimeZoneLabel } from "@/lib/time-zone-name";
import { cn } from "@/lib/utils";

import {
  SettingsCard,
  SettingsColumns,
  SettingsReadOnlyRow,
} from "../shared/settings-card";
import { OrganizationSettingsForm } from "./organization-settings-form";

type OrganizationSettingsSectionProps = {
  organization: FindLoggedInUserOrganizationsResponseDtoOutput[number];
};

/**
 * The organization's name, time zone and automation; its data export; and,
 * for owners, deleting it. Members who may not change these read them.
 */
export function OrganizationSettingsSection({
  organization,
}: OrganizationSettingsSectionProps) {
  const canManage = canManageOrganizationSettings(organization.role);
  const isOwner = canDeleteOrganization(organization.role);

  return (
    <SettingsColumns
      aside={
        <>
          <SettingsCard title="Your data">
            {isOwner ? (
              <OrganizationExportCard
                organizationId={organization.id}
                timeZone={organization.timeZone}
              />
            ) : null}
            <p
              className={cn(
                "text-muted-foreground text-meta",
                isOwner && "border-border-soft border-t pt-3.5"
              )}
            >
              How Roadvant processes your organization’s records:{" "}
              <Link
                className="text-primary-text hover:underline"
                to="/legal/dpa"
              >
                Data Processing Agreement
              </Link>
            </p>
          </SettingsCard>

          {isOwner ? (
            <SettingsCard
              description="Only owners see this."
              title="Danger zone"
              tone="danger"
            >
              <OrganizationDangerZone organization={organization} />
            </SettingsCard>
          ) : null}
        </>
      }
    >
      <SettingsCard
        description={
          canManage
            ? `Shared by everyone in ${organization.name}.`
            : "Only owners and managers can change these."
        }
        title="Organization"
      >
        {canManage ? (
          <OrganizationSettingsForm
            organizationId={organization.id}
            savedValues={{
              name: organization.name,
              timeZone: organization.timeZone,
              autoStopProgressEnabled: organization.autoStopProgressEnabled,
              approachEmailsEnabled: organization.approachEmailsEnabled,
              delayEmailsEnabled: organization.delayEmailsEnabled,
              contactPhone: organization.contactPhone ?? "",
              contactEmail: organization.contactEmail ?? "",
            }}
          />
        ) : (
          <dl className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
            <SettingsReadOnlyRow label="Name" value={organization.name} />
            <SettingsReadOnlyRow
              label="Time zone"
              value={formatTimeZoneLabel(organization.timeZone)}
            />
            <SettingsReadOnlyRow
              label="Arrivals"
              value={
                organization.autoStopProgressEnabled
                  ? "Recorded automatically from location"
                  : "Recorded by drivers and dispatchers"
              }
            />
            <SettingsReadOnlyRow
              label="Approach emails"
              value={
                organization.approachEmailsEnabled
                  ? "Sent when the truck is about 30 minutes away"
                  : "Off"
              }
            />
            <SettingsReadOnlyRow
              label="Delay emails"
              value={
                organization.delayEmailsEnabled
                  ? "Sent to the customer when a load is running late"
                  : "Off"
              }
            />
            <SettingsReadOnlyRow
              label="Customers call"
              value={organization.contactPhone || "No number set"}
            />
            <SettingsReadOnlyRow
              label="Customers write to"
              value={organization.contactEmail || "No address set"}
            />
          </dl>
        )}
      </SettingsCard>
    </SettingsColumns>
  );
}
