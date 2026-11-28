import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BrandLogo } from "@/components/common/brand-logo";
import { DemoBadge } from "@/components/common/demo-badge";
import { RoleNav, RoleNavLinks, type Role } from "@/components/layout/role-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { fieldGroundStyle } from "@/lib/brand";

function Nav({ role, variant }: { role: Role; variant: "top" | "bottom" }) {
  return (
    <Suspense fallback={<RoleNavLinks role={role} variant={variant} />}>
      <RoleNav role={role} variant={variant} />
    </Suspense>
  );
}

const ROLE_LABEL: Record<Role, string> = { producer: "Productor", buyer: "Comprador" };

/** Marco de cada experiencia: cabecera verde + nav superior (escritorio) o inferior (móvil). */
export function AppShell({ role, children }: { role: Role; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-canvas-soft">
      <header className="field-ground sticky top-0 z-40 text-primary-foreground" style={fieldGroundStyle}>
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 md:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md font-medium tracking-[-0.01em] outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground/50"
          >
            <BrandLogo variant={role === "producer" ? "productor" : "comprador"} className="size-10" />
            AgroSOL
            <span className="rounded-full bg-primary-foreground/15 px-2.5 py-0.5 text-xs font-medium">
              {ROLE_LABEL[role]}
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Nav role={role} variant="top" />
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl px-4 pt-4 md:px-6">
        <DemoBadge />
      </div>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 md:px-6 md:pb-14">{children}</main>
      <Nav role={role} variant="bottom" />
    </div>
  );
}
