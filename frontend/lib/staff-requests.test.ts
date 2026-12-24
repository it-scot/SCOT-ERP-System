import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatServiceDuration } from "./staff-request-duration.ts";

describe("staff request helpers", () => {
  it("formats service duration for the request tab", () => {
    assert.equal(
      formatServiceDuration({ years: 1, months: 2, days: 3 }),
      "1 year, 2 months, 3 days",
    );
  });
});
