"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, House, Search, Sprout, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Role = "producer" | "buyer";

type NavItem = { href: string; label: string; icon: LucideIcon };

const NAV: Record<Role, NavItem[]> = {
  producer: [
    { href: "/productor", label: "Inicio", icon: House },
    { href: "/productor/cosechas", label: "Cosechas", icon: Sprout },
    { href: "/productor/pedidos", label: "Pedidos", icon: ClipboardList },
    { href: "/productor/wallet", label: "Wallet", icon: Wallet },
  ],
  buyer: [
    { href: "/comprador", label: "Buscar", icon: Search },
    { href: "/comprador/pedidos", label: "Pedidos", icon: ClipboardList },
    { href: "/comprador/wallet", label: "Wallet", icon: Wallet },
  ],
};

/** El inicio de cada sección solo se marca activo en coincidencia exacta. */
function isActive(pathname: string | null, href: string, root: string) {
  if (pathname === null) return false;
  if (href === root) return pathname === root;
  return pathname === href || pathname.startsWith(`${href}/`);
}

type RoleNavProps = { role: Role; variant: "top" | "bottom" };

/** Lee la URL actual. Next 16 exige envolverlo en <Suspense> (ver AppShell). */
export function RoleNav(props: RoleNavProps) {
  const pathname = usePathname();
  return <RoleNavLinks {...props} pathname={pathname} />;
}

/** Versión sin URL (pathname = null): sirve como fallback de <Suspense>, sin enlace resaltado. */
export function RoleNavLinks({ role, variant, pathname = null }: RoleNavProps & { pathname?: string | null }) {
  const items = NAV[role];
  const root = items[0].href;

  if (variant === "top") {
    return (
      <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href, root);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground/50",
                active
                  ? "bg-primary-foreground/15 text-primary-foreground"
                  : "text-primary-foreground/75 hover:text-primary-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className={cn("grid", items.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href, root);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-xs font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
