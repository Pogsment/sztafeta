import { createHash, randomBytes } from "node:crypto";

/** Random, URL-safe session token (256 bits). Only its hash is stored in the database. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I lookalikes

/** Short invite code, e.g. "K7QP-M2XD": easy to read aloud and to type. */
export function generateInviteCode(): string {
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}
