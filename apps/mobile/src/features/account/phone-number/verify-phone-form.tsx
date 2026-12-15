import { useState } from "react";
import { Pressable, View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

import {
  E164_PHONE_NUMBER,
  useSendPhoneCode,
  useVerifyPhone,
} from "./verify-phone.mutation";

type VerifyPhoneFormProps = {
  /** The driver's current verified number, or null. */
  verifiedPhone: string | null;
  onVerified: () => void;
};

/**
 * Add or change the driver's phone: send a code by SMS, then enter it.
 * Brokers see the number on deliveries the driver accepts.
 */
export function VerifyPhoneForm({
  verifiedPhone,
  onVerified,
}: VerifyPhoneFormProps) {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const send = useSendPhoneCode();
  const verify = useVerifyPhone();

  const pending = send.isPending || verify.isPending;
  const error = send.error ?? verify.error;
  const trimmedPhone = phoneNumber.trim();

  return (
    <View className="gap-y-5">
      <AppText className="text-muted-foreground text-body">
        {verifiedPhone
          ? `Your verified number is ${verifiedPhone}. Enter a new one to change it.`
          : "Brokers see your verified number on deliveries you accept, so they can reach you on the road."}
      </AppText>

      {sentTo ? (
        <View className="gap-y-2">
          <AppText className="text-muted-foreground text-label">
            Enter the 6-digit code sent to {sentTo}.
          </AppText>
          <TextField
            autoComplete="one-time-code"
            editable={!pending}
            keyboardType="number-pad"
            label="Verification code"
            maxLength={6}
            onChangeText={setCode}
            textContentType="oneTimeCode"
            value={code}
          />
        </View>
      ) : (
        <TextField
          autoComplete="tel"
          editable={!pending}
          keyboardType="phone-pad"
          label="Phone number, e.g. +14155550123"
          onChangeText={setPhoneNumber}
          textContentType="telephoneNumber"
          value={phoneNumber}
        />
      )}

      {error ? <FormErrorBanner message={error.message} /> : null}

      {sentTo ? (
        <>
          <Button
            disabled={pending || !/^\d{6}$/u.test(code)}
            loading={verify.isPending}
            loadingTitle="Verifying..."
            onPress={() => {
              send.reset();

              verify.mutate(
                { code, phoneNumber: sentTo },
                { onSuccess: onVerified }
              );
            }}
            title="Verify number"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: pending }}
            className="min-h-11 items-center justify-center disabled:opacity-50"
            disabled={pending}
            onPress={() => {
              verify.reset();
              setSentTo(null);
              setCode("");
            }}
          >
            <AppText weight="semibold" className="text-label">
              Use a different number
            </AppText>
          </Pressable>
        </>
      ) : (
        <Button
          disabled={pending || !E164_PHONE_NUMBER.test(trimmedPhone)}
          loading={send.isPending}
          loadingTitle="Sending..."
          onPress={() => {
            verify.reset();

            send.mutate(trimmedPhone, {
              onSuccess: () => setSentTo(trimmedPhone),
            });
          }}
          title="Send code"
        />
      )}
    </View>
  );
}
