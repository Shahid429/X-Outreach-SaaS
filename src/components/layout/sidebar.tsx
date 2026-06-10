"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./logo";
import { LayoutDashboard, Zap, Users, BarChart3, Settings, LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type NavItem = {
  label: string;
  href: any; // Next.js 15 type compat
  icon: LucideIcon;
};

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard" as any, icon: LayoutDashboard },
  { label: "Campaigns", href: "/dashboard/campaigns" as any, icon: Zap },
  { label: "X Accounts", href: "/dashboard/accounts" as any, icon: Users },
  { label: "Analytics", href: "/dashboard/analytics" as any, icon: BarChart3 },
  { label: "Settings", href: "/dashboard/settings" as any, icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 border-r border-white/10 bg-black/95 backdrop-blur-sm">
      {/* Logo */}
      <div className="border-b border-white/10 p-6">
        <Logo />
      </div>

      {/* Navigation */}
      <nav className="space-y-1 p-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (pathname.includes(item.href) && item.href !== "/dashboard");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all duration-200 ${
                isActive
                  ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                  : "text-gray-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="my-4 border-t border-white/10" />

      {/* Logout */}
      <div className="p-4">
        <form action="/api/x/logout" method="post">
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-gray-300 transition-all duration-200 hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-5 w-5" />
            <span>Sign Out</span>
          </button>
        </form>
      </div>
    </aside>
  );
}
