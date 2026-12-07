import { describe, expect, it } from "vitest";
import { formatTaskKey, isStoryPoints, suggestProjectKey } from "@/domain/model";
import { addDays, daysBetween, eachDay, isIsoDate, toDayKey } from "@/domain/dates";

describe("task keys", () => {
  it("formats keys", () => {
    expect(formatTaskKey("SZT", 14)).toBe("SZT-14");
  });

  it("suggests a key from the project name", () => {
    expect(suggestProjectKey("Sztafeta")).toBe("SZT");
    expect(suggestProjectKey("Rezerwacja sal wydziałowych")).toBe("RSW");
    expect(suggestProjectKey("Łódź")).toBe("LOD");
    expect(suggestProjectKey("  ")).toBe("PRJ");
    expect(suggestProjectKey("A")).toBe("AX");
  });

  it("recognises story point values", () => {
    expect(isStoryPoints(8)).toBe(true);
    expect(isStoryPoints(4)).toBe(false);
  });
});

describe("dates", () => {
  it("validates ISO dates", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("07.12.2026")).toBe(false);
  });

  it("does day arithmetic across month boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-01", "2026-12-15")).toBe(14);
    expect(eachDay("2026-12-30", "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(eachDay("2026-12-02", "2026-12-01")).toEqual([]);
  });

  it("converts instants to Warsaw calendar days", () => {
    expect(toDayKey(new Date("2026-12-07T23:30:00Z"))).toBe("2026-12-08");
    expect(toDayKey(new Date("2026-07-07T21:30:00Z"))).toBe("2026-07-07");
  });
});
