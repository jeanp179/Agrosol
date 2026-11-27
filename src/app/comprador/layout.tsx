import { AppShell } from "@/components/layout/app-shell";

// TODO(tarea 7): verificar sesión y rol "buyer" en el servidor antes de renderizar.
export default function Layout({ children }: LayoutProps<"/comprador">) {
  return <AppShell role="buyer">{children}</AppShell>;
}
