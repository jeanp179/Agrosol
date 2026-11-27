import { PageHeader } from "@/components/common/page-header";
import { getProducts } from "@/lib/data/listings";
import { ListingForm } from "../listing-form";

export const metadata = { title: "Publicar cosecha" };

export default async function Page() {
  // getProducts verifica el rol "producer" (requireRole) antes de consultar.
  const products = await getProducts();
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Publicar cosecha" description="Producto, precio, cantidad, fecha de cosecha y foto." />
      <ListingForm mode="create" products={products} today={today} />
    </>
  );
}
