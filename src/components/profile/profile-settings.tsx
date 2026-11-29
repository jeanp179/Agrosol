import { PageHeader } from "@/components/common/page-header";
import { ProfileForm } from "@/components/profile/profile-form";
import { requireRole, type Role } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/validation/profile";

type ProfileRole = Extract<Role, "producer" | "buyer">;

const ORG: Record<ProfileRole, { label: string; hint: string }> = {
  producer: {
    label: "Finca o asociación (opcional)",
    hint: "Ej. Asociación Agroecológica de Paute.",
  },
  buyer: {
    label: "Negocio (opcional)",
    hint: "Ej. el nombre de tu restaurante, hotel o cafetería.",
  },
};

export async function ProfileSettings({
  role,
}: {
  role: ProfileRole;
}) {
  const profile = await requireRole(role);
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("No se pudo obtener el usuario autenticado.");
  }

  const email = user.email ?? undefined;

  const metadataAvatar = user.user_metadata?.avatar_url;

  const avatarUrl =
    typeof metadataAvatar === "string" &&
    metadataAvatar.trim().length > 0
      ? metadataAvatar
      : null;

  const organization = ORG[role];

  return (
    <>
      <PageHeader
        title="Mi perfil"
        description="Tus datos son visibles para productores y compradores."
      />

      <ProfileForm
        profile={{
          ...profile,
          avatar_url: avatarUrl,
        }}
        email={email}
        roleLabel={ROLE_LABEL[role]}
        orgLabel={organization.label}
        orgHint={organization.hint}
      />
    </>
  );
}
