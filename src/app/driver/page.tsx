import { notFound } from "next/navigation";
import { DriverDemoRouteView, DriverRouteView } from "@/components/DriverRouteView";
import { DriverShell } from "@/components/DriverShell";
import { getDriverOrders, isRouteDemo, listRoutes, requireRouteActor } from "@/lib/routes/server";

export default async function DriverHomePage({ searchParams }: { searchParams: Promise<{ ruta?: string }> }) {
  if (isRouteDemo()) return <DriverDemoRouteView />;

  const actor = await requireRouteActor("driver");
  const routes = await listRoutes(actor);
  const { ruta } = await searchParams;
  const route = ruta ? routes.find((item) => item.id === ruta)
    : routes.find((item) => item.status !== "closed") ?? routes[0];
  if (!route) {
    if (ruta) notFound();
    return <DriverShell preview={false}>
      <h1 className="font-display text-3xl font-bold text-bosque">Mi ruta</h1>
      <p className="mt-4 rounded-2xl bg-white p-4 text-bosque">Todavía no tienes una ruta asignada.</p>
    </DriverShell>;
  }
  const orders = await getDriverOrders(actor, route.id);
  return <DriverRouteView route={route} orders={orders} choices={routes} />;
}
