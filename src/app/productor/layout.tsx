import { AppShell } from "@/components/layout/app-shell";

// TODO(tarea 7): verificar sesión y rol "producer" en el servidor antes de renderizar.
export default function Layout({ children }: LayoutProps<"/productor">) {
  return <AppShell role="producer">{children}</AppShell>;
}
