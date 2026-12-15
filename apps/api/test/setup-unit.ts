import "./setup-offline";
import { vi } from "vitest";

vi.mock("@nestjs-cls/transactional", async () => {
  const actual = await vi.importActual<
    typeof import("@nestjs-cls/transactional")
  >("@nestjs-cls/transactional");

  return {
    ...actual,

    // Unit tests exercise method behavior without opening real transactions.
    Transactional: () => () => null,
  };
});
