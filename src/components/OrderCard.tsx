import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  QrCode,
} from "lucide-react";
import { Money } from "@/components/Money";
import type { RouteOrder } from "@/lib/routes/types";

function PaymentBadge({ status }: { status: RouteOrder["paymentStatus"] }) {
  switch (status) {
    case "codi_paid":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-esmeralda bg-esmeralda/15 px-2.5 py-0.5 text-[11px] font-semibold text-bosque">
          <QrCode className="h-3 w-3 text-esmeralda" aria-hidden="true" />
          CoDi confirmado
        </span>
      );
    case "cash_recorded":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-bosque/25 bg-niebla px-2.5 py-0.5 text-[11px] font-semibold text-bosque">
          <Banknote className="h-3 w-3 text-bosque" aria-hidden="true" />
          Efectivo registrado
        </span>
      );
    case "review":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-peligro/40 bg-peligro/10 px-2.5 py-0.5 text-[11px] font-semibold text-peligro">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          En revisión
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {status === "awaiting" ? "Esperando pago" : "Por cobrar"}
        </span>
      );
  }
}

function DeliveryBadge({ status }: { status: RouteOrder["deliveryStatus"] }) {
  if (status === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-esmeralda">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Entregado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-tinta/70">
      <Package className="h-3.5 w-3.5" aria-hidden="true" />
      {{ in_transit: "En camino", assigned: "Pendiente", failed: "Fallida", cancelled: "Cancelada" }[status]}
    </span>
  );
}

export function OrderCard({ order }: { order: RouteOrder }) {
  const totalItems = order.items.reduce((acc, it) => acc + it.quantity, 0);

  return (
    <Link
      href={`/driver/orders/${order.id}`}
      className="block rounded-card border border-bosque/15 bg-white p-4 shadow-sm transition-colors hover:border-esmeralda motion-reduce:transition-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-bosque/70">{order.code}</span>
            {order.isDemoTest && (
              <span className="rounded bg-bosque px-1.5 py-0.5 text-[10px] font-bold uppercase text-lima">
                G1 · $0.01
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate font-display text-base font-bold text-bosque">
            {order.customerLabel}
          </h3>
        </div>
        <Money cents={order.totalCents} className="shrink-0 text-base text-bosque" />
      </div>

      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-tinta/80">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-esmeralda" aria-hidden="true" />
        <span>{order.addressLabel}</span>
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-bosque/10 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <PaymentBadge status={order.paymentStatus} />
          <DeliveryBadge status={order.deliveryStatus} />
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-bosque">
          <span>{totalItems} pza(s)</span>
          <ChevronRight className="h-4 w-4 text-esmeralda" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
