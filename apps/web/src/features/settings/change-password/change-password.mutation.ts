import { ApiError } from "@roadvant/api-client";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import type { ChangePasswordValues } from "./change-password-form.options";

/** The current password was wrong: the form shows it on that field. */
export class IncorrectCurrentPasswordError extends ApiError {
  constructor() {
    super("Your current password is incorrect.", 400);
    this.name = "IncorrectCurrentPasswordError";
  }
}

/** Better Auth's codes for failures the user can act on, in our words. */
function changePasswordMessage(code: string | undefined) {
  switch (code) {
    case "CREDENTIAL_ACCOUNT_NOT_FOUND": {
      return "Your account signs in with Google, so it has no password to change.";
    }

    case "PASSWORD_TOO_SHORT": {
      return "The new password is too short.";
    }

    case "PASSWORD_TOO_LONG": {
      return "The new password is too long.";
    }

    default: {
      return null;
    }
  }
}

/**
 * Changes the signed-in user's password through Better Auth, optionally
 * signing out every other session. Never retried: a timeout does not prove
 * the change failed, and repeating it with the old password would.
 */
export function useChangePassword() {
  return useMutation({
    mutationFn: async ({
      currentPassword,
      newPassword,
      revokeOtherSessions,
    }: ChangePasswordValues) => {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });

      if (!error) {
        return;
      }

      if (error.code === "INVALID_PASSWORD") {
        throw new IncorrectCurrentPasswordError();
      }

      throw toAuthError(
        {
          message: changePasswordMessage(error.code) ?? error.message,
          status: error.status,
        },
        "Couldn't change your password."
      );
    },
    onError: (error) => {
      // The form shows a wrong current password on its field instead.
      if (!(error instanceof IncorrectCurrentPasswordError)) {
        toast.error(error.message);
      }
    },
    onSuccess: (_result, { revokeOtherSessions }) => {
      toast.success(
        revokeOtherSessions
          ? "Password changed. Other devices were signed out."
          : "Password changed."
      );
    },
  });
}
