import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { AppButton } from "@/components/app/app-button";
import { useDialogState } from "@/components/app/use-dialog-state";
import { Button } from "@/components/ui/button";
import { CreateCarrierDialog } from "@/features/carriers/create-carrier/create-carrier-dialog";
import { CreateCustomerDialog } from "@/features/customers/create-customer/create-customer-dialog";
import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";
import {
  canManageOrganizationSettings,
  useOrganizationPermission,
} from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { CreateRosterDriverDialog } from "@/features/roster-drivers/create-roster-driver/create-roster-driver-dialog";
import { useCanManageInvitations } from "@/features/team/invitations/use-can-manage-invitations";
import { InviteMemberDialog } from "@/features/team/invite-member/invite-member-dialog";

import { useDismissSetupGuide } from "./dismiss-setup-guide.mutation";
import { SetupGuideStep } from "./setup-guide-step";
import { listSetupSteps } from "./setup-guide-steps";
import type {
  SetupProgress,
  SetupStepId,
  SetupStepPermissions,
} from "./setup-guide-steps";
import { setupGuideQueries } from "./setup-guide.queries";

type SetupGuideProps = {
  organizationId: string;
};

/**
 * The first-run checklist above the deliveries list. Steps tick from the
 * organization's real records; it leaves once every step this role can act on
 * is done, or when an owner or manager dismisses it for everyone. A failed
 * progress request only hides it.
 */
export function SetupGuide({ organizationId }: SetupGuideProps) {
  // Which dialog stays after closing, so it can animate out.
  const dialogs = useDialogState<SetupDialog>();

  function dialogProps(dialog: SetupDialog) {
    return {
      organizationId,
      open: dialogs.open && dialogs.payload === dialog,
      onOpenChange: (open: boolean) => {
        if (!open) {
          dialogs.hide();
        }
      },
    };
  }

  return (
    <>
      <SetupGuideSteps
        onOpenDialog={(dialog) => dialogs.show(dialog)}
        organizationId={organizationId}
      />
      {/* Beside the steps, not in them: finishing a step removes its action,
          and the last one removes the guide, mid-save. Mounted from the first
          opening on, so a finished guide costs nothing. */}
      {dialogs.payload ? (
        <>
          <CreateCustomerDialog {...dialogProps("customer")} />
          <CreateCarrierDialog {...dialogProps("carrier")} />
          <CreateRosterDriverDialog {...dialogProps("driver")} />
          <InviteMemberDialog {...dialogProps("teammate")} />
        </>
      ) : null}
    </>
  );
}

/** The dialogs a step can open to complete itself. */
type SetupDialog = "customer" | "carrier" | "driver" | "teammate";

type SetupGuideStepsProps = {
  organizationId: string;
  onOpenDialog: (dialog: SetupDialog) => void;
};

function SetupGuideSteps({
  organizationId,
  onOpenDialog,
}: SetupGuideStepsProps) {
  const { data: progress } = useQuery(
    setupGuideQueries.progress(organizationId)
  );

  const { activeOrganization } = useActiveOrganization();
  const stepPermissions = useSetupStepPermissions();
  const dismissGuide = useDismissSetupGuide(organizationId);

  if (!progress || progress.dismissedAt !== null) {
    return null;
  }

  const steps = listSetupSteps(progress, stepPermissions);

  const nextStep = steps.find((step) => !step.done);

  if (!nextStep) {
    return null;
  }

  const doneCount = steps.filter((step) => step.done).length;

  const canDismiss =
    activeOrganization !== undefined &&
    canManageOrganizationSettings(activeOrganization.role);

  return (
    <section
      aria-labelledby="setup-guide-title"
      className="bg-card mx-4 mt-3 shrink-0 rounded-lg border"
    >
      <header className="flex items-center gap-3 border-b px-4 py-2">
        <h2 className="text-sm font-semibold" id="setup-guide-title">
          Get set up
        </h2>
        <p className="text-muted-foreground text-sm tabular-nums">
          {doneCount} of {steps.length} done
        </p>
        {canDismiss ? (
          <AppButton
            className="ml-auto"
            isLoading={dismissGuide.isPending}
            onClick={() => dismissGuide.mutate()}
            size="sm"
            variant="ghost"
          >
            Dismiss
          </AppButton>
        ) : null}
      </header>
      <ol className="divide-y">
        {steps.map((step) => (
          <SetupGuideStep
            key={step.id}
            action={
              <SetupStepAction
                onOpenDialog={onOpenDialog}
                progress={progress}
                stepId={step.id}
              />
            }
            isNext={step.id === nextStep.id}
            step={step}
          />
        ))}
      </ol>
    </section>
  );
}

type SetupStepActionProps = {
  progress: SetupProgress;
  stepId: SetupStepId;
  onOpenDialog: (dialog: SetupDialog) => void;
};

function SetupStepAction({
  progress,
  stepId,
  onOpenDialog,
}: SetupStepActionProps) {
  switch (stepId) {
    case "customer": {
      return (
        <StepButton onClick={() => onOpenDialog("customer")}>
          Add customer
        </StepButton>
      );
    }

    // A broker adds a carrier it hires; a fleet adds a driver it employs.
    case "carrier": {
      return (
        <>
          <StepButton onClick={() => onOpenDialog("carrier")}>
            Add carrier
          </StepButton>
          <StepButton onClick={() => onOpenDialog("driver")}>
            Add driver
          </StepButton>
        </>
      );
    }

    case "delivery": {
      return <NewDeliveryAction />;
    }

    case "driverRequest": {
      return (
        <OpenDeliveryAction latestDeliveryId={progress.latestDeliveryId} />
      );
    }

    case "teammate": {
      return (
        <StepButton onClick={() => onOpenDialog("teammate")}>
          Invite teammate
        </StepButton>
      );
    }

    default: {
      return stepId satisfies never;
    }
  }
}

function StepButton(props: React.ComponentProps<typeof Button>) {
  return <Button size="sm" type="button" variant="outline" {...props} />;
}

function NewDeliveryAction() {
  const openCreateDelivery = useOpenCreateDelivery();

  return (
    <StepButton
      disabled={openCreateDelivery === null}
      onClick={() => openCreateDelivery?.()}
    >
      New load
    </StepButton>
  );
}

/** Driver requests are sent from a delivery's page; none exists before step 3. */
function OpenDeliveryAction({
  latestDeliveryId,
}: {
  latestDeliveryId: string | null;
}) {
  if (latestDeliveryId === null) {
    return <StepButton disabled>Open delivery</StepButton>;
  }

  return (
    <StepButton
      nativeButton={false}
      render={<Link params={{ id: latestDeliveryId }} to="/deliveries/$id" />}
    >
      Open delivery
    </StepButton>
  );
}

/** Which steps the active role can act on, from the permissions each step's dialog needs. */
function useSetupStepPermissions(): SetupStepPermissions {
  const canAddCustomers = useOrganizationPermission({ customer: ["manage"] });
  const canAddCarriers = useOrganizationPermission({ carrier: ["create"] });

  const canAddRosterDrivers = useOrganizationPermission({
    rosterDriver: ["create"],
  });

  const canCreateDeliveries = useOrganizationPermission({
    delivery: ["create"],
  });

  const canSendDriverRequests = useOrganizationPermission({
    delivery: ["assign"],
  });

  const canManageInvitations = useCanManageInvitations();

  return {
    carrier: canAddCarriers || canAddRosterDrivers,
    customer: canAddCustomers,
    delivery: canCreateDeliveries,
    driverRequest: canSendDriverRequests,
    teammate: canManageInvitations,
  };
}
