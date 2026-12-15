import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import type { MockProxy } from "vitest-mock-extended";

import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";

describe(MembersController, () => {
  let controller: MembersController;
  let service: MockProxy<MembersService>;

  beforeEach(() => {
    service = mock<MembersService>();
    controller = new MembersController(service);
  });

  it("requires the global membership-list permission", () => {
    expect(
      Reflect.getMetadata("USER_HAS_PERMISSION", controller.findAll)
    ).toStrictEqual({ permissions: { membership: ["list"] } });
  });
});
