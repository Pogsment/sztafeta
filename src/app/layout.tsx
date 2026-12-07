import type { Metadata, Viewport } from "next";
import { ThemeScript } from "@/components/theme/theme-script";
import { ToastProvider } from "@/components/ui/toast";
import { interLatin, interLatinExt, jetbrainsMono } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sztafeta", template: "%s · Sztafeta" },
  description: "Tablica zadań z planning pokerem dla studenckich zespołów projektowych.",
  applicationName: "Sztafeta",
  authors: [{ name: "Mateusz Sment" }, { name: "Paula Chrapek" }],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f6f1" },
    { media: "(prefers-color-scheme: dark)", color: "#19191b" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pl"
      suppressHydrationWarning
      className={`${interLatin.variable} ${interLatinExt.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="bg-bg font-sans text-[15px] leading-normal text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:hairline"
        >
          Przejdź do treści
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
