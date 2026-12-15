import { describe, expect, it } from "vitest";

import { registerSchema } from "./register-form.options";

const validRegistration = {
  email: "driver@example.com",
  name: "Mara Petrov",
  password: "a long plain passphrase",
};

describe("registration form validation", () => {
  it("accepts a long password with no capitals, digits or symbols", () => {
    expect(registerSchema.safeParse(validRegistration).success).toBeTruthy();
  });

  it("rejects a password shorter than the minimum length", () => {
    const registration = registerSchema.safeParse({
      ...validRegistration,
      password: "Short#Pass1",
    });

    expect(registration.error?.issues).toStrictEqual([
      expect.objectContaining({
        message: "Use at least 12 characters",
        path: ["password"],
      }),
    ]);
  });
});
