import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import type { DeliveryDetail } from "../deliveries.types";
import { DeliveryChat } from "./delivery-chat";
import { DeliveryChatHeader } from "./delivery-chat-header";
import { useMessageOutbox } from "./send-message/use-message-outbox";
import { useDeliveryChatLayout } from "./use-delivery-chat-layout";

type DeliveryChatPanelProps = {
  delivery: DeliveryDetail;
  organizationId: string;
};

/**
 * The load's chat. On wide screens a panel over the page's right edge, with
 * no scrim, so the page keeps its layout and stays usable beside it; a sheet
 * otherwise. Holds the outbox, so unsent messages survive closing the chat.
 */
export function DeliveryChatPanel({
  delivery,
  organizationId,
}: DeliveryChatPanelProps) {
  const { close, docked, sheetOpen } = useDeliveryChatLayout();
  const outbox = useMessageOutbox(organizationId, delivery.id);

  return (
    <>
      {docked ? (
        <aside
          aria-labelledby="delivery-chat-title"
          className="bg-background fixed top-13.5 right-0 bottom-0 z-30 flex w-96 flex-col border-l shadow-lg"
        >
          <div className="border-b px-4 py-3">
            <DeliveryChatHeader
              actions={
                <Button
                  aria-label="Close messages"
                  onClick={close}
                  size="icon-sm"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>
              }
              delivery={delivery}
              organizationId={organizationId}
              renderDescription={(description) => (
                <p className="text-muted-foreground text-xs">{description}</p>
              )}
              renderTitle={(title) => (
                <h2 className="truncate font-semibold" id="delivery-chat-title">
                  {title}
                </h2>
              )}
            />
          </div>
          <DeliveryChat
            deliveryId={delivery.id}
            organizationId={organizationId}
            outbox={outbox}
          />
        </aside>
      ) : null}
      <Sheet
        onOpenChange={(open) => {
          if (!open) {
            close();
          }
        }}
        open={sheetOpen}
      >
        <SheetContent className="sm:max-w-md">
          <SheetHeader variant="editor">
            <DeliveryChatHeader
              delivery={delivery}
              organizationId={organizationId}
              renderDescription={(description) => (
                <SheetDescription>{description}</SheetDescription>
              )}
              renderTitle={(title) => <SheetTitle>{title}</SheetTitle>}
            />
          </SheetHeader>
          <DeliveryChat
            deliveryId={delivery.id}
            organizationId={organizationId}
            outbox={outbox}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
