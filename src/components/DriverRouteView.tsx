"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Banknote, Check, MapPin, Package, QrCode } from "lucide-react";
import { useDriverDemoOrders } from "@/components/DriverDemoOrders";
import { DriverShell } from "@/components/DriverShell";
import { Money } from "@/components/Money";
import { OrderCard } from "@/components/OrderCard";
import { DEMO_ROUTES } from "@/lib/demo-data";
import type { DeliveryRoute, RouteOrder } from "@/lib/routes/types";

function DeliveryProgress({ completed, total, initialCompleted }: {
  completed: number;
  total: number;
  initialCompleted: number;
}) {
  const showStops = total > 1 && total <= 8;
  const progress = showStops ? Math.max(0, (completed - 1) / (total - 1)) : completed / total;
  const initialProgress = showStops
    ? Math.max(0, (initialCompleted - 1) / (total - 1))
    : initialCompleted / total;
  const inset = showStops ? `${50 / total}%` : 0;

  return (
    <div
      role="progressbar"
      aria-label="Entregas completadas"
      aria-valuenow={completed}
      aria-valuemin={0}
      aria-valuemax={total}
      className="relative mt-5"
    >
      <div className={showStops ? "absolute top-[14px]" : "relative"} style={{ left: inset, right: inset }}>
        <div className="h-1 overflow-hidden rounded-full bg-white/30">
          <div
            className={`h-full origin-left rounded-full bg-lima ${progress > initialProgress ? "motion-safe:animate-[rc-route-progress_420ms_ease-out_both]" : ""}`}
            style={{
              width: `${progress * 100}%`,
              "--rc-previous-progress": progress > 0 ? initialProgress / progress : 0,
            } as CSSProperties}
          />
        </div>
      </div>
      {showStops && (
        <ol aria-hidden="true" className="relative flex">
          {Array.from({ length: total }, (_, index) => (
            <li key={index} className="flex flex-1 flex-col items-center gap-1.5 text-xs font-semibold">
              <span className={`grid h-8 w-8 place-items-center rounded-full border-2 ${index < completed ? "border-lima bg-lima text-bosque" : "border-[#9DB8AD] bg-[#20443C] text-white"}`}>
                {index < completed && <Check className="h-4 w-4" strokeWidth={3} />}
              </span>
              {index + 1}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const PAYMENT_LABELS = {
  unpaid: "Por cobrar",
  awaiting: "Esperando pago",
  codi_paid: "Pago confirmado",
  cash_recorded: "Efectivo registrado",
  review: "Pago en revisión",
};

export function DriverDemoRouteView() {
  const { orders } = useDriverDemoOrders();
  const route = DEMO_ROUTES[0];
  return <DriverRouteView
    route={route}
    orders={orders.filter((order) => order.routeId === route.id)}
    preview
    driverName={route.driverName}
    initialCompleted={route.deliveredCount}
  />;
}

export function DriverRouteView({ route, orders, choices = [], preview = false, driverName, initialCompleted }: {
  route: DeliveryRoute;
  orders: RouteOrder[];
  choices?: DeliveryRoute[];
  preview?: boolean;
  driverName?: string;
  initialCompleted?: number;
}) {
  const nextOrder = orders.find((order) =>
    !order.isDemoTest && (order.deliveryStatus === "assigned" || order.deliveryStatus === "in_transit")
  );
  const completedCount = orders.filter((order) => order.deliveryStatus === "delivered").length;
  const codiCents = orders.reduce((sum, order) => sum + (order.paymentStatus === "codi_paid" ? order.totalCents : 0), 0);
  const cashCents = orders.reduce((sum, order) => sum + (order.paymentStatus === "cash_recorded" ? order.totalCents : 0), 0);
  const canCollect = nextOrder?.paymentStatus === "unpaid" || nextOrder?.paymentStatus === "awaiting";

  return (
    <DriverShell preview={preview}>
      {choices.length > 1 && (
        <nav aria-label="Rutas asignadas" className="mb-4 flex flex-wrap gap-2">
          {choices.map((choice) => (
            <Link key={choice.id} href={`/driver?ruta=${choice.id}`}
              aria-current={choice.id === route.id ? "page" : undefined}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-bosque/15 bg-white px-3 text-sm font-semibold text-bosque aria-[current=page]:bg-lima">
              {choice.name} · {choice.id.slice(-4).toUpperCase()}
            </Link>
          ))}
        </nav>
      )}
      <section className="rc-route-surface rounded-2xl px-5 pb-6 pt-5 text-niebla">
        <p className="text-sm text-niebla/85">{driverName ? `Hola, ${driverName.split(" ")[0]}` : route.status === "closed" ? "Ruta cerrada" : "Mi ruta"}</p>
        <h1 className="mt-2 font-display text-[clamp(1.9rem,8vw,2.8rem)] font-bold leading-none tracking-tight text-white">
          {route.name.split(" — ")[0]}
        </h1>
        <p className="mt-2.5 text-base text-niebla" aria-live="polite">
          <strong className="text-lima">{completedCount} de {orders.length}</strong> entregas
        </p>
        {orders.length > 0 && (
          <DeliveryProgress completed={completedCount} total={orders.length} initialCompleted={initialCompleted ?? Math.max(0, completedCount - 1)} />
        )}
      </section>

      {nextOrder ? (
        <section className="mt-4 rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="flex items-center gap-2.5 text-sm font-bold text-bosque">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-esmeralda/10">
              <Package className="h-5 w-5" aria-hidden="true" />
            </span>
            Siguiente entrega
          </h2>
          <h3 className="mt-3 text-xl font-bold leading-tight tracking-tight text-bosque">{nextOrder.customerLabel}</h3>
          <p className="mt-2 flex items-start gap-1.5 text-sm text-tinta/80">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            {nextOrder.addressLabel}
          </p>
          <div className="my-4 flex flex-wrap items-center justify-between gap-2 border-y border-bosque/10 py-3">
            <span className="text-sm font-medium text-tinta/80">{PAYMENT_LABELS[nextOrder.paymentStatus]}</span>
            <Money cents={nextOrder.totalCents} showCurrency={false} className="whitespace-nowrap text-2xl leading-tight tracking-tight text-bosque" />
          </div>
          {canCollect && (
            <Link href={`/driver/orders/${nextOrder.id}/collect`} className="rc-primary-action w-full">
              <QrCode className="h-5 w-5" aria-hidden="true" />
              {nextOrder.paymentStatus === "awaiting" ? "Ver cobro CoDi" : "Cobrar con CoDi"}
            </Link>
          )}
          <Link
            href={`/driver/orders/${nextOrder.id}`}
            className={canCollect ? "mt-1 flex min-h-[44px] items-center justify-center gap-2 text-sm font-semibold text-bosque underline-offset-4 hover:underline" : "rc-primary-action w-full"}
          >
            Ver pedido
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <p className="mt-4 rounded-2xl bg-white p-4 text-sm font-semibold text-bosque">Sin entregas pendientes en esta ruta.</p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-bosque/10 bg-white p-4 text-sm text-bosque">
        <div>
          <dt className="flex items-center gap-1.5">
            <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" /> CoDi confirmado
          </dt>
          <dd className="mt-1"><Money cents={codiCents} /></dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5">
            <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" /> Efectivo en mano
          </dt>
          <dd className="mt-1"><Money cents={cashCents} /></dd>
        </div>
      </dl>

      <section className="mt-6">
        <h2 className="mb-3 font-display text-lg font-bold text-bosque">{nextOrder ? "Otros pedidos de la ruta" : "Pedidos de la ruta"}</h2>
        <ul className="space-y-3">
          {orders.filter((order) => order.id !== nextOrder?.id).map((order) => (
            <li key={order.id}><OrderCard order={order} /></li>
          ))}
        </ul>
      </section>
    </DriverShell>
  );
}
