import { ApiError } from "@roadvant/api-client";
import { revalidateLogic } from "@tanstack/react-form";
import { Smartphone } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { z } from "zod";

import { useAppForm } from "@/components/form/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";

import {
  phoneNumberSchema,
  verificationCodeSchema,
} from "./phone-number-schema";
import { useSendPhoneCode } from "./send-phone-code.mutation";
import { useVerifyPhone } from "./verify-phone.mutation";

type PhoneNumberSettingsProps = {
  /** The user's verified number, or null. */
  verifiedPhone: string | null;
};

/**
 * Add or change a verified phone number: send a code, then enter it. Brokers
 * see a driver's number only once it is verified this way.
 */
export function PhoneNumberSettings({
  verifiedPhone,
}: PhoneNumberSettingsProps) {
  const [pendingPhone, setPendingPhone] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  if (pendingPhone) {
    return (
      <VerificationCodeForm
        onCancel={() => setPendingPhone(null)}
        onVerified={() => {
          setPendingPhone(null);
          setIsEditing(false);
        }}
        phoneNumber={pendingPhone}
      />
    );
  }

  if (isEditing || !verifiedPhone) {
    return (
      <PhoneNumberForm
        onCancel={verifiedPhone ? () => setIsEditing(false) : undefined}
        onCodeSent={setPendingPhone}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className="bg-success-soft text-success-text flex size-8 shrink-0 items-center justify-center rounded-md"
      >
        <Smartphone className="size-4" />
      </span>
      <p className="mr-auto font-mono font-medium">{verifiedPhone}</p>
      <Badge variant="success">Verified</Badge>
      <Button onClick={() => setIsEditing(true)} variant="outline">
        Change number
      </Button>
    </div>
  );
}

type PhoneNumberFormProps = {
  onCodeSent: (phoneNumber: string) => void;
  onCancel?: () => void;
};

function PhoneNumberForm({ onCodeSent, onCancel }: PhoneNumberFormProps) {
  const { mutateAsync } = useSendPhoneCode();

  const form = useAppForm({
    defaultValues: { phoneNumber: "" },
    onSubmit: async ({ value }) => {
      const phoneNumber = phoneNumberSchema.parse(value.phoneNumber);

      await mutateAsync(phoneNumber);
      onCodeSent(phoneNumber);
    },
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: z.object({ phoneNumber: phoneNumberSchema }) },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => submit(event, form.handleSubmit)}
    >
      <FieldGroup>
        <form.AppField
          name="phoneNumber"
          children={(field) => (
            <field.TextField
              autoComplete="tel"
              description="We'll text a 6-digit code to confirm it."
              inputMode="tel"
              label="Phone number"
              placeholder="+14155550123"
              type="tel"
            />
          )}
        />
      </FieldGroup>
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton size="sm">Send code</form.SubmitButton>
        </form.AppForm>
        {onCancel ? (
          <Button onClick={onCancel} size="sm" type="button" variant="ghost">
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

type VerificationCodeFormProps = {
  phoneNumber: string;
  onVerified: () => void;
  onCancel: () => void;
};

function VerificationCodeForm({
  phoneNumber,
  onVerified,
  onCancel,
}: VerificationCodeFormProps) {
  const { mutateAsync } = useVerifyPhone();

  const form = useAppForm({
    defaultValues: { code: "" },
    onSubmit: async ({ value }) => {
      await mutateAsync({
        code: verificationCodeSchema.parse(value.code),
        phoneNumber,
      });

      onVerified();
    },
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: z.object({ code: verificationCodeSchema }) },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => submit(event, form.handleSubmit)}
    >
      <FieldGroup>
        <form.AppField
          name="code"
          children={(field) => (
            <field.TextField
              autoComplete="one-time-code"
              description={`Sent to ${phoneNumber}. It expires in 5 minutes.`}
              inputMode="numeric"
              label="Verification code"
              maxLength={6}
            />
          )}
        />
      </FieldGroup>
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton size="sm">Verify</form.SubmitButton>
        </form.AppForm>
        <Button onClick={onCancel} size="sm" type="button" variant="ghost">
          Use a different number
        </Button>
      </div>
    </form>
  );
}

async function submit(
  event: FormEvent<HTMLFormElement>,
  handleSubmit: () => Promise<void>
) {
  event.preventDefault();
  event.stopPropagation();

  try {
    await handleSubmit();
  } catch (error) {
    // The mutations toast request errors; the form keeps what was typed.
    if (!(error instanceof ApiError)) {
      throw error;
    }
  }
}
