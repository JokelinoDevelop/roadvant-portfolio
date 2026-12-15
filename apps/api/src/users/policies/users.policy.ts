import { ForbiddenException, Injectable } from "@nestjs/common";

import type { GlobalRole } from "@/auth/global.permissions";

type Actor = {
  id: string;
  role: GlobalRole;
};

type UserState = {
  id: string;
  role: GlobalRole;
};

@Injectable()
export class UsersPolicy {
  assertCanCreateUser(actor: Actor, createdRole: GlobalRole): void {
    if (actor.role === "superadmin") {
      return;
    }

    if (actor.role === "admin" && createdRole === "user") {
      return;
    }

    throw new ForbiddenException("You cannot create a user with this role");
  }

  assertCanChangeRole(
    actor: Actor,
    currentUser: UserState,
    nextRole: GlobalRole
  ): void {
    if (actor.role === "superadmin") {
      return;
    }

    // Admin's can only set a users role to "user"
    if (
      actor.role === "admin" &&
      currentUser.role === "user" &&
      nextRole === "user"
    ) {
      return;
    }

    throw new ForbiddenException("You cannot perform this role change");
  }
}
