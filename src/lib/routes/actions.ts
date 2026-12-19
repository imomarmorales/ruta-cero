"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth/session";
import { hasSupabaseServerConfig } from "@/lib/env";
import { getSupabaseServiceClient } from "@/lib/supabase/server";
import { routeIdSchema } from "./server";

const messages: Record<string, string | undefined> = {
  ROUTE_FORBIDDEN: "Tu cuenta no tiene permiso para esta operación.",
  ORDER_NOT_FOUND: "El pedido ya no está asignado a tu ruta.",
  ROUTE_NOT_FOUND: "La ruta ya no está disponible.",
  ROUTE_NOT_OPEN: "La ruta no está abierta para esta operación.",
  ROUTE_ALREADY_CLOSED: "La ruta ya se cerró. Actualiza para consultar el recibo.",
  DELIVERY_NOT_PENDING: "El pedido ya no está pendiente de entrega.",
  CASH_NOT_ALLOWED: "Revisa el estado del cobro antes de registrar efectivo.",
  PAYMENT_REQUIRED: "Registra o confirma el pago antes de marcar la entrega.",
  ROUTE_HAS_INCIDENTS: "Resuelve las incidencias abiertas antes de cerrar.",
  ROUTE_HAS_PENDING_ORDERS: "Revisa los pedidos y cobros pendientes antes de cerrar.",
  CASH_DIFFERENCE: "El efectivo recibido no coincide con el esperado en Supabase.",
};

const orderActionSchema = z.enum(["record_cash", "deliver"]);
const savedOrderSchema = z.object({
  paymentStatus: z.enum(["unpaid", "awaiting", "codi_paid", "cash_recorded", "review"]),
  deliveryStatus: z.enum(["assigned", "in_transit", "delivered", "failed", "cancelled"]),
});

export async function saveDriverOrder(orderId: string, action: z.infer<typeof orderActionSchema>) {
  if (!routeIdSchema.safeParse(orderId).success || !orderActionSchema.safeParse(action).success) {
    return { error: "El pedido o la operación no son válidos." };
  }
  const actor = hasSupabaseServerConfig() ? await getAuthenticatedActor() : null;
  if (actor?.role !== "driver") return { error: "Inicia sesión con la cuenta del repartidor asignado." };
  const { data, error } = await getSupabaseServiceClient().rpc("rc_driver_order_action", {
    p_business_id: actor.businessId, p_actor_id: actor.userId, p_order_id: orderId, p_action: action,
  });
  if (error) return { error: messages[error.message] ?? "No se pudo guardar el pedido. Intenta de nuevo." };
  const saved = savedOrderSchema.safeParse(data);
  if (!saved.success) return { error: "No se pudo verificar el pedido guardado. Actualiza la página." };
  revalidatePath("/driver");
  revalidatePath(`/driver/orders/${orderId}`);
  return { saved: saved.data };
}

export async function saveRouteSettlement(routeId: string, receivedCents: number) {
  if (!routeIdSchema.safeParse(routeId).success || !Number.isSafeInteger(receivedCents) || receivedCents < 0) {
    return { error: "Revisa el importe de efectivo recibido." };
  }
  const actor = hasSupabaseServerConfig() ? await getAuthenticatedActor() : null;
  if (actor?.role !== "admin") return { error: "Inicia sesión con una cuenta de administración." };
  const { data, error } = await getSupabaseServiceClient().rpc("rc_close_route", {
    p_business_id: actor.businessId, p_actor_id: actor.userId, p_route_id: routeId, p_received_cash_cents: receivedCents,
  });
  if (error) return { error: messages[error.message] ?? "No se pudo guardar el cierre. Intenta de nuevo." };
  const receipt = z.object({ closedAt: z.string().min(1) }).safeParse(data);
  if (!receipt.success) return { error: "No se pudo verificar el cierre guardado. Actualiza la página." };
  revalidatePath("/admin/routes");
  revalidatePath(`/admin/settlements/${routeId}`);
  return { closedAt: receipt.data.closedAt };
}
