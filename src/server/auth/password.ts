import bcrypt from "bcryptjs";

/**
 * Password hashing with bcrypt (pure-JS implementation, so it builds anywhere).
 * Cost factor 10 is ~70 ms per hash on a laptop: slow for attackers, fine for users.
 */
const COST = 10;

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}

export const bcryptPasswordHasher: PasswordHasher = {
  hash: (plain) => bcrypt.hash(plain, COST),
  verify: (plain, hash) => bcrypt.compare(plain, hash),
};

/**
 * A valid bcrypt hash of a random string. Compared against when the e-mail is unknown, so a
 * failed login takes the same time whether or not the account exists (no user enumeration).
 */
export const DUMMY_PASSWORD_HASH = "$2b$10$FvnQmbBDnNwZ75OdunwA.u2HQcO7HSGEqvv5NltyYefOc8AGNh53O";
