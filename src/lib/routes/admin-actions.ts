"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth/session";
import { hasSupabaseServerConfig } from "@/lib/env";
import { parseMxnInput } from "@/lib/money";
import { getSupabaseServiceClient } from "@/lib/supabase/server";
import { routeIdSchema } from "./server";

const messages: Record<string, string | undefined> = {
  DISPATCH_FORBIDDEN: "Solo una cuenta de administración puede hacer este cambio.",
  INVALID_PRODUCT: "Revisa el nombre y el precio del producto.",
  INVALID_DISPATCH_ROUTE: "Revisa los datos de la ruta.",
  INVALID_ORDER: "Revisa los datos y las partidas del pedido.",
  INVALID_ORDER_TOTAL: "El pedido debe tener un importe válido mayor a cero.",
  PRODUCT_UNAVAILABLE: "El producto ya no está disponible. Actualiza el catálogo.",
  DRIVER_UNAVAILABLE: "Selecciona un repartidor activo de tu negocio.",
  ROUTE_NOT_FOUND: "La ruta no está disponible.",
  ROUTE_NOT_OPEN: "Selecciona una ruta activa.",
  ORDER_NOT_FOUND: "El pedido no está disponible.",
  ORDER_CHANGED: "La asignación cambió. Actualiza la página y vuelve a revisar.",
  ORDER_NOT_ASSIGNABLE: "Solo se pueden reasignar pedidos sin cobrar y pendientes de entrega.",
};

type ActionResult = { ok: boolean; message: string };

async function runDispatch(
  rpc: string, params: Record<string, unknown>, success: string, paths: string[],
): Promise<ActionResult> {
  const actor = hasSupabaseServerConfig() ? await getAuthenticatedActor() : null;
  if (actor?.role !== "admin") return { ok: false, message: messages.DISPATCH_FORBIDDEN! };

  const { data, error } = await getSupabaseServiceClient().rpc(rpc, {
    ...params, p_actor: actor.userId, p_business: actor.businessId,
  });
  if (error || !routeIdSchema.safeParse(data).success) {
    return { ok: false, message: messages[error?.message ?? ""] ?? "No se pudo verificar el guardado. Intenta de nuevo." };
  }

  for (const path of paths) revalidatePath(path);
  return { ok: true, message: success };
}

export async function saveDispatchProduct(form: FormData): Promise<ActionResult> {
  const cents = parseMxnInput(String(form.get("price") ?? ""));
  const formData = z.object({
    id: routeIdSchema, name: z.string().trim().min(1).max(120),
    active: z.enum(["yes", "no"]), create: z.boolean(),
  }).safeParse({
    id: form.get("productId") || form.get("requestId"), name: form.get("name"),
    active: form.get("active") ?? "yes", create: !form.get("productId"),
  });
  if (!formData.success || cents === null) return { ok: false, message: messages.INVALID_PRODUCT! };
  const { id, name, active, create } = formData.data;
  return runDispatch("rc_save_dispatch_product", {
    p_product: id, p_name: name, p_unit_cents: cents, p_active: active === "yes", p_create: create,
  }, create ? "Producto agregado al catálogo." : "Producto actualizado.", ["/admin/orders"]);
}

export async function createDispatchRoute(form: FormData): Promise<ActionResult> {
  const formData = z.object({
    id: routeIdSchema, driverId: routeIdSchema, date: z.string().date(), label: z.string().trim().min(1).max(100),
  }).safeParse({
    id: form.get("requestId"), driverId: form.get("driverId"), date: form.get("date"), label: form.get("label"),
  });
  if (!formData.success) return { ok: false, message: messages.INVALID_DISPATCH_ROUTE! };
  const { id, driverId, date, label } = formData.data;
  return runDispatch("rc_create_dispatch_route", {
    p_route: id, p_driver: driverId, p_date: date, p_label: label,
  }, "Ruta creada y asignada al repartidor.", ["/admin", "/admin/routes", "/admin/orders", "/driver"]);
}

const lineSchema = z.object({ productId: routeIdSchema, quantity: z.coerce.number().int().min(1).max(99) });

export async function createDispatchOrder(form: FormData): Promise<ActionResult> {
  const products = form.getAll("productId");
  const amounts = form.getAll("quantity");
  const formData = z.object({
    id: routeIdSchema, routeId: routeIdSchema.nullable(),
    customer: z.string().trim().min(1).max(120), address: z.string().trim().min(1).max(240),
    lines: z.array(lineSchema).min(1).max(20),
  }).safeParse({
    id: form.get("requestId"), routeId: form.get("routeId") || null,
    customer: form.get("customer"), address: form.get("address"),
    lines: products.map((productId, index) => ({ productId, quantity: amounts[index] })),
  });
  if (!formData.success || products.length !== amounts.length) return { ok: false, message: messages.INVALID_ORDER! };
  const { id, routeId, customer, address, lines } = formData.data;
  return runDispatch("rc_create_dispatch_order", {
    p_order: id, p_customer: customer, p_address: address, p_route: routeId, p_lines: lines,
  }, `Pedido ${id.slice(-8).toUpperCase()} guardado.`, ["/admin", "/admin/orders", "/admin/routes", "/driver"]);
}

export async function assignDispatchOrder(form: FormData): Promise<ActionResult> {
  const formData = z.object({ orderId: routeIdSchema, routeId: routeIdSchema }).safeParse({
    orderId: form.get("orderId"), routeId: form.get("routeId"),
  });
  if (!formData.success) return { ok: false, message: "Selecciona una ruta activa." };
  return runDispatch("rc_assign_dispatch_order", {
    p_order: formData.data.orderId, p_route: formData.data.routeId,
  }, "Asignación actualizada.", ["/admin/orders", "/admin/routes", "/driver"]);
}
