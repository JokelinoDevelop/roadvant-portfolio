import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { resetE2eState } from "../helpers/reset-state";

describe("global membership list (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists the owner membership for a superadmin", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "global-members-route-test"
    );

    const response = await request(app.getHttpServer())
      .get("/api/v1/members")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          organization: expect.objectContaining({ id: organizationId }),
          role: "owner",
        }),
      ])
    );
  });
});
