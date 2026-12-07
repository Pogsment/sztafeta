import type { ServiceDeps } from "./types";

export const GUEST_RETENTION_DAYS = 7;
const LOGIN_ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;
/** Sign-up limits look back one hour; a day of history is plenty. */
const SIGNUP_ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface MaintenanceReport {
  deletedGuests: number;
  deletedProjects: number;
  deletedSessions: number;
  deletedLoginAttempts: number;
  deletedSignupAttempts: number;
}

/**
 * Daily housekeeping run by the Vercel cron job. Besides cleaning up, the run itself is a
 * database query, which keeps a free-tier Supabase project from being paused for inactivity.
 */
export class MaintenanceService {
  constructor(private readonly deps: ServiceDeps) {}

  async runDaily(): Promise<MaintenanceReport> {
    const now = this.deps.now();
    const guestCutoff = new Date(now.getTime() - GUEST_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    return this.deps.uow.transaction(async (repos) => {
      const deletedGuests = await repos.users.deleteGuestsCreatedBefore(guestCutoff);
      const deletedProjects = await repos.projects.deleteOrphaned();
      const deletedSessions = await repos.sessions.deleteExpired(now);
      const deletedLoginAttempts = await repos.loginAttempts.deleteOlderThan(new Date(now.getTime() - LOGIN_ATTEMPT_RETENTION_MS));
      const deletedSignupAttempts = await repos.signupAttempts.deleteOlderThan(new Date(now.getTime() - SIGNUP_ATTEMPT_RETENTION_MS));
      return { deletedGuests, deletedProjects, deletedSessions, deletedLoginAttempts, deletedSignupAttempts };
    });
  }

  async healthCheck(): Promise<void> {
    await this.deps.uow.ping();
  }
}
