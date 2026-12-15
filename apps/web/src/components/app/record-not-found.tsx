import { FileQuestion } from "lucide-react";
import type { ReactNode } from "react";

type RecordNotFoundProps = {
  /** "Delivery not found". */
  title: string;
  description: string;
  /** A link back to the list the record belongs to. */
  action: ReactNode;
};

/** A detail page whose record doesn't exist here: a malformed id or a 404. */
export function RecordNotFound({
  title,
  description,
  action,
}: RecordNotFoundProps) {
  return (
    <section className="mx-auto my-16 grid max-w-md justify-items-center gap-3 px-6 text-center">
      <span className="bg-muted flex size-12 items-center justify-center rounded-full">
        <FileQuestion
          aria-hidden="true"
          className="text-muted-foreground size-6"
        />
      </span>
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-muted-foreground">{description}</p>
      <div className="mt-2">{action}</div>
    </section>
  );
}
