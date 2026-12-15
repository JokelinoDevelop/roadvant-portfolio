import {
  notificationDescription,
  notificationTitle,
} from "@roadvant/shared/notification-copy";
import { useQuery } from "@tanstack/react-query";
import { Bell, Clock, IdCard, MapPinned, Package } from "lucide-react";
import type { FormEvent, ReactNode } from "react";

import { useAppForm, withForm } from "@/components/form/hooks";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

import { SettingsFormActions } from "../shared/settings-form-actions";
import { emailHoursError, fromEmailHoursValues } from "./email-hours";
import { EmailHoursFields } from "./email-hours-fields";
import { groupNotificationKinds } from "./notification-groups";
import type { NotificationGroupLabel } from "./notification-groups";
import {
  EMPTY_NOTIFICATION_SETTINGS,
  notificationSettingsFormOptions,
  toNotificationSettingsValues,
} from "./notification-settings-form.options";
import type { NotificationSettingsValues } from "./notification-settings-form.options";
import { notificationSettingsQueries } from "./notification-settings.queries";
import { useSaveNotificationSettings } from "./save-notification-settings.mutation";

type NotificationSettingsSectionProps = { organizationId: string };

/** A row's columns: the notification, then its two switches. */
const ROW_COLUMNS =
  "grid-cols-[minmax(0,1fr)_4rem_3.25rem] @lg/notifications:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem]";

/** The kinds a dispatcher chooses about; drivers' own are not listed. */
type PreferenceKind = NotificationSettingsValues["preferences"][number]["kind"];

type NotificationGroup = ReturnType<
  typeof groupNotificationKinds<{ kind: PreferenceKind; index: number }>
>[number];

const groupIcons: Record<NotificationGroupLabel, ReactNode> = {
  Loads: <Package aria-hidden="true" />,
  Drivers: <IdCard aria-hidden="true" />,
  Zones: <MapPinned aria-hidden="true" />,
  Other: <Bell aria-hidden="true" />,
};

type NotificationPanelProps = {
  title: string;
  icon: ReactNode;
  /** Names the two switch columns in the panel's header. */
  columns?: boolean;
  children: ReactNode;
};

/**
 * One section of the notification settings: a header that names it,
 * and over a list of notifications also names the two switches.
 */
function NotificationPanel({
  title,
  icon,
  columns = false,
  children,
}: NotificationPanelProps) {
  return (
    <section aria-label={title} className="overflow-hidden">
      <header
        className={`bg-wash grid rounded-md ${ROW_COLUMNS} items-center px-3 py-2`}
      >
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
          {title}
        </h3>
        {columns ? (
          <>
            <span
              aria-hidden="true"
              className="text-muted-foreground text-center text-xs"
            >
              In the app
            </span>
            <span
              aria-hidden="true"
              className="text-muted-foreground text-center text-xs"
            >
              Email
            </span>
          </>
        ) : null}
      </header>
      {children}
    </section>
  );
}

/**
 * The groups as two lists of about the same length, in order: groups go
 * left until half the rows are there, and the rest go right.
 */
function splitIntoColumns(groups: readonly NotificationGroup[]) {
  const total = groups.reduce((sum, group) => sum + group.kinds.length, 0);
  const left: NotificationGroup[] = [];
  const right: NotificationGroup[] = [];
  let placed = 0;

  for (const group of groups) {
    (placed * 2 < total ? left : right).push(group);
    placed += group.kinds.length;
  }

  return [left, right].filter((column) => column.length > 0);
}

/** Which notifications reach the signed-in user, per kind, in this organization. */
export function NotificationSettingsSection({
  organizationId,
}: NotificationSettingsSectionProps) {
  const { data, error, isPending, refetch } = useQuery(
    notificationSettingsQueries.organization(organizationId)
  );

  if (isPending) {
    return (
      <Skeleton aria-label="Loading notification settings" className="h-64" />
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
        title="Couldn't load notification settings"
      />
    );
  }

  return (
    <NotificationSettingsForm
      organizationId={organizationId}
      savedValues={toNotificationSettingsValues(data)}
      timeZone={data.timeZone}
    />
  );
}

type NotificationRowProps = {
  /** The row's place in the saved list, which the form's fields follow. */
  index: number;
  kind: PreferenceKind;
  disabled: boolean;
};

const rowProps: NotificationRowProps = {
  index: 0,
  kind: "running_late",
  disabled: false,
};

