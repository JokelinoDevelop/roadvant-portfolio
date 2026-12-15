import {
  ORGANIZATION_ROLES,
  organizationRoleDetails,
} from "@roadvant/shared/organization-permissions";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { z } from "zod";

import { AppButton } from "@/components/app/app-button";
import { FormAlert } from "@/components/app/form-alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  AuthFootnote,
  AuthHeading,
  AuthSplitLayout,
} from "@/features/auth/auth-split-layout";
import { authQueries } from "@/features/auth/auth.queries";
import { useNow } from "@/hooks/use-now";
import { getInitials } from "@/utils/get-initials";

import { useAcceptInvitation } from "./accept-invitation.mutation";

type AcceptInvitationPageProps = {
  invitationId?: string;
  session: {
    user: {
      email: string;
      name: string;
    };
  } | null;
};

export function AcceptInvitationPage({
  invitationId,
  session,
}: AcceptInvitationPageProps) {
  if (!invitationId) {
    return <InvalidInvitation />;
  }

  return (
    <AuthSplitLayout>
      {session ? (
        <SignedInInvitation invitationId={invitationId} session={session} />
      ) : (
        <SignedOutInvitation invitationId={invitationId} />
      )}
    </AuthSplitLayout>
  );
}

type SignedInInvitationProps = {
  invitationId: string;
  session: NonNullable<AcceptInvitationPageProps["session"]>;
};

function SignedInInvitation({
  invitationId,
  session,
}: SignedInInvitationProps) {
  const invitation = useQuery(authQueries.invitation(invitationId));
  const { isPending, mutate } = useAcceptInvitation();

  const refusal =
    invitation.data?.outcome === "refused" ? invitation.data.message : null;

  const found =
    invitation.data?.outcome === "found" ? invitation.data.invitation : null;

  if (refusal) {
    return (
      <>
        <AuthHeading
          description={
            <>
              You are signed in as{" "}
              <strong className="text-foreground font-medium">
                {session.user.email}
              </strong>
              .
            </>
          }
          title="Join your team"
        />
        <FormAlert title={refusal} tone="error">
          Ask whoever invited you to send a new invitation to this address.
        </FormAlert>
        <Button
          className="w-full"
          nativeButton={false}
          render={<Link to="/dashboard" />}
          size="lg"
          variant="outline"
        >
          Go to Roadvant
        </Button>
      </>
    );
  }

  return (
    <>
      {found ? (
        <InvitationSummary invitation={found} />
      ) : (
        <AuthHeading title="Join your team" />
      )}

      <p className="text-muted-foreground text-sm">
        You are signed in as{" "}
        <strong className="text-foreground font-medium">
          {session.user.email}
        </strong>
        .
      </p>

      <AppButton
        className="w-full"
        disabled={invitation.isPending}
        isLoading={isPending}
        onClick={() => mutate({ invitationId })}
        size="lg"
      >
        Accept and join
        {isPending ? null : <ArrowRight data-icon="inline-end" />}
      </AppButton>

      {found ? <InvitationExpiry expiresAt={found.expiresAt} /> : null}
    </>
  );
}

type Invitation = {
  organizationName: string;
  inviterEmail: string;
  role: string;
};

type InvitationSummaryProps = { invitation: Invitation };

const roleSchema = z.enum(ORGANIZATION_ROLES);

/** "You are invited to join Cedar Ridge Freight", who asked and as what. */
function InvitationSummary({ invitation }: InvitationSummaryProps) {
  const role = roleSchema.safeParse(invitation.role);
  const roleDetails = role.success ? organizationRoleDetails[role.data] : null;
  const inviterName = invitation.inviterEmail.split("@")[0] ?? "";

  return (
    <>
      <InvitationHeading organizationName={invitation.organizationName} />

      <div className="bg-wash border-border text-control flex items-start gap-3 rounded-lg border px-3 py-2.5">
        <Avatar size="sm">
          <AvatarFallback>
            {getInitials(inviterName.replaceAll(/[._-]+/gu, " "))}
          </AvatarFallback>
        </Avatar>
        <p className="min-w-0 flex-1">
          <span className="break-all">{invitation.inviterEmail}</span> invited
          you
          {roleDetails ? (
            <>
              {" "}
              as a{" "}
              <strong className="font-semibold">{roleDetails.label}</strong>.{" "}
              {roleDetails.description}
            </>
          ) : (
            "."
          )}
        </p>
      </div>
    </>
  );
}

type InvitationHeadingProps = { organizationName: string };

/** The company's mark beside "You are invited to join" and its name. */
function InvitationHeading({ organizationName }: InvitationHeadingProps) {
  return (
    <div className="flex items-center gap-3">
      <Avatar shape="brand" size="lg">
        <AvatarFallback>{getInitials(organizationName)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="text-muted-foreground text-sm">You are invited to join</p>
        <h1 className="text-xl font-semibold break-words">
          {organizationName}
        </h1>
      </div>
    </div>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

type InvitationExpiryProps = { expiresAt: Date | string };

/** "This invitation expires in 6 days", once the browser clock is known. */
function InvitationExpiry({ expiresAt }: InvitationExpiryProps) {
  const now = useNow(60_000);

  if (now === null) {
    return null;
  }

  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - now) / DAY_MS);

  return (
    <AuthFootnote>
      {daysLeft <= 1
        ? "This invitation expires within a day."
        : `This invitation expires in ${daysLeft} days.`}
    </AuthFootnote>
  );
}

type SignedOutInvitationProps = { invitationId: string };

/**
 * Before signing in: which company is asking and which address it asked, then
 * the one way forward. An address with an account signs in, any other
 * creates one, and either comes back here to accept.
 */
function SignedOutInvitation({ invitationId }: SignedOutInvitationProps) {
  const { data: summary } = useSuspenseQuery(
    authQueries.publicInvitation(invitationId)
  );

  if (summary.outcome === "gone") {
    return (
      <>
        <AuthHeading
          description="It may have expired, been canceled or already been used. Ask whoever invited you to send a new one."
          title="This invitation is no longer valid"
        />
        <Button
          className="w-full"
          nativeButton={false}
          render={<Link to="/" />}
          size="lg"
          variant="outline"
        >
          Go to sign in
        </Button>
      </>
    );
  }

  const { hasAccount, invitedEmail, organizationName } = summary.invitation;

  const search = {
    invitedEmail,
    redirect: `/accept-invitation?invitationId=${encodeURIComponent(invitationId)}`,
  };

  return (
    <>
      <InvitationHeading organizationName={organizationName} />

      <p className="text-muted-foreground text-sm">
        This invitation was sent to{" "}
        <strong className="text-foreground font-medium break-all">
          {invitedEmail}
        </strong>
        .{" "}
        {hasAccount
          ? "Sign in with that account to accept it."
          : "Create an account with that address to accept it."}
      </p>

      <Button
        className="w-full"
        nativeButton={false}
        render={<Link search={search} to={hasAccount ? "/" : "/register"} />}
        size="lg"
      >
        {hasAccount ? "Sign in to accept" : "Create account to accept"}
        <ArrowRight data-icon="inline-end" />
      </Button>
    </>
  );
}

function InvalidInvitation() {
  return (
    <AuthSplitLayout>
      <AuthHeading
        description="This invitation link is missing its invitation ID or is no longer valid."
        title="Invalid invitation"
      />
      <Button
        className="w-full"
        nativeButton={false}
        render={<Link to="/" />}
        size="lg"
      >
        Return to sign in
      </Button>
    </AuthSplitLayout>
  );
}
