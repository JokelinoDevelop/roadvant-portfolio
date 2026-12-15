import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import type { CustomerResponseOutput } from "@/customers/dto/customer-read.dto";

export async function createE2eCustomer(
  app: INestApplication,
  cookie: string | string[],
  name = "Repeat customer"
): Promise<CustomerResponseOutput> {
  const response = await request(app.getHttpServer())
    .post("/api/v1/customers")
    .set("Cookie", Array.isArray(cookie) ? cookie.join("; ") : cookie)
    .send({ name })
    .expect(201);

  return response.body;
}
