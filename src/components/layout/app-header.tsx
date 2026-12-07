import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Logo } from "./chrome";
import { UserMenu } from "./user-menu";

/** Top bar of the signed-in area outside a project. */
export function AppHeader({ user }: { user: { name: string; isGuest: boolean } }) {
  return (
    <header className="border-b border-line bg-bg">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Logo href="/projects" />
        <div className="flex-1" />
        <ThemeToggle />
        <UserMenu name={user.name} isGuest={user.isGuest} />
      </div>
    </header>
  );
}
