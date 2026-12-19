import "server-only";

import { getSupabaseServiceClient } from "@/lib/supabase/server";
import type { ActorContext, OrderPaymentStatus } from "@/lib/payments/types";
import { listRoutes, storedCents } from "./server";
import type { RouteOrder } from "./types";

export interface CatalogProduct {
  id: string;
  name: string;
  unitPriceCents: number;
  active: boolean;
}

export interface DispatchOrder {
  id: string;
  code: string;
  routeId: string | null;
  customerLabel: string;
  addressLabel: string;
  totalCents: number;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: RouteOrder["deliveryStatus"];
}

export const ORDERS_PAGE_SIZE = 20;

function adminClient(actor: ActorContext) {
  if (actor.role !== "admin") throw new Error("DISPATCH_FORBIDDEN");
  return getSupabaseServiceClient();
}

export async function getAdminOrders(actor: ActorContext, page: number) {
  const db = adminClient(actor);
  const start = (page - 1) * ORDERS_PAGE_SIZE;
  const [orders, products, routes] = await Promise.all([
    db.from("orders").select("id,route_id,customer_label,address_label,total_cents,payment_status,delivery_status", { count: "exact" })
      .eq("business_id", actor.businessId).order("created_at", { ascending: false }).order("id")
      .range(start, start + ORDERS_PAGE_SIZE - 1),
    db.from("products").select("id,name,unit_price_cents,active").eq("business_id", actor.businessId)
      .order("active", { ascending: false }).order("name").order("id"),
    listRoutes(actor),
  ]);
  if ((orders.error && orders.status !== 416) || products.error) throw new Error("DISPATCH_UNAVAILABLE");
  return {
    count: orders.count ?? 0,
    orders: (orders.data ?? []).map((row): DispatchOrder => ({
      id: row.id, code: row.id.slice(-8).toUpperCase(),
      routeId: row.route_id, customerLabel: row.customer_label, addressLabel: row.address_label,
      totalCents: storedCents(row.total_cents), paymentStatus: row.payment_status, deliveryStatus: row.delivery_status,
    })),
    products: products.data.map((row): CatalogProduct => ({
      id: row.id, name: row.name, unitPriceCents: storedCents(row.unit_price_cents), active: row.active,
    })),
    routes,
  };
}

export async function getAdminRoutes(actor: ActorContext) {
  const db = adminClient(actor);
  const [routes, drivers] = await Promise.all([
    listRoutes(actor),
    db.from("memberships").select("user_id,display_name,active").eq("business_id", actor.businessId)
      .eq("role", "driver").order("display_name", { nullsFirst: false }).order("user_id"),
  ]);
  if (drivers.error) throw new Error("DRIVERS_UNAVAILABLE");
  return {
    routes,
    drivers: drivers.data.map((d) => ({
      id: d.user_id as string,
      name: d.display_name ?? `Repartidor ${d.user_id.slice(-6).toUpperCase()}`,
      active: d.active,
    })),
  };
}

export async function getAdminOverview(actor: ActorContext) {
  const db = adminClient(actor);
  const [summary, routes] = await Promise.all([
    db.rpc("rc_dispatch_overview", { p_business: actor.businessId }),
    listRoutes(actor),
  ]);
  if (summary.error || !summary.data) throw new Error("OVERVIEW_UNAVAILABLE");
  return {
    routes: routes.slice(0, 6),
    totalOrders: storedCents(summary.data.totalOrders),
    deliveredOrders: storedCents(summary.data.deliveredOrders),
    openIncidents: storedCents(summary.data.openIncidents),
    digitalCents: storedCents(summary.data.digitalCents),
    cashCents: storedCents(summary.data.cashCents),
  };
}

export async function getAdminIncidents(actor: ActorContext) {
  const { data, error } = await adminClient(actor).from("incidents")
    .select("id,order_id,code,status,created_at").eq("business_id", actor.businessId)
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("INCIDENTS_UNAVAILABLE");
  return data;
}
