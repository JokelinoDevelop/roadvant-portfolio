import { Module } from "@nestjs/common";

import { RoutingClient } from "./routing.client";

/**
 * The routing provider client, shared by the deliveries' queued route work
 * and the roster's candidate ranking.
 */
@Module({
  providers: [RoutingClient],
  exports: [RoutingClient],
})
export class RoutingModule {}
