import Link from "next/link";
import { Sprout } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-16">
      <div className="w-full">
        <EmptyState
          icon={Sprout}
          title="Esta página no existe"
          description="Puede que el enlace esté mal escrito o que la página se haya movido."
          action={
            <Button asChild>
              <Link href="/">Volver al inicio</Link>
            </Button>
          }
        />
      </div>
    </main>
  );
}
