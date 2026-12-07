import { createHash } from "node:crypto";
import { test as base, type Browser, type BrowserContext, type TestInfo } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Every simulated person gets their own client address, as real users would.
 *
 * All browsers in the suite run on one machine, so without this they would share a single IP
 * and, with repeated runs (`--repeat-each`, retries), could reach the production sign-up limit
 * of 10 accounts per IP per hour. The app reads the client IP from X-Forwarded-For: on Vercel
 * the platform sets that header; `next start` only fills it in when it is missing, which lets
 * the tests choose an address. The limits themselves stay at their production values and are
 * exercised in signup-limits.spec.ts.
 */
export function testIp(testInfo: TestInfo, label = "default"): string {
  const digest = createHash("sha256")
    .update(`${testInfo.testId}|${testInfo.repeatEachIndex}|${testInfo.retry}|${label}`)
    .digest();
  return `10.${digest[0]}.${digest[1]}.${digest[2]! || 1}`;
}

export function clientHeaders(ip: string): Record<string, string> {
  return { "x-forwarded-for": ip };
}

/** A separate browser context (another person) with its own client address. */
export function newPersonContext(browser: Browser, testInfo: TestInfo, label: string): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: clientHeaders(testIp(testInfo, label)) });
}

export const test = base.extend({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    await provide(clientHeaders(testIp(testInfo)));
  },
});
