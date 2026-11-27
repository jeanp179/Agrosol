import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Badge obligatorio (CLAUDE.md): todos los datos de la demo son ficticios. */
export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("border-earth/40 bg-accent text-accent-foreground", className)}
    >
      <FlaskConical aria-hidden />
      Datos de demostración
    </Badge>
  );
}
