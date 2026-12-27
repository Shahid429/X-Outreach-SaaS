"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { AtSign, BarChart3, House, LogOut, Menu, Send, Settings, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Logo } from "./logo";
import { PlayMark } from "../ui/play-mark";

const NAV: { label: string; href: Route; icon: LucideIcon }[] = [
  { label: "Home", href: "/dashboard", icon: House },
  { label: "Campaigns", href: "/dashboard/campaigns", icon: Send },
  { label: "X accounts", href: "/dashboard/accounts", icon: AtSign },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

function isCurrent(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

export function AppShell({ username, children }: { username: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="min-h-screen lg:pl-60">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-lime px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="on-ink sticky top-0 z-30 bg-ink text-bone lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col">
        <div className="flex h-16 items-center justify-between px-5 lg:h-24">
          <Link href="/dashboard" className="rounded">
            <Logo />
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="app-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="-mr-2 grid h-11 w-11 place-items-center rounded-md hover:bg-ink-raised lg:hidden"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div id="app-nav" className={`${menuOpen ? "flex" : "hidden"} flex-1 flex-col pb-4 lg:flex`}>
          <nav aria-label="Main" className="space-y-0.5 px-3">
            {NAV.map(({ label, href, icon: Icon }) => {
              const current = isCurrent(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={`flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors lg:h-10 ${
                    current ? "bg-ink-raised text-bone" : "text-bone/65 hover:text-bone"
                  }`}
                >
                  <Icon size={17} aria-hidden />
                  {label}
                  {current && <PlayMark className="ml-auto h-2.5 w-2.5 text-lime" />}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 px-6 pt-4 lg:mt-auto">
            <p className="min-w-0 truncate text-sm text-bone/65">@{username}</p>
            <form action="/api/x/logout" method="post">
              <button
                type="submit"
                aria-label="Sign out"
                title="Sign out"
                className="grid h-9 w-9 place-items-center rounded-md text-bone/65 transition-colors hover:bg-ink-raised hover:text-bone"
              >
                <LogOut size={17} />
              </button>
            </form>
          </div>
        </div>
      </div>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}
