import { describe, expect, it } from "vitest";

import { planChunks, planMethod } from "@/lib/sk/chunking";

const pages = (spec: string) => spec.split("").map((c, i) => ({ page_number: i + 1, needs_ocr: c === "s" }));

describe("planChunks", () => {
  it("splits text pages into chunks of the configured size", () => {
    const plan = planChunks(pages("ttttt"), 2);
    expect(plan.map((c) => [c.first_page, c.last_page, c.mode])).toEqual([
      [1, 2, "text"],
      [3, 4, "text"],
      [5, 5, "text"],
    ]);
    expect(planMethod(plan)).toBe("text");
  });

  it("never mixes scanned and text pages in one chunk", () => {
    const plan = planChunks(pages("ttssst"), 4);
    expect(plan.map((c) => [c.first_page, c.last_page, c.mode])).toEqual([
      [1, 2, "text"],
      [3, 5, "vision"],
      [6, 6, "text"],
    ]);
    expect(planMethod(plan)).toBe("mixed");
  });

  it("covers every page of a large document exactly once", () => {
    const big = pages("t".repeat(120) + "s".repeat(7));
    const plan = planChunks(big, 2);
    const covered = plan.flatMap((c) => Array.from({ length: c.last_page - c.first_page + 1 }, (_, i) => c.first_page + i));
    expect(covered).toEqual(big.map((p) => p.page_number));
    expect(plan.every((c) => c.status === "pending" && c.attempts === 0)).toBe(true);
  });

  it("clamps silly chunk sizes", () => {
    expect(planChunks(pages("ttt"), 0)).toHaveLength(3);
    expect(planChunks(pages("t".repeat(30)), 99)).toHaveLength(3);
  });
});
