import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Leaf } from "lucide-react";
import { DemoBadge } from "@/components/common/demo-badge";
import { RoleNav, RoleNavLinks, type Role } from "@/components/layout/role-nav";
import { UserMenu } from "@/components/layout/user-menu";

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
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 bg-primary text-primary-foreground">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Leaf className="size-5" aria-hidden />
            AgroSOL
            <span className="rounded-md bg-primary-foreground/15 px-2 py-0.5 text-xs font-medium">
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
      <div className="mx-auto w-full max-w-5xl px-4 pt-3">
        <DemoBadge />
      </div>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 md:pb-10">{children}</main>
      <Nav role={role} variant="bottom" />
    </div>
  );
}
