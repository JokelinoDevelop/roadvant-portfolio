import { describe, expect, it } from "vitest";

import {
  RequireGlobalPermissions,
  RequireOrganizationPermissions,
} from "./permissions.decorator";

class PermissionFixtureController {
  @RequireGlobalPermissions({ user: ["list"] })
  globalRoute() {}

  @RequireOrganizationPermissions({ member: ["read"] })
  organizationRoute() {}
}

describe("permission decorators", () => {
  it("stores the Better Auth global permission metadata", () => {
    expect(
      Reflect.getMetadata(
        "USER_HAS_PERMISSION",
        PermissionFixtureController.prototype.globalRoute
      )
    ).toStrictEqual({ permissions: { user: ["list"] } });
  });

  it("stores organization permission and active-organization metadata", () => {
    const handler = PermissionFixtureController.prototype.organizationRoute;

    expect(Reflect.getMetadata("REQUIRE_ACTIVE_ORG", handler)).toBeTruthy();

    expect(Reflect.getMetadata("MEMBER_HAS_PERMISSION", handler)).toStrictEqual(
      { permissions: { member: ["read"] } }
    );
  });
});

function assertDecoratorTypeSafety() {
  // @ts-expect-error A permission requirement cannot be empty.
  RequireGlobalPermissions({});

  // @ts-expect-error `read` is not a Better Auth `user` action.
  RequireGlobalPermissions({ user: ["read"] });

  // @ts-expect-error Unknown organization resources are rejected.
  RequireOrganizationPermissions({ project: ["read"] });
}

void assertDecoratorTypeSafety;
