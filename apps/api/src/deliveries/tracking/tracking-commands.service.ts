import { isDeepStrictEqual } from "node:util";

import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";

import { trackingCommandDataSchema } from "./tracking-command.schema";
import type { TrackingCommandData } from "./tracking-command.schema";
import { TrackingCommandsRepository } from "./tracking-commands.repository";
import type { TrackingCommandIdentity } from "./tracking-commands.repository";
import {
  TrackingCommandIdentityConflictException,
  TrackingCommandOutcomeMissingException,
  TrackingCommandTransactionRequiredError,
} from "./tracking.exceptions";

@Injectable()
export class TrackingCommandsService {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly commandRecords: TrackingCommandsRepository
  ) {}

  /**
   * Claim a command UUID or replay its saved outcome without reapplying work.
   * Call inside the delivery lock transaction so identity, writes, and outcome
   * commit together; reusing a UUID for different input is a conflict.
   * @param applyNewCommand Deferred business work, called only for a new UUID.
   * Pass a callback rather than an already-started promise to keep replays inert.
   */
  async executeOrReplay(
    identity: TrackingCommandIdentity,
    applyNewCommand: () => TrackingCommandData | Promise<TrackingCommandData>
  ): Promise<TrackingCommandData> {
    if (!this.txHost.isTransactionActive()) {
      throw new TrackingCommandTransactionRequiredError();
    }

    const validatedIdentity = {
      ...identity,
      payload: trackingCommandDataSchema.parse(identity.payload),
    };

    const claimedCommand = await this.commandRecords.claim(validatedIdentity);

    if (!claimedCommand) {
      return this.replaySavedOutcome(validatedIdentity);
    }

    const commandOutcome = trackingCommandDataSchema.parse(
      await applyNewCommand()
    );

    await this.commandRecords.saveOutcome(
      identity.actorId,
      identity.commandId,
      commandOutcome
    );

    return commandOutcome;
  }

  /** Return the committed outcome only when this retry identifies the same work. */
  private async replaySavedOutcome(
    identity: TrackingCommandIdentity
  ): Promise<TrackingCommandData> {
    const storedCommand = await this.commandRecords.findByIdentity(
      identity.actorId,
      identity.commandId
    );

    if (
      !storedCommand ||
      storedCommand.operation !== identity.operation ||
      storedCommand.subjectId !== identity.subjectId.toLowerCase() ||
      !isDeepStrictEqual(storedCommand.payload, identity.payload)
    ) {
      throw new TrackingCommandIdentityConflictException();
    }

    if (storedCommand.outcome === null) {
      throw new TrackingCommandOutcomeMissingException();
    }

    return storedCommand.outcome;
  }
}
