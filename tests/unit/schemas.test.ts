import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createProjectSchema, createSprintSchema, createTaskSchema, registerSchema, updateTaskSchema } from "@/shared/schemas";

describe("validation schemas", () => {
  it("normalises e-mail addresses", () => {
    const parsed = registerSchema.parse({ name: "Ala", email: "  Ala@Example.COM ", password: "12345678" });
    expect(parsed.email).toBe("ala@example.com");
  });

  it("explains registration errors in Polish", () => {
    const result = registerSchema.safeParse({ name: "A", email: "nie-email", password: "123" });
    expect(result.success).toBe(false);
    const errors = z.flattenError(result.error!).fieldErrors;
    expect(errors.name?.[0]).toMatch(/co najmniej 2 znaki/);
    expect(errors.email?.[0]).toMatch(/adres e-mail/);
    expect(errors.password?.[0]).toMatch(/8 znaków/);
  });

  it("uppercases and validates project keys", () => {
    expect(createProjectSchema.parse({ name: "Sztafeta", key: "szt" }).key).toBe("SZT");
    expect(createProjectSchema.safeParse({ name: "Sztafeta", key: "1AB" }).success).toBe(false);
    expect(createProjectSchema.safeParse({ name: "Sztafeta", key: "ŻÓŁ" }).success).toBe(false);
  });

  it("applies task defaults and deduplicates labels", () => {
    const task = createTaskSchema.parse({ title: "Zadanie", labels: ["UI", "ui", " api "] });
    expect(task).toMatchObject({ status: "backlog", priority: "medium", estimate: null, labels: ["ui", "api"] });
  });

  it("only accepts deck values as estimates", () => {
    expect(createTaskSchema.safeParse({ title: "x", estimate: 4 }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: "x", estimate: 13 }).success).toBe(true);
  });

  it("rejects empty updates", () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });

  it("checks sprint date ranges", () => {
    expect(createSprintSchema.safeParse({ name: "S1", startDate: "2026-12-10", endDate: "2026-12-01" }).success).toBe(false);
    expect(createSprintSchema.safeParse({ name: "S1", startDate: "2026-12-01", endDate: "2027-03-01" }).success).toBe(false);
    expect(createSprintSchema.safeParse({ name: "S1", startDate: "2026-12-01", endDate: "2026-12-14" }).success).toBe(true);
  });
});
