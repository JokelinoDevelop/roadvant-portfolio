import { INVITATION_EXPIRES_IN_HOURS } from "@roadvant/shared/organization-permissions";
import { APIError } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { z } from "zod";

import {
  DEFAULT_ORGANIZATION_TIME_ZONE,
  ianaTimeZoneSchema,
} from "@/common/schemas/time-zone.schema";
import { env } from "@/env";
import type { InvitationGrantsService } from "@/teams/invitation-grants/invitation-grants.service";

import type { AuthEmails } from "./auth-emails";
import { organizationAc, organizationRoles } from "./organization.permissions";

/**
 * Contact details customers can use: they are shown on the public tracking
 * page as a number to call and an address to write to. Blank clears one.
 */
const customerContactSchema = z.object({
  contactPhone: z
    .union([z.literal(""), z.string().trim().max(40).regex(/\d/u)])
    .nullish(),
  contactEmail: z.union([z.literal(""), z.email()]).nullish(),
});

/**
 * Organizations: who may open one, invitations (queued email, and the
 * customer access and teams an accepted one grants), the zone check on create
 * and update, and the columns Roadvant adds.
 */
export function createOrganizationPlugin(
  emails: AuthEmails,
  invitationGrants?: Pick<InvitationGrantsService, "applyAccepted">
) {
  return organization({
    ac: organizationAc,
    roles: organizationRoles,
    // Only global admins may open new organizations. The creator is added as
    // the organization's `owner`, which is what grants them update/delete —
    // the global admin role carries no organization-level permissions.
    allowUserToCreateOrganization: ({ role }) =>
      role === "admin" || role === "superadmin",
    // An unverified address may accept: the invitation link was delivered
    // to that inbox, and acceptance requires the session's email to match
    // the invited one. Verification gates only opening an organization
    // (`OrganizationsService.createOwn`).
    requireEmailVerificationOnInvitation: false,
    // Stated in the invite dialog, so set here rather than left to the default.
    invitationExpiresIn: INVITATION_EXPIRES_IN_HOURS * 60 * 60,
    // Better Auth persists the invitation before invoking this mail hook,
    // so the email is queued and retried rather than sent inline.
    async sendInvitationEmail({
      email,
      id,
      invitation,
      inviter,
      organization: organizationRecord,
    }) {
      const invitationUrl = new URL("/accept-invitation", env.WEB_APP_URL);
      invitationUrl.searchParams.set("invitationId", id);

      try {
        await emails.enqueueInvitation({
          to: email,
          invitationId: id,
          invitationUrl: invitationUrl.toString(),
          inviterName: inviter.user.name,
          organizationName: organizationRecord.name,
          expiresAt: new Date(invitation.expiresAt).getTime(),
        });
      } catch {
        throw new Error("Auth email enqueue failed");
      }
    },
    // The plugin's create and update bodies type additional fields as plain
    // strings and skip field validators, so the zone is checked here.
    organizationHooks: {
      beforeCreateOrganization: ({ organization: input }) => {
        assertTimeZone(input.timeZone);

        return Promise.resolve();
      },
      beforeUpdateOrganization: ({ organization: input }) => {
        assertTimeZone(input.timeZone);

        const contact = customerContactSchema.safeParse(input);

        if (!contact.success) {
          throw new APIError("BAD_REQUEST", {
            message: contact.error.issues.some(
              ({ path }) => path[0] === "contactPhone"
            )
              ? "Enter a phone number customers can call."
              : "Enter an email address customers can write to.",
          });
        }

        return Promise.resolve();
      },
      // Runs after the membership commits; the grants service logs and
      // survives its own failures, so acceptance never fails here.
      afterAcceptInvitation: async ({ invitation, member }) => {
        await invitationGrants?.applyAccepted({
          invitationId: invitation.id,
          organizationId: member.organizationId,
          userId: member.userId,
        });
      },
    },
    schema: {
      organization: {
        additionalFields: {
          // Defines "today" for dispatch views and counts. Changing it goes
          // through `/organization/update`, which only owners and managers
          // may call (`organization:update`).
          timeZone: {
            defaultValue: DEFAULT_ORGANIZATION_TIME_ZONE,
            input: true,
            // Optional on input so creating an organization can omit it;
            // the column is NOT NULL with the same default.
            required: false,
            type: "string",
          },
          // Record arrivals and departures from geofence visits; owners and
          // managers switch it off through `/organization/update`.
          autoStopProgressEnabled: {
            defaultValue: true,
            input: true,
            required: false,
            type: "boolean",
          },
          // Email "arriving in about 30 minutes" to shipper tracking-link
          // recipients (geofence approach alerts). Off unless switched on.
          approachEmailsEnabled: {
            defaultValue: false,
            input: true,
            required: false,
            type: "boolean",
          },
          // Email a customer's contacts when a load is running late for
          // their stop. Off unless switched on.
          delayEmailsEnabled: {
            defaultValue: false,
            input: true,
            required: false,
            type: "boolean",
          },
          // Who a customer calls or writes about a shipment; shown on the
          // public tracking page.
          contactPhone: { input: true, required: false, type: "string" },
          contactEmail: { input: true, required: false, type: "string" },
          // When an owner or manager hid the first-run setup guide for the
          // whole organization. Written only by the setup endpoints.
          setupGuideDismissedAt: {
            input: false,
            required: false,
            type: "date",
          },
          // Scheduled deletion (`organizations/deletion`). Written only by
          // the deletion endpoints; read through the organizations list.
          deletionRequestedAt: {
            input: false,
            required: false,
            returned: false,
            type: "date",
          },
          deletionScheduledFor: {
            input: false,
            required: false,
            returned: false,
            type: "date",
          },
          deletionReminderSentAt: {
            input: false,
            required: false,
            returned: false,
            type: "date",
          },
        },
      },
    },
  });
}

/** Rejects an organization write whose `timeZone`, when sent, is not IANA. */
function assertTimeZone(timeZone: string | undefined) {
  if (
    timeZone !== undefined &&
    !ianaTimeZoneSchema.safeParse(timeZone).success
  ) {
    throw new APIError("BAD_REQUEST", {
      message: "Choose a valid IANA time zone.",
    });
  }
}
