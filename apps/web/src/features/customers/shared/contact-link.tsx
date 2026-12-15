import { Mail, Phone } from "lucide-react";

import { CopyButton } from "@/components/app/copy-button";

type ContactLinkProps = {
  kind: "email" | "phone";
  value: string;
};

/** An email or phone number that opens the mail or phone app, with a copy button. */
export function ContactLink({ kind, value }: ContactLinkProps) {
  const Icon = kind === "email" ? Mail : Phone;

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Icon
        aria-hidden="true"
        className="text-subtle-foreground size-3.5 shrink-0"
      />
      <a
        className="truncate underline-offset-4 hover:underline"
        href={kind === "email" ? `mailto:${value}` : `tel:${value}`}
      >
        {value}
      </a>
      <CopyButton
        label={kind === "email" ? "email" : "phone number"}
        value={value}
      />
    </span>
  );
}
