import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { DemoAdminOrders } from "@/components/admin/DemoAdminOrders";
import { DispatchOrders } from "@/components/admin/DispatchOrders";
import { getAdminOrders, ORDERS_PAGE_SIZE } from "@/lib/routes/admin";
import { isRouteDemo, requireRouteActor } from "@/lib/routes/server";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  if (isRouteDemo()) return <DemoAdminOrders />;
  const actor = await requireRouteActor("admin");
  const { pagina } = await searchParams;
  const requested = Number(pagina ?? 1);
  const page = Number.isSafeInteger(requested) && requested >= 1 && requested <= 100000 ? requested : 1;
  const data = await getAdminOrders(actor, page);
  const pageCount = Math.max(1, Math.ceil(data.count / ORDERS_PAGE_SIZE));
  if (page > pageCount) redirect(`/admin/orders?pagina=${pageCount}`);
  return <AdminShell title="Pedidos y catálogo" preview={false}>
    <DispatchOrders {...data} page={page} pageCount={pageCount} />
  </AdminShell>;
}
