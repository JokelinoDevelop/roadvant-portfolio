import { CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type FormAlertProps = {
  /** `error` for a failed request, `success` to confirm something done. */
  tone: "error" | "success";
  /** The short bold lead, e.g. the message the API returned. */
  title: ReactNode;
  /** What to do about it, after the title. */
  children?: ReactNode;
  className?: string;
};

const toneClasses: Record<FormAlertProps["tone"], string> = {
  error: "border-destructive/25 bg-destructive-soft/40",
  success: "border-success/25 bg-success-soft/50",
};

const iconClasses: Record<FormAlertProps["tone"], string> = {
  error: "bg-destructive-soft text-destructive-text",
  success: "bg-success-soft text-success-text",
};

/**
 * A banner at the top of a form: a tinted icon, a bold lead and a hint.
 * Errors are announced as alerts, confirmations politely.
 */
export function FormAlert({
  tone,
  title,
  children,
  className,
}: FormAlertProps) {
  const Icon = tone === "error" ? TriangleAlert : CircleCheck;

  return (
    <div
      className={cn(
        "text-control motion-safe:animate-rise-in motion-safe:animation-duration-240 flex items-start gap-3 rounded-lg border px-3.5 py-2.5",
        toneClasses[tone],
        className
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md [&_svg]:size-3.5",
          iconClasses[tone]
        )}
      >
        <Icon />
      </span>
      <p className="min-w-0 flex-1 self-center">
        <strong className="font-semibold">
          {typeof title === "string" ? asSentence(title) : title}
        </strong>
        {children ? <> {children}</> : null}
      </p>
    </div>
  );
}

/** API messages often lack a full stop; the hint after them needs one. */
function asSentence(message: string) {
  return /[.!?]$/u.test(message.trim()) ? message : `${message.trim()}.`;
}
