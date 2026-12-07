import { getDatabase, type Database } from "@/server/db/client";
import { bcryptPasswordHasher, type PasswordHasher } from "@/server/auth/password";
import {
  CompositeChangePublisher,
  VersionCounterPublisher,
  type ChangePublisher,
} from "@/server/realtime/change-publisher";
import { SupabaseBroadcastPublisher } from "@/server/realtime/supabase-broadcast-publisher";
import { UnitOfWork } from "@/server/repositories";
import { AuthService } from "@/server/services/auth-service";
import { CommentService } from "@/server/services/comment-service";
import { DemoService } from "@/server/services/demo-service";
import { MaintenanceService } from "@/server/services/maintenance-service";
import { PokerService } from "@/server/services/poker-service";
import { ProjectService } from "@/server/services/project-service";
import { SignupLimiter } from "@/server/services/signup-limiter";
import { SprintService } from "@/server/services/sprint-service";
import { TaskService } from "@/server/services/task-service";
import type { ServiceDeps } from "@/server/services/types";
import type { SignupPolicy } from "@/domain/signup-limits";

/**
 * Composition root: wires repositories, the change publisher and the services together.
 * Route handlers and server components get services from `getServices()`; tests build their
 * own container around an in-memory database with `createServices(db, overrides)`.
 */

export interface ServiceOverrides {
  now?: () => Date;
  events?: ChangePublisher;
  hasher?: PasswordHasher;
  /** Sign-up rate limits; tests pass smaller ones. */
  signupPolicy?: SignupPolicy;
}

export function createServices(db: Database, overrides: ServiceOverrides = {}) {
  const uow = new UnitOfWork(db);
  const deps: ServiceDeps = {
    uow,
    events: overrides.events ?? createChangePublisher(uow),
    now: overrides.now ?? (() => new Date()),
  };
  const hasher = overrides.hasher ?? bcryptPasswordHasher;
  const signups = new SignupLimiter(deps, overrides.signupPolicy);
  const auth = new AuthService(deps, hasher, signups);
  return {
    auth,
    projects: new ProjectService(deps),
    tasks: new TaskService(deps),
    comments: new CommentService(deps),
    sprints: new SprintService(deps),
    poker: new PokerService(deps),
    demo: new DemoService(deps, auth, hasher, signups),
    maintenance: new MaintenanceService(deps),
  };
}

export type Services = ReturnType<typeof createServices>;

/** Factory for the change publisher: the version counter always, Supabase Broadcast when configured. */
export function createChangePublisher(uow: UnitOfWork, env: NodeJS.ProcessEnv = process.env): ChangePublisher {
  const publishers: ChangePublisher[] = [new VersionCounterPublisher(uow.repos.projects)];
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (url && key) publishers.push(new SupabaseBroadcastPublisher(url, key));
  return new CompositeChangePublisher(publishers);
}

const globalForServices = globalThis as unknown as { __sztafetaServices?: Promise<Services> };

export function getServices(): Promise<Services> {
  if (!globalForServices.__sztafetaServices) {
    globalForServices.__sztafetaServices = getDatabase()
      .then((db) => createServices(db))
      .catch((error: unknown) => {
        globalForServices.__sztafetaServices = undefined;
        throw error;
      });
  }
  return globalForServices.__sztafetaServices;
}
