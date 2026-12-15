import { Organizations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import type { CreateOwnOrganizationValues } from "./create-own-organization-form.options";

/** The API's answer when the user already belongs to an organization. */
export const ALREADY_IN_ORGANIZATION_STATUS = 409;

/**
 * Opens the signed-in user's first organization and makes it the session's
 * active one. The two requests are separate, so a created organization is
 * remembered: submitting again after the second one failed only retries
 * making it active instead of asking for another organization.
 */
export function useCreateOwnOrganization() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createdOrganizationId = useRef<string | null>(null);
  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async (values: CreateOwnOrganizationValues) => {
      createdOrganizationId.current ??= await createOwnOrganization(
        values,
        idempotency.headersFor(values)
      );

      const { error } = await authClient.organization.setActive({
        organizationId: createdOrganizationId.current,
      });

      if (error) {
        throw toAuthError(
          error,
          "Your organization was created, but we couldn't open it. Try again."
        );
      }
    },
    onError: (error) => {
      // The form explains this one in place, with a way forward.
      if (error.status === ALREADY_IN_ORGANIZATION_STATUS) {
        return;
      }

      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();

      // A new document reads the session that now has an active organization.
      await navigate({
        to: "/deliveries",
        reloadDocument: true,
        replace: true,
      });
    },
  });
}

async function createOwnOrganization(
  values: CreateOwnOrganizationValues,
  headers: { "Idempotency-Key": string }
) {
  const { data: organization } = await Organizations.createOwn({
    body: values,
    headers,
    throwOnError: true,
  });

  return organization.id;
}
