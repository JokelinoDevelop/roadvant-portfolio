import { Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { OutboxEvents } from "@nestjs/outbox";
import type { Subscription } from "rxjs";

/**
 * Logs, at `error` level, every outbox message that is dead-lettered: work a
 * change asked for that will not happen until someone requeues it. Ids,
 * topic and reason only; payloads stay out of the logs.
 */
@Injectable()
export class OutboxDeadLetterLogger implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxDeadLetterLogger.name);
  private subscription: Subscription | undefined;

  constructor(private readonly events: OutboxEvents) {}

  onModuleInit() {
    this.subscription = this.events.events$.subscribe((event) => {
      if (event.type !== "dead-lettered") {
        return;
      }

      // A subscriber that throws would surface as an uncaught exception.
      try {
        this.logger.error(
          `Outbox message ${event.message.id} (${event.message.topic}, key ${event.message.key ?? "none"}) dead-lettered after ${event.attempt} attempts: ${event.reason}`
        );
      } catch {
        // Survived on purpose: logging must never take the relay down.
      }
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
  }
}
