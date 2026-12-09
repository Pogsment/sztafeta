// Helpers for running the test suites against a real PostgreSQL server instead of PGlite.
//
// Plain JavaScript (with types in support.d.mts) so that the same code runs inside Vitest and as
// a standalone Node script started by Playwright (tests/postgres/e2e-database.mjs).
import { randomBytes } from "node:crypto";
import net from "node:net";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const SSL_REQUEST = 80877103;
const GSSENC_REQUEST = 80877104;
const CANCEL_REQUEST = 80877102;

/** `url` with its database name replaced. */
export function withDatabase(url, database) {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/**
 * Drops and creates `database` on the server of `adminUrl` (any database the user can connect
 * to, e.g. `postgres`) and applies the migrations from ./drizzle. Returns the new database's URL.
 */
export async function recreateDatabase(adminUrl, database) {
  if (!/^[a-z_][a-z0-9_]*$/.test(database)) throw new Error(`Unsafe database name: ${database}`);
  const admin = postgres(adminUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await admin.unsafe(`drop database if exists "${database}" with (force)`);
    await admin.unsafe(`create database "${database}"`);
  } finally {
    await admin.end();
  }
  const url = withDatabase(adminUrl, database);
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  } finally {
    await client.end();
  }
  return url;
}

export async function dropDatabase(adminUrl, database) {
  const admin = postgres(adminUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await admin.unsafe(`drop database if exists "${database}" with (force)`);
  } finally {
    await admin.end();
  }
}

/** A fresh, migrated database with a random name; `drop()` removes it again. */
export async function createScratchDatabase(adminUrl, prefix = "sztafeta_test") {
  const database = `${prefix}_${randomBytes(6).toString("hex")}`;
  const url = await recreateDatabase(adminUrl, database);
  return { url, database, drop: () => dropDatabase(adminUrl, database) };
}

/**
 * A TCP proxy in front of PostgreSQL that behaves like a transaction-mode pooler which does not
 * support pipelining (Supabase Supavisor before 2.10, see "Connection poolers" in the postgres.js
 * README): it watches the client's protocol messages and flags every query that is sent while an
 * earlier one on the same connection is still unanswered (a Parse, Bind or Query after a Sync or
 * Query whose ReadyForQuery has not arrived yet).
 *
 * With `wedge: true` it then does what that pooler does and never delivers another answer on the
 * connection, so a pipelining client hangs exactly as it did in production. Without it the proxy
 * only counts the violations (for tests that assert there are none).
 */
export function startStrictPoolerProxy({ target, port = 0, host = "127.0.0.1", wedge = false, log = () => {} }) {
  const targetUrl = new URL(target);
  const targetHost = targetUrl.hostname;
  const targetPort = Number(targetUrl.port || 5432);
  const sockets = new Set();
  const stats = { connections: 0, queries: 0, violations: 0, encrypted: 0 };

  const server = net.createServer((client) => {
    const id = ++stats.connections;
    const upstream = net.connect(targetPort, targetHost);
    sockets.add(client).add(upstream);
    let unanswered = 0; // Syncs and simple Queries whose ReadyForQuery has not arrived
    let singleByteReplies = 0; // pending answers to SSLRequest / GSSENCRequest
    let opaque = false; // TLS: nothing can be inspected any more
    let wedged = false;

    const frontend = messageReader(true, (type, code) => {
      if (type === "startup") {
        if (code === SSL_REQUEST || code === GSSENC_REQUEST) singleByteReplies += 1;
        return;
      }
      if ((type === "P" || type === "B" || type === "Q") && unanswered > 0) {
        stats.violations += 1;
        log(`connection ${id}: query pipelined while an earlier one is unanswered${wedge ? " - no more answers (like Supavisor < 2.10)" : ""}`);
        if (wedge) wedged = true;
      }
      if (type === "P" || type === "Q") stats.queries += 1;
      if (type === "S" || type === "Q") unanswered += 1;
    });
    const backend = messageReader(false, (type) => {
      if (type === "Z") unanswered = Math.max(0, unanswered - 1);
    });

    client.on("data", (chunk) => {
      if (!opaque) frontend(chunk);
      upstream.write(chunk);
    });
    upstream.on("data", (chunk) => {
      if (!opaque) {
        let offset = 0;
        while (singleByteReplies > 0 && offset < chunk.length) {
          singleByteReplies -= 1;
          if (chunk[offset] === 0x53 /* "S": TLS follows */) {
            opaque = true;
            stats.encrypted += 1;
          }
          offset += 1;
        }
        if (!opaque && offset < chunk.length) backend(chunk.subarray(offset));
      }
      if (!wedged) client.write(chunk);
    });
    const close = () => {
      client.destroy();
      upstream.destroy();
      sockets.delete(client);
      sockets.delete(upstream);
    };
    client.on("close", close);
    upstream.on("close", close);
    client.on("error", close);
    upstream.on("error", close);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      const url = new URL(target);
      url.hostname = host;
      url.port = String(address.port);
      resolve({
        url: url.toString(),
        port: address.port,
        stats,
        close: () =>
          new Promise((done) => {
            for (const socket of sockets) socket.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}

/** Splits a byte stream into PostgreSQL protocol messages and reports their types. */
function messageReader(startsWithStartup, onMessage) {
  let buffer = Buffer.alloc(0);
  let startup = startsWithStartup;
  return (chunk) => {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    for (;;) {
      if (startup) {
        if (buffer.length < 8) return;
        const length = buffer.readInt32BE(0);
        if (buffer.length < length) return;
        const code = buffer.readInt32BE(4);
        buffer = buffer.subarray(length);
        // SSLRequest / GSSENCRequest are followed by the real startup message.
        if (code !== SSL_REQUEST && code !== GSSENC_REQUEST) startup = false;
        onMessage("startup", code);
        if (code === CANCEL_REQUEST) return;
        continue;
      }
      if (buffer.length < 5) return;
      const length = buffer.readInt32BE(1);
      if (buffer.length < length + 1) return;
      const type = String.fromCharCode(buffer[0]);
      buffer = buffer.subarray(length + 1);
      onMessage(type);
    }
  };
}
