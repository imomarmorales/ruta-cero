import { notFound } from "next/navigation";
import { RouteSettlement } from "@/components/RouteSettlement";
import { DEMO_ORDERS, getDemoRouteById } from "@/lib/demo-data";
import { getRouteSettlement, isRouteDemo, requireRouteActor } from "@/lib/routes/server";

export default async function SettlementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isRouteDemo()) {
    const data = await getRouteSettlement(await requireRouteActor("admin"), id);
    if (!data) notFound();
    return <RouteSettlement key={id} {...data} />;
  }

  const route = getDemoRouteById(id);
  if (route.id !== id) notFound();
  const { digitalCents, expectedCashCents, openIncidents, ordersCount } = route;
  const events = DEMO_ORDERS.filter((order) => order.routeId === route.id && order.deliveryStatus === "delivered"
    && (order.paymentStatus === "codi_paid" || order.paymentStatus === "cash_recorded"));
  const summary = { digitalCents, expectedCashCents, openIncidents, events, orderCount: ordersCount, pendingCount: 0 };
  return <RouteSettlement key={id} route={route} summary={summary} receipt={null} preview driverName={route.driverName} />;
}
