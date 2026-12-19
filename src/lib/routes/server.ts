import "server-only";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth/session";
import { hasSupabaseServerConfig } from "@/lib/env";
import type { ActorContext } from "@/lib/payments/types";
import { getSupabaseServiceClient } from "@/lib/supabase/server";
import type { DeliveryRoute, RouteOrder, RouteReceipt, RouteSettlementSummary } from "./types";

export const routeIdSchema = z.string().uuid();

export function isRouteDemo() {
  const hasAnySupabaseSetting = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
  return !hasAnySupabaseSetting && process.env.NODE_ENV === "development";
}

export async function requireRouteActor(role?: ActorContext["role"]) {
  if (!hasSupabaseServerConfig()) redirect("/login");
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/login");
  if (role && actor.role !== role) redirect(actor.role === "admin" ? "/admin" : "/driver");
  return actor;
}

export function storedCents(value: unknown) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("INVALID_ROUTE_AMOUNT");
  return amount;
}

type RouteRow = { id: string; label: string | null; service_date: string; status: DeliveryRoute["status"]; driver_id: string };

function toRoute(row: RouteRow): DeliveryRoute & { driverId: string } {
  const date = new Date(row.service_date + "T12:00:00Z").toLocaleDateString("es-MX", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  return {
    id: row.id, name: row.label ?? `Ruta del ${date}`,
    serviceDate: row.service_date, status: row.status, driverId: row.driver_id,
  };
}

export async function listRoutes(actor: ActorContext) {
  let query = getSupabaseServiceClient().from("routes")
    .select("id, label, service_date, status, driver_id").eq("business_id", actor.businessId);
  if (actor.role === "driver") query = query.eq("driver_id", actor.userId).in("status", ["active", "closing", "closed"]);
  const { data, error } = await query.order("service_date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw new Error("ROUTES_UNAVAILABLE");
  return data.map(toRoute);
}

const orderColumns = "id, route_id, customer_label, address_label, total_cents, payment_status, delivery_status, is_demo_test, order_items(description_snapshot, quantity, unit_price_cents)";

type OrderRow = {
  id: string; route_id: string; customer_label: string; address_label: string; total_cents: number;
  payment_status: RouteOrder["paymentStatus"]; delivery_status: RouteOrder["deliveryStatus"]; is_demo_test: boolean;
  order_items: { description_snapshot: string; quantity: number; unit_price_cents: number }[];
};

function toOrder(row: OrderRow): RouteOrder {
  return {
    id: row.id, routeId: row.route_id, code: row.id.slice(-8).toUpperCase(),
    customerLabel: row.customer_label, addressLabel: row.address_label, totalCents: storedCents(row.total_cents),
    paymentStatus: row.payment_status, deliveryStatus: row.delivery_status, isDemoTest: row.is_demo_test,
    items: row.order_items.map((item) => ({
      productName: item.description_snapshot, quantity: item.quantity, unitPriceCents: storedCents(item.unit_price_cents),
    })),
  };
}

export async function getDriverOrders(actor: ActorContext, routeId: string) {
  if (actor.role !== "driver" || !routeIdSchema.safeParse(routeId).success) return [];
  const supabase = getSupabaseServiceClient();
  const query = supabase.from("orders").select(`${orderColumns}, routes!inner(driver_id)`)
    .eq("business_id", actor.businessId).eq("route_id", routeId).eq("routes.driver_id", actor.userId);
  const { data, error } = await query.order("created_at").order("id");
  if (error) throw new Error("ORDERS_UNAVAILABLE");
  return (data as unknown as OrderRow[]).map(toOrder);
}

export async function getDriverOrder(actor: ActorContext, id: string) {
  if (actor.role !== "driver" || !routeIdSchema.safeParse(id).success) return null;
  const { data, error } = await getSupabaseServiceClient().from("orders")
    .select(`${orderColumns}, routes!inner(driver_id, status)`)
    .eq("id", id).eq("business_id", actor.businessId).eq("routes.driver_id", actor.userId).maybeSingle();
  if (error) throw new Error("ORDER_UNAVAILABLE");
  if (!data) return null;
  const row = data as unknown as OrderRow & { routes: { status: DeliveryRoute["status"] } };
  return { order: toOrder(row), allowWrites: ["active", "closing"].includes(row.routes.status) };
}

const summarySchema = z.object({
  digitalCents: z.number().int().nonnegative().safe(),
  expectedCashCents: z.number().int().nonnegative().safe(),
  openIncidents: z.number().int().nonnegative().safe(),
  orderCount: z.number().int().nonnegative().safe(),
  pendingCount: z.number().int().nonnegative().safe(),
  events: z.array(z.object({
    id: z.string(), customerLabel: z.string(), paymentStatus: z.enum(["cash_recorded", "codi_paid"]),
    totalCents: z.number().int().positive().safe(),
  })),
});

export async function getRouteSettlement(actor: ActorContext, routeId: string): Promise<{
  route: DeliveryRoute; summary: RouteSettlementSummary; receipt: RouteReceipt | null;
} | null> {
  if (actor.role !== "admin" || !routeIdSchema.safeParse(routeId).success) return null;
  const supabase = getSupabaseServiceClient();
  const { data: route, error: routeError } = await supabase.from("routes")
    .select("id, label, service_date, status, driver_id").eq("business_id", actor.businessId).eq("id", routeId).maybeSingle();
  if (routeError) throw new Error("ROUTE_UNAVAILABLE");
  if (!route) return null;

  const [{ data, error }, { data: stored, error: receiptError }] = await Promise.all([
    supabase.rpc("rc_route_settlement_summary", { p_business_id: actor.businessId, p_route_id: routeId }),
    supabase.from("settlements").select("closed_at,expected_cash_cents,received_cash_cents,digital_cents")
      .eq("business_id", actor.businessId).eq("route_id", routeId).maybeSingle(),
  ]);
  if (error || receiptError) throw new Error("SETTLEMENT_UNAVAILABLE");
  return {
    route: toRoute(route), summary: summarySchema.parse(data),
    receipt: stored ? {
      closedAt: stored.closed_at, expectedCashCents: storedCents(stored.expected_cash_cents),
      receivedCashCents: storedCents(stored.received_cash_cents), digitalCents: storedCents(stored.digital_cents),
    } : null,
  };
}
