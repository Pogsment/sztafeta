import type { ChangePublisher } from "@/server/realtime/change-publisher";
import type { UnitOfWork } from "@/server/repositories";

/** Dependencies injected into every service (constructor injection keeps services testable). */
export interface ServiceDeps {
  uow: UnitOfWork;
  events: ChangePublisher;
  /** Current time; replaced with a fixed clock in tests. */
  now: () => Date;
}
