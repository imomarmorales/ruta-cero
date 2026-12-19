"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  MapPin,
  PackageCheck,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { Money } from "@/components/Money";
import { useDriverDemoOrders } from "@/components/DriverDemoOrders";
import { saveDriverOrder } from "@/lib/routes/actions";
import type { RouteOrder } from "@/lib/routes/types";

export function DriverOrderDetail({ initialOrder, preview = true, allowWrites = true }: {
  initialOrder: RouteOrder;
  preview?: boolean;
  allowWrites?: boolean;
}) {
  const { orders, updateOrderStatus } = useDriverDemoOrders();
  const [saved, setSaved] = useState<Pick<RouteOrder, "paymentStatus" | "deliveryStatus">>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { paymentStatus, deliveryStatus } = preview
    ? orders.find((order) => order.id === initialOrder.id) ?? initialOrder
    : saved ?? initialOrder;
  const [showCashConfirm, setShowCashConfirm] = useState(false);

  const isPaid = paymentStatus === "codi_paid" || paymentStatus === "cash_recorded";
  const isDelivered = deliveryStatus === "delivered";
  const canUpdate = allowWrites && (deliveryStatus === "assigned" || deliveryStatus === "in_transit");

  async function handleWrite(action: "record_cash" | "deliver") {
    if (!canUpdate || busy || (action === "deliver" ? !isPaid : paymentStatus !== "unpaid")) return;
    if (preview) {
      updateOrderStatus(initialOrder.id, action === "deliver"
        ? { deliveryStatus: "delivered" } : { paymentStatus: "cash_recorded" });
      setShowCashConfirm(false);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const result = await saveDriverOrder(initialOrder.id, action);
      if (result.saved) {
        setSaved(result.saved);
        setShowCashConfirm(false);
      } else {
        setError(result.error);
      }
    } catch {
      setError("No se pudo comprobar el guardado. Reintenta o recarga el pedido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link
        href={preview ? "/driver" : `/driver?ruta=${initialOrder.routeId}`}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-bosque"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Volver a mi ruta</span>
      </Link>
      {error && <p role="alert" className="rounded-xl bg-peligro/10 p-3 text-sm font-medium text-peligro">{error}</p>}

      {/* Cabecera del pedido */}
      <section className="rounded-card border border-bosque/15 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="font-mono text-xs font-bold text-bosque/70">{initialOrder.code}</span>
            <h1 className="mt-0.5 font-display text-xl font-bold text-bosque">
              {initialOrder.customerLabel}
            </h1>
          </div>
          <Money cents={initialOrder.totalCents} className="shrink-0 whitespace-nowrap text-xl text-bosque" />
        </div>

        <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-tinta/85">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
          <span>{initialOrder.addressLabel}</span>
        </p>

        {initialOrder.notes && (
          <p className="mt-2.5 rounded-lg bg-niebla p-2.5 text-xs text-tinta/80">
            <strong>Nota:</strong> {initialOrder.notes}
          </p>
        )}

        {/* Partidas */}
        <div className="mt-4 border-t border-bosque/10 pt-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-tinta/70">
            Partidas del pedido
          </h2>
          <ul className="mt-2 space-y-2">
            {initialOrder.items.map((item, idx) => (
              <li key={idx} className="flex items-center justify-between text-sm">
                <span className="text-tinta">
                  <strong className="font-mono text-bosque">{item.quantity}×</strong>{" "}
                  {item.productName}
                </span>
                <Money cents={item.quantity * item.unitPriceCents} className="text-sm text-bosque" />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-bosque/10 pt-2.5">
            <span className="text-xs font-semibold text-tinta/80">Total inmutable</span>
            <Money cents={initialOrder.totalCents} className="text-base text-bosque" />
          </div>
        </div>
      </section>

      {/* Paso 1: Cobro (CoDi o Efectivo) */}
      <section className="rounded-card border border-bosque/15 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-bosque">1. Cobro del pedido</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              paymentStatus === "codi_paid"
                ? "bg-esmeralda/15 text-bosque"
                : paymentStatus === "cash_recorded"
                ? "bg-niebla text-bosque border border-bosque/20"
                : "bg-amber-50 text-amber-950 border border-amber-300"
            }`}
          >
            {paymentStatus === "codi_paid" && "CoDi confirmado"}
            {paymentStatus === "cash_recorded" && "Efectivo registrado"}
            {paymentStatus !== "codi_paid" && paymentStatus !== "cash_recorded" && "Pendiente"}
          </span>
        </div>

        {!isPaid && canUpdate && paymentStatus !== "review" ? (
          <div className="mt-3 space-y-2.5">
            <Link
              href={`/driver/orders/${initialOrder.id}/collect`}
              className="rc-primary-action w-full"
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              <span>Cobrar con CoDi</span>
            </Link>

            {paymentStatus === "unpaid" && (!showCashConfirm ? (
              <button
                type="button"
                onClick={() => setShowCashConfirm(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-bosque/25 bg-white px-4 py-3 text-sm font-semibold text-bosque hover:bg-niebla"
              >
                <Banknote className="h-5 w-5 text-esmeralda" aria-hidden="true" />
                <span>Registrar cobro en efectivo</span>
              </button>
            ) : (
              <div className="rounded-xl border border-bosque/20 bg-niebla p-3.5">
                <p className="text-xs font-semibold text-bosque">
                  Confirmar efectivo recibido: <Money cents={initialOrder.totalCents} />
                </p>
                <p className="mt-1 text-[11px] text-tinta/80">
                  Este monto se sumará a tu efectivo por liquidar al cierre de ruta. Bloquea cobro
                  duplicado.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCashConfirm(false)}
                    className="min-h-[44px] rounded-lg border border-bosque/20 bg-white text-xs font-semibold text-tinta"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleWrite("record_cash")}
                    disabled={busy}
                    className="rc-primary-action px-2 text-xs"
                  >
                    Confirmar efectivo
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : isPaid ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-esmeralda/10 p-3 text-xs font-medium text-bosque">
            <ShieldCheck className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            <span>
              {paymentStatus === "codi_paid"
                ? "Pago CoDi verificado por servidor. Doble cobro bloqueado."
                : "Efectivo registrado en ruta. Pendiente de entregar al cierre."}
            </span>
          </div>
        ) : null}
      </section>

      {/* Paso 2: Confirmación de entrega física (SIEMPRE separado del cobro) */}
      <section className="rounded-card border border-bosque/15 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-bosque">2. Entrega física</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              isDelivered ? "bg-esmeralda/15 text-bosque" : "bg-niebla text-tinta/75"
            }`}
          >
            {isDelivered ? "Entregado" : "Pendiente"}
          </span>
        </div>

        <p className="mt-1.5 text-xs text-tinta/75">
          Confirmar el pago nunca marca el pedido como entregado automáticamente. Confirma cuando
          hayas entregado los garrafones al cliente.
        </p>

        {!isDelivered ? (
          <button
            type="button"
            disabled={!isPaid || !canUpdate || busy}
            onClick={() => void handleWrite("deliver")}
            className="rc-primary-action mt-3 w-full"
          >
            <PackageCheck className="h-5 w-5" aria-hidden="true" />
            <span>{busy ? "Guardando…" : !canUpdate ? "Entrega no disponible" : isPaid ? "Marcar entrega" : "Registra pago antes de entregar"}</span>
          </button>
        ) : (
          <div role="status" className="mt-3 flex items-center gap-2 rounded-xl bg-esmeralda/10 p-3 text-xs font-semibold text-bosque">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            <span>{preview ? "Entrega registrada en esta demostración." : "Entrega registrada."}</span>
          </div>
        )}
      </section>
    </div>
  );
}
