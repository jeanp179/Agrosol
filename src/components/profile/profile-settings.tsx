import { PageHeader } from "@/components/common/page-header";
import { ProfileForm } from "@/components/profile/profile-form";
import { requireRole, type Role } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/validation/profile";

const ORG: Record<Role, { label: string; hint: string }> = {
  producer: { label: "Finca o asociación (opcional)", hint: "Ej. Asociación Agroecológica de Paute." },
  buyer: { label: "Negocio (opcional)", hint: "Ej. el nombre de tu restaurante, hotel o cafetería." },
};

/** Pantalla «Mi perfil», común a productor y comprador. Verifica el rol antes de leer nada. */
export async function ProfileSettings({ role }: { role: Role }) {
  const profile = await requireRole(role);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;

  return (
    <>
      <PageHeader title="Mi perfil" description="Tus datos visibles para productores y compradores." />
      <dl className="mb-8 grid max-w-xl gap-4 rounded-xl border bg-card p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Correo</dt>
          <dd className="mt-1 break-all font-medium">{email ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Tipo de cuenta</dt>
          <dd className="mt-1 font-medium">{ROLE_LABEL[profile.role]}</dd>
        </div>
      </dl>
      <ProfileForm profile={profile} orgLabel={ORG[role].label} orgHint={ORG[role].hint} />
    </>
  );
}
