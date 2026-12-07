import Link from "next/link";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { buttonClasses } from "@/components/ui/button";
import { Logo } from "./chrome";

export function PublicHeader({ showAuthLinks = true }: { showAuthLinks?: boolean }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Logo />
        <div className="flex-1" />
        <ThemeToggle />
        {showAuthLinks ? (
          <nav aria-label="Konto" className="flex items-center gap-1">
            <Link href="/login" className={buttonClasses("ghost", "md")}>
              Zaloguj się
            </Link>
            <Link href="/register" className={buttonClasses("secondary", "md", "hidden sm:inline-flex")}>
              Załóż konto
            </Link>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
