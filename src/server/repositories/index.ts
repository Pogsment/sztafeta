import type { Database } from "@/server/db/client";
import { CommentRepository } from "./comment-repository";
import { LoginAttemptRepository } from "./login-attempt-repository";
import { PokerRepository } from "./poker-repository";
import { ProjectRepository } from "./project-repository";
import { SessionRepository } from "./session-repository";
import { SignupAttemptRepository } from "./signup-attempt-repository";
import { SprintRepository } from "./sprint-repository";
import { TaskRepository } from "./task-repository";
import { UserRepository } from "./user-repository";

/** All repositories bound to one database handle (or one open transaction). */
export function createRepositories(db: Database) {
  return {
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
    loginAttempts: new LoginAttemptRepository(db),
    signupAttempts: new SignupAttemptRepository(db),
    projects: new ProjectRepository(db),
    tasks: new TaskRepository(db),
    comments: new CommentRepository(db),
    sprints: new SprintRepository(db),
    poker: new PokerRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

/**
 * Unit of work: runs a function with repositories bound to a single database transaction,
 * so that multi-step changes (e.g. create a project and add its owner) commit or roll back together.
 */
export class UnitOfWork {
  readonly repos: Repositories;

  constructor(private readonly db: Database) {
    this.repos = createRepositories(db);
  }

  transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(createRepositories(tx)));
  }

  /** Trivial round trip used by the health check. */
  async ping(): Promise<void> {
    const { sql } = await import("drizzle-orm");
    await this.db.execute(sql`select 1`);
  }
}
