import { onlineManager } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { Pressable, View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useSession } from "@/features/auth/hooks/use-session";

import {
  useSendVerificationCode,
  useVerifyEmail,
} from "./verify-email.mutation";

export function VerifyEmailForm({
  userId,
  email,
  verified,
}: {
  userId: string;
  email: string;
  verified: boolean;
}) {
  const [codeSent, setCodeSent] = useState(false);
  const [otp, setOtp] = useState("");
  const send = useSendVerificationCode(email);
  const verify = useVerifyEmail(userId, email);
  const session = useSession();

  const online = useSyncExternalStore(
    onlineManager.subscribe,
    () => onlineManager.isOnline(),
    () => onlineManager.isOnline()
  );

  const pending = send.isPending || verify.isPending;
  const error = send.error ?? verify.error;

  if (verified || verify.isSuccess) {
    return (
      <View className="gap-y-4">
        <AppText weight="semibold" className="text-title">
          Email verified
        </AppText>
        <AppText className="text-muted-foreground text-body">
          Requests your brokers send to this email now land in your inbox.
        </AppText>
        {session.error ? (
          <FormErrorBanner message="Your email was verified, but we couldn't refresh your account. Reconnect and refresh below." />
        ) : null}
        {verified ? null : (
          <Button
            title="Refresh account"
            loading={session.isRefetching}
            disabled={!online}
            onPress={() =>
              session.refetch({ query: { disableCookieCache: true } })
            }
          />
        )}
      </View>
    );
  }

  return (
    <View className="gap-y-5">
      <AppText className="text-muted-foreground text-body">
        Verify {email} to see and answer delivery requests. Your accepted
        deliveries stay available meanwhile.
      </AppText>
      {codeSent ? (
        <View className="gap-y-2">
          <AppText className="text-muted-foreground text-label">
            Enter the 6-digit code sent to your email.
          </AppText>
          <TextField
            label="Verification code"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            editable={!pending}
            onChangeText={setOtp}
          />
        </View>
      ) : null}
      {online ? null : (
        <FormErrorBanner message="You're offline. Reconnect to send or verify a code." />
      )}
      {error ? <FormErrorBanner message={error.message} /> : null}
      {codeSent ? (
        <>
          <Button
            title="Verify email"
            loadingTitle="Verifying..."
            loading={verify.isPending}
            disabled={pending || !online || !/^\d{6}$/u.test(otp)}
            onPress={() => {
              send.reset();
              verify.mutate(otp);
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: pending || !online }}
            disabled={pending || !online}
            className="min-h-11 items-center justify-center disabled:opacity-50"
            onPress={sendCode}
          >
            <AppText weight="semibold" className="text-label">
              {send.isPending ? "Sending..." : "Resend code"}
            </AppText>
          </Pressable>
        </>
      ) : (
        <Button
          title="Send verification code"
          loadingTitle="Sending..."
          loading={send.isPending}
          disabled={!online}
          onPress={sendCode}
        />
      )}
    </View>
  );

  function sendCode() {
    verify.reset();

    send.mutate(undefined, {
      onSuccess: () => {
        setCodeSent(true);
        setOtp("");
      },
    });
  }
}
