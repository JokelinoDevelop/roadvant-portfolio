import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import { env } from "@/env";
import { UsersService } from "@/users/users.service";

import type { Auth } from "./auth.config";

/**
 * Ensures the account named by `ADMIN_EMAIL` exists, so a fresh database is
 * reachable without creating the first user by hand.
 *
 * Idempotent — it checks before creating, so it is safe on every boot. It goes
 * through Better Auth rather than inserting a row because the password has to
 * be hashed the way sign-in expects, and the `accounts` row written alongside
 * the user is what makes email/password login work at all.
 */
@Injectable()
export class InitialAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(InitialAdminService.name);

  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly usersService: UsersService
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.ensureAdminExists();
    } catch (error) {
      // Seeding must not take the process down — the API still serves without
      // it. Previously this ran as a floating promise, so a failure here was
      // an unhandled rejection nobody saw.
      this.logger.error(
        `Could not ensure the initial admin exists: ${String(error)}`
      );
    }
  }

  private async ensureAdminExists() {
    const existing = await this.usersService.findByEmail(env.ADMIN_EMAIL);

    if (existing) {
      this.logger.log(`Initial admin already present (${env.ADMIN_EMAIL})`);

      return;
    }

    await this.authService.api.createUser({
      body: {
        email: env.ADMIN_EMAIL,
        name: "Admin",
        password: env.ADMIN_PASSWORD,
        role: "superadmin",
      },
    });

    this.logger.log(`Created the initial admin (${env.ADMIN_EMAIL})`);
  }
}
