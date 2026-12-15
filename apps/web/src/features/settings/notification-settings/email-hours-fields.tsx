import { withForm } from "@/components/form/hooks";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import {
  emailHoursError,
  END_TIME_ITEMS,
  START_TIME_ITEMS,
  WEEKDAY_ITEMS,
} from "./email-hours";
import { EMPTY_NOTIFICATION_SETTINGS } from "./notification-settings-form.options";

const defaultProps = { timeZone: "", disabled: false };

/**
 * Pausing email outside working hours: the switch, and once on, the hours
 * and days, read in the organization's time zone.
 */
export const EmailHoursFields = withForm({
  defaultValues: EMPTY_NOTIFICATION_SETTINGS,
  props: defaultProps,
  // oxlint-disable-next-line func-name-matching -- This render callback is a React component.
  render: function EmailHoursFields({ form, timeZone, disabled }) {
    return (
      <div className="grid gap-4">
        <form.AppField
          name="emailHours.enabled"
          children={(field) => (
            <field.SwitchField
              description="In-app notifications still arrive outside these hours."
              disabled={disabled}
              label="Pause emails outside working hours"
            />
          )}
        />
        <form.Subscribe selector={(state) => state.values.emailHours}>
          {(hours) =>
            hours.enabled ? (
              <FieldSet>
                <FieldLegend className="sr-only">Working hours</FieldLegend>
                <div className="grid gap-3">
                  <div className="grid max-w-md grid-cols-2 gap-3">
                    <form.AppField
                      name="emailHours.start"
                      children={(field) => (
                        <field.SelectField
                          disabled={disabled}
                          items={START_TIME_ITEMS}
                          label="From"
                        />
                      )}
                    />
                    <form.AppField
                      name="emailHours.end"
                      children={(field) => (
                        <field.SelectField
                          disabled={disabled}
                          items={END_TIME_ITEMS}
                          label="To"
                        />
                      )}
                    />
                  </div>
                  <form.Field
                    name="emailHours.days"
                    children={(field) => (
                      <ToggleGroup
                        aria-label="Days you work"
                        disabled={disabled}
                        multiple
                        onValueChange={(days) =>
                          field.handleChange(days.map(Number))
                        }
                        value={field.state.value.map(String)}
                        variant="segmented"
                      >
                        {WEEKDAY_ITEMS.map((day) => (
                          <ToggleGroupItem
                            aria-label={day.name}
                            key={day.value}
                            value={String(day.value)}
                          >
                            {day.label}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    )}
                  />
                  <p className="text-muted-foreground text-meta">
                    Times are in {timeZone}, your organization&apos;s time zone.
                  </p>
                  {emailHoursError(hours) ? (
                    <p
                      className="text-destructive-text text-control"
                      role="alert"
                    >
                      {emailHoursError(hours)}
                    </p>
                  ) : null}
                </div>
              </FieldSet>
            ) : null
          }
        </form.Subscribe>
      </div>
    );
  },
});
