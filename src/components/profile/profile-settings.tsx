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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = user?.email ?? undefined;
  const avatarUrl =
    typeof user?.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null;

  return (
    <>
      <PageHeader title="Mi perfil" description="Tus datos son visibles para productores y compradores." />
      <ProfileForm
        profile={{ ...profile, avatar_url: avatarUrl }}
        email={email}
        roleLabel={ROLE_LABEL[profile.role]}
        orgLabel={ORG[role].label}
        orgHint={ORG[role].hint}
      />
    </>
  );
}
