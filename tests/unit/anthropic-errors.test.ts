import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";

import { AI_NO_CREDIT_MESSAGE, mapSdkError } from "@/lib/ai/anthropic";

function badRequest(message: string) {
  return new Anthropic.BadRequestError(
    400,
    { type: "error", error: { type: "invalid_request_error", message } },
    undefined,
    new Headers({ "request-id": "req_test123" }),
  );
}

describe("mapSdkError", () => {
  it("names an empty prepaid balance instead of calling it invalid input", () => {
    const err = mapSdkError(
      badRequest("Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."),
    );
    expect(err.code).toBe("config_missing");
    expect(err.message).toBe(AI_NO_CREDIT_MESSAGE);
    expect(err.detail).toContain("HTTP 400");
    expect(err.detail).toContain("credit balance is too low");
  });

  it("keeps the API's own reason for other 400s", () => {
    const err = mapSdkError(badRequest("Schema is too complex for compilation."));
    expect(err.code).toBe("input_invalid");
    expect(err.detail).toContain("Schema is too complex for compilation.");
  });
});
