import { describe, expect, it } from "vitest";
import { z } from "zod";

describe("environment contract", () => {
  it("rejects a malformed URL", () => {
    const schema = z.string().url();
    expect(() => schema.parse("not-a-url")).toThrow();
  });
});
