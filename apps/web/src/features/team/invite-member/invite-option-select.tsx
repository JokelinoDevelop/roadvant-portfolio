import type { LucideIcon } from "lucide-react";

import { FieldErrors } from "@/components/form/field-errors";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type InviteOption<TValue extends string> = {
  value: TValue;
  label: string;
  description: string;
  icon: LucideIcon;
  /** The mark's tint, from the role or access meta. */
  tone: string;
};

type InviteOptionSelectProps<TValue extends string> = {
  id: string;
  label: string;
  placeholder: string;
  options: readonly InviteOption<TValue>[];
  value: TValue | null;
  onValueChange: (value: TValue) => void;
  disabled: boolean;
  meta: Parameters<typeof FieldErrors>[0]["meta"];
};

/**
 * A choice whose options need a sentence each, e.g. a role: the closed field
 * shows the chosen option's mark, name and sentence.
 */
export function InviteOptionSelect<TValue extends string>({
  id,
  label,
  placeholder,
  options,
  value,
  onValueChange,
  disabled,
  meta,
}: InviteOptionSelectProps<TValue>) {
  const isInvalid = meta.isTouched && !meta.isValid;

  return (
    <Field aria-invalid={isInvalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        disabled={disabled}
        items={options.map((option) => ({
          label: option.label,
          value: option.value,
        }))}
        onValueChange={(next) => {
          const picked = options.find((option) => option.value === next);

          if (picked) {
            onValueChange(picked.value);
          }
        }}
        value={value}
      >
        <SelectTrigger
          aria-invalid={isInvalid}
          className="w-full"
          size="tall"
          id={id}
        >
          <SelectValue placeholder={placeholder}>
            {(selected: TValue | null) => {
              const option = options.find((item) => item.value === selected);

              return option ? <OptionLines option={option} /> : placeholder;
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <OptionLines option={option} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldErrors meta={meta} />
    </Field>
  );
}

type OptionLinesProps<TValue extends string> = {
  option: InviteOption<TValue>;
};

function OptionLines<TValue extends string>({
  option,
}: OptionLinesProps<TValue>) {
  const Icon = option.icon;

  return (
    <span className="flex min-w-0 items-center gap-3 py-0.5 text-left">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md",
          option.tone
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="grid min-w-0 gap-px whitespace-normal">
        <span className="text-sm font-medium">{option.label}</span>
        <span className="text-muted-foreground text-meta font-normal">
          {option.description}
        </span>
      </span>
    </span>
  );
}
