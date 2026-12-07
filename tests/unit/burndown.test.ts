import { describe, expect, it } from "vitest";
import { computeBurndown } from "@/domain/burndown";

const at = (iso: string) => new Date(iso);

describe("computeBurndown", () => {
  const base = {
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    tasks: [
      { estimate: 5, completedAt: at("2026-12-02T10:00:00Z") },
      { estimate: 3, completedAt: at("2026-12-02T15:00:00Z") },
      { estimate: 8, completedAt: null },
      { estimate: null, completedAt: at("2026-12-01T09:00:00Z") },
    ],
  };

  it("draws an ideal line from the total down to zero", () => {
    const result = computeBurndown({ ...base, today: "2026-12-05" });
    expect(result.totalPoints).toBe(16);
    expect(result.points.map((p) => p.ideal)).toEqual([16, 12, 8, 4, 0]);
  });

  it("subtracts completed points on the day they were completed", () => {
    const result = computeBurndown({ ...base, today: "2026-12-05" });
    expect(result.points.map((p) => p.remaining)).toEqual([16, 8, 8, 8, 8]);
    expect(result.completedPoints).toBe(8);
    expect(result.remainingPoints).toBe(8);
  });

  it("leaves future days empty", () => {
    const result = computeBurndown({ ...base, today: "2026-12-02" });
    expect(result.points.map((p) => p.remaining)).toEqual([16, 8, null, null, null]);
  });

  it("buckets completions by the Warsaw calendar day, not UTC", () => {
    // 23:30 UTC on Dec 1st is already Dec 2nd in Warsaw (UTC+1).
    const result = computeBurndown({
      startDate: "2026-12-01",
      endDate: "2026-12-03",
      today: "2026-12-03",
      tasks: [{ estimate: 2, completedAt: at("2026-12-01T23:30:00Z") }],
    });
    expect(result.points.map((p) => p.remaining)).toEqual([2, 0, 0]);
  });

  it("counts work completed before the sprint on its first day", () => {
    const result = computeBurndown({
      startDate: "2026-12-01",
      endDate: "2026-12-02",
      today: "2026-12-02",
      tasks: [
        { estimate: 3, completedAt: at("2026-11-20T12:00:00Z") },
        { estimate: 1, completedAt: null },
      ],
    });
    expect(result.points.map((p) => p.remaining)).toEqual([1, 1]);
  });

  it("supports a one-day sprint", () => {
    const result = computeBurndown({
      startDate: "2026-12-01",
      endDate: "2026-12-01",
      today: "2026-12-01",
      tasks: [{ estimate: 3, completedAt: null }],
    });
    expect(result.points).toEqual([{ date: "2026-12-01", ideal: 3, remaining: 3 }]);
  });
});
