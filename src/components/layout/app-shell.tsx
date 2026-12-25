"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { House, LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { ADMIN_NAV, USER_NAV, type NavGroup } from "./nav-config";

type ShellUser = { fullName: string; email: string; role: "user" | "admin"; userTypeLabel: string };

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ groups, pathname, onNavigate }: { groups: NavGroup[]; pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Navigasi utama" className="space-y-6">
      {groups.map((group, gi) => (
        <div key={group.label ?? gi}>
          {group.label ? (
            <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-navy-200/80">{group.label}</p>
          ) : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href, item.exact);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-150",
                      active
                        ? "bg-white/10 font-medium text-white shadow-[inset_2px_0_0_var(--color-gold-400)]"
                        : "text-navy-100 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", active ? "text-gold-400" : "text-navy-200")} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarBody({ area, user, pathname, onNavigate }: { area: "user" | "admin"; user: ShellUser; pathname: string; onNavigate?: () => void }) {
  const groups = area === "admin" ? ADMIN_NAV : USER_NAV;
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Logo href={area === "admin" ? "/admin" : "/app"} tone="dark" />
        {area === "admin" ? (
          <p className="mt-4 border-l-2 border-gold-400 pl-3 text-[11px] font-medium uppercase leading-snug tracking-[0.14em] text-gold-400">
            Admin Control Center
          </p>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-6">
        <NavList groups={groups} pathname={pathname} onNavigate={onNavigate} />
        <div className="mt-6 border-t border-white/10 pt-4">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-navy-100 transition-colors duration-150 hover:bg-white/5 hover:text-white"
          >
            <House className="size-4 shrink-0 text-navy-200" aria-hidden="true" />
            <span className="truncate">Halaman depan</span>
          </Link>
          {user.role === "admin" ? (
            <Link
              href={area === "admin" ? "/app" : "/admin"}
              onClick={onNavigate}
              className="mt-3 block px-3 text-sm text-navy-100 underline decoration-gold-400 underline-offset-4 transition-colors duration-150 hover:text-white"
            >
              {area === "admin" ? "Buka tampilan pengguna" : "Buka Admin Control Center"}
            </Link>
          ) : null}
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold-400 text-sm font-bold text-navy-950" aria-hidden="true">
            {initials(user.fullName || user.email)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.fullName || user.email}</p>
            <p className="truncate text-xs text-navy-200">{user.role === "admin" ? "Administrator" : user.userTypeLabel}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-md p-2 text-navy-200 transition-colors duration-150 hover:bg-white/10 hover:text-white"
              aria-label="Keluar dari aplikasi"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ area, user, children }: { area: "user" | "admin"; user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[272px_1fr]">
      <aside className="sticky top-0 hidden h-screen bg-navy-900 lg:block" aria-label="Sidebar">
        <SidebarBody area={area} user={user} pathname={pathname} />
      </aside>

      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-navy-800 bg-navy-900 px-4 py-3 lg:hidden">
        <Logo href={area === "admin" ? "/admin" : "/app"} tone="dark" subtitle={false} />
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger
            className="rounded-md p-2 text-white transition-colors duration-150 hover:bg-white/10"
            aria-label="Buka menu navigasi"
          >
            <Menu className="size-5" aria-hidden="true" />
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/60" />
            <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-[86%] max-w-xs bg-navy-900 shadow-raised focus:outline-none">
              <DialogPrimitive.Title className="sr-only">Menu navigasi</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">Daftar halaman PAMONGSCOPE</DialogPrimitive.Description>
              <DialogPrimitive.Close
                className="absolute right-3 top-5 rounded-md p-2 text-white transition-colors duration-150 hover:bg-white/10"
                aria-label="Tutup menu navigasi"
              >
                <X className="size-5" aria-hidden="true" />
              </DialogPrimitive.Close>
              <SidebarBody area={area} user={user} pathname={pathname} onNavigate={() => setOpen(false)} />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </header>

      <main id="konten" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        {children}
      </main>
    </div>
  );
}
