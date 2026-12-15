import { useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";

import { SettingsReadOnlyRow } from "../shared/settings-card";
import { SettingsFormActions } from "../shared/settings-form-actions";
import { DetentionExample } from "./detention-example";
import {
  detentionSettingsFormOptions,
  detentionSettingsSchema,
  ROUNDING_ITEMS,
  toDetentionSettingsValues,
} from "./detention-settings-form.options";
import type { DetentionSettingsValues } from "./detention-settings-form.options";
import { detentionSettingsQueries } from "./detention-settings.queries";
import { useSaveDetentionSettings } from "./save-detention-settings.mutation";

type DetentionSettingsSectionProps = {
  organizationId: string;
  canManage: boolean;
};

/** Organization detention defaults: editable for owners and managers, read-only otherwise. */
export function DetentionSettingsSection({
  organizationId,
  canManage,
}: DetentionSettingsSectionProps) {
  const { data, error, isPending, refetch } = useQuery(
    detentionSettingsQueries.organization(organizationId)
  );

  if (isPending) {
    return (
      <Skeleton aria-label="Loading detention settings" className="h-40" />
    );
  }

  if (!data) {
    return (
      <DataTableError
        description="Check your connection and try again."
        error={error}
        onRetry={() => {
          refetch();
        }}
        title="Couldn't load detention settings"
      />
    );
  }

  if (!canManage) {
    return (
      <div className="grid items-start gap-5 @4xl/settings:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <dl className="grid gap-x-3 gap-y-4 sm:grid-cols-3">
          <SettingsReadOnlyRow
            label="Free time"
            value={`${data.detentionFreeMinutes} minutes`}
          />
          <SettingsReadOnlyRow
            label="Hourly rate"
            value={
              data.detentionRateCents === null
                ? "Not set — detention is not calculated"
                : formatMoney(data.detentionRateCents, data.currency)
            }
          />
          <SettingsReadOnlyRow
            label="Round billable time down to"
            value={`Down to ${data.detentionRoundingMinutes} minutes`}
          />
        </dl>
        <DetentionExample
          currency={data.currency}
          freeMinutes={data.detentionFreeMinutes}
          rateCents={data.detentionRateCents}
          roundingMinutes={data.detentionRoundingMinutes}
        />
      </div>
    );
  }

  return (
    <DetentionSettingsForm
      organizationId={organizationId}
      savedValues={toDetentionSettingsValues(data)}
    />
  );
}

type DetentionSettingsFormProps = {
  organizationId: string;
  savedValues: DetentionSettingsValues;
};

function DetentionSettingsForm({
  organizationId,
  savedValues,
}: DetentionSettingsFormProps) {
  const { mutateAsync, isPending } = useSaveDetentionSettings(organizationId);

  const form = useAppForm({
    ...detentionSettingsFormOptions(savedValues),
    onSubmit: async ({ value, formApi }) => {
      const settings = detentionSettingsSchema.parse(value);

      try {
        const saved = await mutateAsync(settings);
        formApi.reset(toDetentionSettingsValues(saved));
      } catch {
        // The mutation toasts request errors; the form keeps the draft.
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  return (
    <form className="grid gap-5" onSubmit={handleSubmit}>
      {/* The worked example sits beside the fields it is computed from. */}
      <div className="grid items-start gap-5 @4xl/settings:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="grid gap-5">
          <div className="grid items-start gap-x-3 gap-y-5 md:grid-cols-3">
            <form.AppField
              name="detentionFreeMinutes"
              children={(field) => (
                <field.TextField
                  disabled={isPending}
                  iconRight={
                    <span className="text-muted-foreground">minutes</span>
                  }
                  inputMode="numeric"
                  label="Free time"
                />
              )}
            />
            <form.AppField
              name="detentionRate"
              children={(field) => (
                <field.TextField
                  description="Leave blank to disable automatic charges."
                  disabled={isPending}
                  iconRight={
                    <span className="text-muted-foreground">per hour</span>
                  }
                  inputMode="decimal"
                  label="Hourly rate"
                />
              )}
            />
            <form.AppField
              name="currency"
              children={(field) => (
                <field.TextField
                  className="font-mono uppercase"
                  disabled={isPending}
                  label="Currency"
                  maxLength={3}
                />
              )}
            />
          </div>
          <form.AppField
            name="detentionRoundingMinutes"
            children={(field) => (
              <field.SegmentedField
                disabled={isPending}
                items={ROUNDING_ITEMS}
                label="Round billable time down to"
              />
            )}
          />
          <p className="text-muted-foreground text-meta">
            Pre-appointment waiting is free. Customer rates and free time
            override these defaults. Existing charges stay the same.
          </p>
        </div>
        <form.Subscribe
          selector={(state) => detentionSettingsSchema.safeParse(state.values)}
        >
          {(parsed) =>
            parsed.success ? (
              <DetentionExample
                currency={parsed.data.currency}
                freeMinutes={parsed.data.detentionFreeMinutes}
                rateCents={parsed.data.detentionRateCents}
                roundingMinutes={parsed.data.detentionRoundingMinutes}
              />
            ) : null
          }
        </form.Subscribe>
      </div>
      <form.AppForm>
        <SettingsFormActions submitLabel="Save detention settings" />
      </form.AppForm>
    </form>
  );
}
