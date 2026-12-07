import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/*
 * Database schema (single source of truth for the data model).
 * SQL migrations in /drizzle are generated from this file with `npm run db:generate`.
 */

export const projectRoleEnum = pgEnum("project_role", ["owner", "member"]);
export const taskStatusEnum = pgEnum("task_status", ["backlog", "todo", "in_progress", "done"]);
export const taskPriorityEnum = pgEnum("task_priority", ["low", "medium", "high"]);
export const sprintStatusEnum = pgEnum("sprint_status", ["planned", "active", "closed"]);
export const pokerRoundStatusEnum = pgEnum("poker_round_status", ["voting", "revealed", "accepted", "cancelled"]);
export const signupKindEnum = pgEnum("signup_kind", ["register", "demo"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Guest accounts are created by the demo entry and removed by the daily cleanup job. */
    isGuest: boolean("is_guest").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email), index("users_guest_created_idx").on(t.isGuest, t.createdAt)],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 hash of the session token; the raw token only ever lives in the cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_email_idx").on(t.email, t.createdAt), index("login_attempts_ip_idx").on(t.ip, t.createdAt)],
);

/** Account-creating requests (registration, demo), counted per client for rate limiting. */
export const signupAttempts = pgTable(
  "signup_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: signupKindEnum("kind").notNull(),
    /** IPv4 address or IPv6 /64 prefix, see clientKey() in src/domain/signup-limits.ts. */
    clientKey: text("client_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("signup_attempts_client_idx").on(t.kind, t.clientKey, t.createdAt),
    index("signup_attempts_created_idx").on(t.kind, t.createdAt),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Short uppercase key used to build task keys, e.g. SZT -> SZT-14. */
    key: varchar("key", { length: 6 }).notNull(),
    description: text("description").notNull().default(""),
    /** Last task number handed out in this project. */
    taskCounter: integer("task_counter").notNull().default(0),
    inviteCode: text("invite_code").notNull(),
    /** Monotonic change counter, bumped on every mutation; drives the polling realtime fallback. */
    version: integer("version").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("projects_invite_code_unique").on(t.inviteCode)],
);

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: projectRoleEnum("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] }), index("project_members_user_idx").on(t.userId)],
);

export const sprints = pgTable(
  "sprints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    goal: text("goal").notNull().default(""),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    status: sprintStatusEnum("status").notNull().default("planned"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("sprints_project_idx").on(t.projectId),
    // At most one active sprint per project.
    uniqueIndex("sprints_one_active_per_project").on(t.projectId).where(sql`${t.status} = 'active'`),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: taskStatusEnum("status").notNull().default("backlog"),
    /** Fractional ordering key within a status column (see src/domain/ordering.ts). */
    position: doublePrecision("position").notNull(),
    priority: taskPriorityEnum("priority").notNull().default("medium"),
    /** Story points; null means "not estimated yet". */
    estimate: integer("estimate"),
    labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when the task enters the "done" column, cleared when it leaves it. Feeds the burndown chart. */
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("tasks_project_number_unique").on(t.projectId, t.number),
    index("tasks_project_status_position_idx").on(t.projectId, t.status, t.position),
    index("tasks_sprint_idx").on(t.sprintId),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_task_idx").on(t.taskId, t.createdAt)],
);

export const pokerRounds = pgTable(
  "poker_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    startedById: uuid("started_by_id").references(() => users.id, { onDelete: "set null" }),
    status: pokerRoundStatusEnum("status").notNull().default("voting"),
    finalEstimate: integer("final_estimate"),
    createdAt: createdAt(),
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    index("poker_rounds_project_idx").on(t.projectId),
    // At most one open (voting or revealed) round per task.
    uniqueIndex("poker_rounds_one_open_per_task")
      .on(t.taskId)
      .where(sql`${t.status} in ('voting', 'revealed')`),
  ],
);

export const pokerVotes = pgTable(
  "poker_votes",
  {
    roundId: uuid("round_id")
      .notNull()
      .references(() => pokerRounds.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** One of the deck cards: "1", "2", "3", "5", "8", "13", "21" or "?". */
    value: varchar("value", { length: 3 }).notNull(),
    votedAt: timestamp("voted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roundId, t.userId] })],
);

export type UserRow = typeof users.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type ProjectMemberRow = typeof projectMembers.$inferSelect;
export type SprintRow = typeof sprints.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type CommentRow = typeof comments.$inferSelect;
export type PokerRoundRow = typeof pokerRounds.$inferSelect;
export type PokerVoteRow = typeof pokerVotes.$inferSelect;
