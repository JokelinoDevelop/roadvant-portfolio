import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { openLegalDocumentFromTap } from "@/features/legal/open-legal-document";

import { accountDeletionQueries } from "./account-deletion.queries";
import {
  useDeleteAccount,
  useSendDeletionCode,
} from "./delete-account.mutation";

type DeleteAccountScreenProps = { userId: string };

/**
 * What deleting erases and keeps, anything to resolve first, then the
 * emailed code that confirms it.
 */
export function DeleteAccountScreen({ userId }: DeleteAccountScreenProps) {
  return (
    <View className="gap-y-6">
      <View className="gap-y-2">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          className="text-title"
        >
          Delete your account
        </AppText>
        <AppText className="text-body text-muted-foreground">
          This can’t be undone. You will be signed out on every device.
        </AppText>
      </View>

      <View className="bg-surface rounded-group gap-y-3 p-4">
        <AppText weight="semibold" className="text-label">
          Erased
        </AppText>
        <AppText className="text-body text-muted-foreground">
          Your sign-in, email, phone number, profile picture, devices and
          notifications.
        </AppText>
        <AppText weight="semibold" className="text-label">
          Kept by your brokers
        </AppText>
        <AppText className="text-body text-muted-foreground">
          Your name on the deliveries, messages and proof of delivery you took
          part in, which they must keep as business records.
        </AppText>
        <AppText
          accessibilityRole="link"
          weight="semibold"
          className="text-label text-foreground"
          onPress={() => {
            void openLegalDocumentFromTap("delete-account");
          }}
        >
          More about deleting your account
        </AppText>
      </View>

      <DeletionStep userId={userId} />
    </View>
  );
}

type DeletionStepProps = { userId: string };

function DeletionStep({ userId }: DeletionStepProps) {
  const preview = useQuery(accountDeletionQueries.preview(userId));

  if (preview.isPending) {
    return <ActivityIndicator accessibilityLabel="Checking your account" />;
  }

  if (preview.isError) {
    return (
      <View className="gap-y-3">
        <FormErrorBanner message="Couldn’t check your account. Check your connection and try again." />
        <Button
          title="Try again"
          variant="secondary"
          onPress={() => {
            void preview.refetch();
          }}
        />
      </View>
    );
  }

  const { blockers, releasableRequestCount } = preview.data;

  if (blockers.length > 0) {
    return (
      <View
        accessibilityRole="alert"
        className="bg-warning-muted rounded-group gap-y-2 p-4"
      >
        <AppText weight="semibold" className="text-warning text-label">
          Resolve this first
        </AppText>
        {blockers.map((blocker) => (
          <AppText
            className="text-warning text-body"
            key={
              blocker.kind === "organization_owner"
                ? `org-${blocker.organizationName}`
                : `load-${blocker.loadNumber}`
            }
          >
            {blocker.kind === "organization_owner"
              ? `You own ${blocker.organizationName}. Make another member the owner, or delete the organization on the web.`
              : `Delivery ${blocker.loadNumber} is in progress. Finish it, or ask your broker to reassign it.`}
          </AppText>
        ))}
      </View>
    );
  }

  return (
    <ConfirmWithCode
      releasableRequestCount={releasableRequestCount}
      userId={userId}
    />
  );
}

type ConfirmWithCodeProps = {
  userId: string;
  releasableRequestCount: number;
};

function ConfirmWithCode({
  userId,
  releasableRequestCount,
}: ConfirmWithCodeProps) {
  const [code, setCode] = useState("");
  const sendCode = useSendDeletionCode();
  const deleteAccount = useDeleteAccount(userId);
  const pending = sendCode.isPending || deleteAccount.isPending;
  const error = deleteAccount.error ?? sendCode.error;

  return (
    <View className="gap-y-4">
      {releasableRequestCount > 0 ? (
        <AppText className="text-body text-muted-foreground">
          {releasableRequestCount === 1
            ? "Your open delivery request will be declined and the broker told."
            : `Your ${releasableRequestCount} open delivery requests will be declined and the brokers told.`}
        </AppText>
      ) : null}

      {sendCode.isSuccess ? (
        <View className="gap-y-2">
          <AppText className="text-muted-foreground text-label">
            Enter the 6-digit code we emailed you.
          </AppText>
          <TextField
            autoComplete="one-time-code"
            editable={!pending}
            keyboardType="number-pad"
            label="Code from the email"
            maxLength={6}
            onChangeText={setCode}
            textContentType="oneTimeCode"
            value={code}
          />
        </View>
      ) : null}

      {error ? <FormErrorBanner message={error.message} /> : null}

      {sendCode.isSuccess ? (
        <>
          <Button
            disabled={pending || !/^\d{6}$/u.test(code)}
            loading={deleteAccount.isPending}
            loadingTitle="Deleting..."
            onPress={() => deleteAccount.mutate(code)}
            title="Delete my account"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: pending }}
            className="min-h-11 items-center justify-center"
            disabled={pending}
            onPress={() => sendCode.mutate()}
          >
            <AppText weight="semibold" className="text-label">
              Send a new code
            </AppText>
          </Pressable>
        </>
      ) : (
        <Button
          disabled={pending}
          loading={sendCode.isPending}
          loadingTitle="Sending..."
          onPress={() => sendCode.mutate()}
          title="Email me a code"
        />
      )}
    </View>
  );
}
