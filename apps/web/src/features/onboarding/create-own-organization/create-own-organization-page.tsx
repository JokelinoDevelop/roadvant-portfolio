import {
  AuthHeading,
  AuthSplitLayout,
  authLinkClassName,
} from "@/features/auth/auth-split-layout";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { cn } from "@/lib/utils";

import { CreateOwnOrganizationForm } from "./create-own-organization-form";

type CreateOwnOrganizationPageProps = {
  /** The signed-in account, shown so a person on the wrong one can leave. */
  email: string;
};

export function CreateOwnOrganizationPage({
  email,
}: CreateOwnOrganizationPageProps) {
  const { isPending, mutate: signOut } = useSignOut();

  return (
    <AuthSplitLayout>
      <AuthHeading
        description="Create your company’s organization to start tracking deliveries. You can invite your team afterward."
        title="Set up your company"
      />

      <CreateOwnOrganizationForm />

      <div className="text-muted-foreground border-border mt-2 space-y-2 border-t pt-4.5 text-sm">
        <p>
          Joining an existing company? Open the invitation link in your email.
        </p>
        <p>Driving a load? Use the Roadvant mobile app.</p>
        <p>
          Signed in as <span className="text-foreground">{email}</span>.{" "}
          <button
            className={cn(authLinkClassName, "disabled:opacity-50")}
            disabled={isPending}
            onClick={() => signOut()}
            type="button"
          >
            Sign out
          </button>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
