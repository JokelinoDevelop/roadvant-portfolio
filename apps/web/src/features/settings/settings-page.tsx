import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Bell, Building2, Hourglass, UserRound } from "lucide-react";
import type { ReactNode } from "react";

import { RecordHeading } from "@/components/app/record-heading";
import { TopBar } from "@/components/app/top-bar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authQueries } from "@/features/auth/auth.queries";
import { canManageOrganizationSettings } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";

import { DetentionSettingsSection } from "./detention-settings/detention-settings-section";
import { NotificationSettingsSection } from "./notification-settings/notification-settings-section";
import { OrganizationSettingsSection } from "./organization-settings/organization-settings-section";
import { ProfileSettingsSection } from "./profile-settings/profile-settings-section";
import { SettingsCard } from "./shared/settings-card";
import type { SettingsSection } from "./shared/settings-search";

const sectionLabels: Record<SettingsSection, string> = {
  organization: "Organization",
  detention: "Detention",
  notifications: "Notifications",
  profile: "Your profile",
};

const sectionIcons: Record<SettingsSection, ReactNode> = {
  organization: <Building2 aria-hidden="true" />,
  detention: <Hourglass aria-hidden="true" />,
  notifications: <Bell aria-hidden="true" />,
  profile: <UserRound aria-hidden="true" />,
};

/** The section list's width; the legal links line up with the cards. */
const NAV_WIDTH = "md:grid-cols-[12.5rem_minmax(0,1fr)]";

/**
 * Settings as separate sections with their own save, one shown at a time.
 * Every section stays mounted, so switching never drops an unsaved draft.
 */
export function SettingsPage() {
  const { activeOrganization } = useActiveOrganization();
  const { section } = useSearch({ from: "/_protected/settings/" });
  const navigate = useNavigate({ from: "/settings/" });

  const { data: session } = useSuspenseQuery({
    ...authQueries.session(),
    select: (value) => value.data,
  });

  const sections: SettingsSection[] = activeOrganization
    ? ["organization", "detention", "notifications", "profile"]
    : ["profile"];

  const current = section && sections.includes(section) ? section : sections[0];

  return (
    <div className="bg-muted flex min-h-full flex-col">
      <TopBar />
      <div className="flex flex-1 flex-col px-4 pt-5 pb-8 md:px-6">
        {/* From the page's left edge like every list, and no wider than its
            two columns read well. */}
        <div className="grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] gap-5">
          <RecordHeading
            meta={activeOrganization?.name ?? session?.user.name}
            title="Settings"
          />
          <Tabs
            className={`max-md:flex-col md:grid ${NAV_WIDTH} md:items-start`}
            orientation="vertical"
            onValueChange={(value: SettingsSection) => {
              void navigate({
                replace: true,
                search: (previous) => ({ ...previous, section: value }),
              });
            }}
            value={current}
          >
            <TabsList
              aria-label="Settings sections"
              className="mb-4 w-full flex-row! justify-start max-md:overflow-x-auto md:sticky md:top-16 md:mr-4 md:mb-0 md:flex-col! md:items-stretch"
              variant="nav"
            >
              {sections.map((id) => (
                <TabsTrigger
                  className="shrink-0 justify-start max-md:w-auto max-md:flex-none md:w-full"
                  key={id}
                  value={id}
                >
                  {sectionIcons[id]}
                  {sectionLabels[id]}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="@container/settings min-w-0">
              {activeOrganization ? (
                <TabsContent keepMounted value="organization">
                  <OrganizationSettingsSection
                    key={activeOrganization.id}
                    organization={activeOrganization}
                  />
                </TabsContent>
              ) : null}

              {activeOrganization ? (
                <TabsContent keepMounted value="detention">
                  <SettingsCard
                    description="How long a truck may wait at a stop before the time is billed to the customer."
                    title="Detention"
                  >
                    <DetentionSettingsSection
                      canManage={canManageOrganizationSettings(
                        activeOrganization.role
                      )}
                      key={activeOrganization.id}
                      organizationId={activeOrganization.id}
                    />
                  </SettingsCard>
                </TabsContent>
              ) : null}

              {activeOrganization ? (
                <TabsContent keepMounted value="notifications">
                  <SettingsCard
                    description={`These are yours alone; other people in ${activeOrganization.name} choose their own. A notification turned off in the app is not emailed either.`}
                    title="Notifications"
                  >
                    <NotificationSettingsSection
                      key={activeOrganization.id}
                      organizationId={activeOrganization.id}
                    />
                  </SettingsCard>
                </TabsContent>
              ) : null}

              <TabsContent keepMounted value="profile">
                {session ? (
                  <ProfileSettingsSection
                    key={session.user.id}
                    user={session.user}
                  />
                ) : null}
              </TabsContent>
            </div>
          </Tabs>

          <div className={`md:grid ${NAV_WIDTH} md:gap-2`}>
            <nav
              aria-label="Legal documents"
              className="text-muted-foreground text-meta flex flex-wrap gap-x-6 gap-y-2 border-t pt-5 md:col-start-2"
            >
              <Link className="hover:text-foreground" to="/legal/terms">
                Terms of Service
              </Link>
              <Link className="hover:text-foreground" to="/legal/privacy">
                Privacy Policy
              </Link>
              <Link className="hover:text-foreground" to="/legal/dpa">
                Data Processing Agreement
              </Link>
            </nav>
          </div>
        </div>
      </div>
    </div>
  );
}