/** One notification: what it is, and whether it reaches the inbox and email. */
const NotificationRow = withForm({
  defaultValues: EMPTY_NOTIFICATION_SETTINGS,
  props: rowProps,
  // oxlint-disable-next-line func-name-matching -- This render callback is a React component.
  render: function NotificationRow({ form, index, kind, disabled }) {
    const title = notificationTitle(kind);

    return (
      <li className={`grid ${ROW_COLUMNS} items-center px-3 py-3`}>
        <span className="grid gap-0.5">
          <span className="font-medium">{title}</span>
          <span className="text-muted-foreground text-meta">
            {notificationDescription(kind)}
          </span>
        </span>
        <form.Field
          name={`preferences[${index}].inApp`}
          listeners={{
            // Email needs the inbox: muting a kind turns its email off.
            onChange: ({ value }) => {
              if (!value) {
                form.setFieldValue(`preferences[${index}].email`, false);
              }
            },
          }}
          children={(field) => (
            <div className="flex justify-center">
              <Switch
                aria-label={`${title} in the inbox`}
                checked={field.state.value}
                disabled={disabled}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
            </div>
          )}
        />
        <form.Subscribe
          selector={(state) => state.values.preferences[index]?.inApp}
        >
          {(inApp) => (
            <form.Field
              name={`preferences[${index}].email`}
              children={(field) => (
                <div className="flex justify-center">
                  <Switch
                    aria-label={`${title} by email`}
                    checked={field.state.value}
                    disabled={disabled || !inApp}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                  />
                </div>
              )}
            />
          )}
        </form.Subscribe>
      </li>
    );
  },
});

type NotificationSettingsFormProps = {
  organizationId: string;
  savedValues: NotificationSettingsValues;
  timeZone: string;
};

function NotificationSettingsForm({
  organizationId,
  savedValues,
  timeZone,
}: NotificationSettingsFormProps) {
  const { mutateAsync, isPending } =
    useSaveNotificationSettings(organizationId);

  const form = useAppForm({
    ...notificationSettingsFormOptions(savedValues),
    validators: {
      onSubmit: ({ value }) => emailHoursError(value.emailHours),
    },
    onSubmit: async ({ value, formApi }) => {
      try {
        const saved = await mutateAsync({
          preferences: value.preferences,
          // Hours that are off keep their last saved times and days.
          emailHours: value.emailHours.enabled
            ? fromEmailHoursValues(value.emailHours)
            : {
                ...fromEmailHoursValues(savedValues.emailHours),
                enabled: false,
              },
        });

        formApi.reset(toNotificationSettingsValues(saved));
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

  const groups = groupNotificationKinds(
    savedValues.preferences.map(({ kind }, index) => ({ kind, index }))
  );

  return (
    // The panels measure this form, not the page: they sit side by side only
    // when the card itself has room for two, wherever it is placed.
    <form
      className="@container/notifications grid gap-4"
      onSubmit={handleSubmit}
    >
      <div className="grid items-start gap-4 @4xl/notifications:grid-cols-2">
        {splitIntoColumns(groups).map((column, columnIndex) => (
          // One list on a narrow card: the columns dissolve, so the hours
          // can follow every group instead of sitting between two.
          <div
            className="contents @4xl/notifications:grid @4xl/notifications:gap-4"
            key={column[0]?.label}
          >
            {column.map((group) => (
              <NotificationPanel
                columns
                icon={groupIcons[group.label]}
                key={group.label}
                title={group.label}
              >
                <ul className="divide-border-soft divide-y">
                  {group.kinds.map(({ kind, index }) => (
                    <NotificationRow
                      disabled={isPending}
                      form={form}
                      index={index}
                      key={kind}
                      kind={kind}
                    />
                  ))}
                </ul>
              </NotificationPanel>
            ))}
            {/* Under the shorter list, which is the first. */}
            {columnIndex === 0 ? (
              <div className="order-last @4xl/notifications:order-none">
                <NotificationPanel
                  icon={<Clock aria-hidden="true" />}
                  title="Email hours"
                >
                  <div className="p-4">
                    <EmailHoursFields
                      disabled={isPending}
                      form={form}
                      timeZone={timeZone}
                    />
                  </div>
                </NotificationPanel>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <form.AppForm>
        <SettingsFormActions submitLabel="Save notification settings" />
      </form.AppForm>
    </form>
  );
}
