import { ArrowDown } from "lucide-react";

type NewMessagesPillProps = {
  count: number;
  onJump: () => void;
};

/** Floats over the thread while the reader is scrolled up and messages arrive. */
export function NewMessagesPill({ count, onJump }: NewMessagesPillProps) {
  return (
    <button
      className="bg-primary text-primary-foreground hover:bg-primary/88 focus-visible:ring-ring/25 absolute bottom-3 left-1/2 inline-flex h-7 -translate-x-1/2 items-center gap-1 rounded-full px-3 text-sm font-medium shadow-md outline-none focus-visible:ring-3"
      onClick={onJump}
      type="button"
    >
      {count} new {count === 1 ? "message" : "messages"}
      <ArrowDown aria-hidden="true" className="size-3.5" />
    </button>
  );
}
