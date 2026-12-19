import React from "react";
import { isRouteDemo, requireRouteActor } from "@/lib/routes/server";
import { getAdminOverview } from "@/lib/routes/admin";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Package,
  QrCode,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Money } from "@/components/Money";
import { RouteProgress } from "@/components/RouteProgress";
import { DEMO_INCIDENTS, DEMO_ROUTES } from "@/lib/demo-data";

export default async function AdminDashboardPage() {
  if (!isRouteDemo()) {
    const data = await getAdminOverview(await requireRouteActor("admin"));
    return <AdminShell title="Resumen de operación" preview={false}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "CoDi confirmado", icon: QrCode, value: <Money cents={data.digitalCents} /> },
          { label: "Efectivo por liquidar", icon: Banknote, value: <Money cents={data.cashCents} /> },
          { label: "Entregas completadas", icon: CheckCircle2, value: `${data.deliveredOrders} / ${data.totalOrders}` },
          { label: "Incidencias abiertas", icon: AlertTriangle, value: data.openIncidents },
        ].map(({ label, icon: Icon, value }) => <div key={label} className="rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm">
          <p className="flex justify-between gap-2 text-sm font-medium text-tinta/80">{label}<Icon className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" /></p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-bosque">{value}</p>
        </div>)}
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/admin/orders" className="rc-primary-action text-sm"><Package className="h-4 w-4" aria-hidden="true" />Abrir pedidos y catálogo</Link>
        <Link href="/admin/routes" className="inline-flex min-h-[44px] items-center rounded-xl border border-bosque/20 px-4 text-sm font-semibold text-bosque">Gestionar rutas</Link>
      </div>
      <section className="mt-7" aria-labelledby="recent-routes">
        <h2 id="recent-routes" className="text-xl font-bold text-bosque">Rutas recientes</h2>
        {data.routes.length === 0 && <p className="mt-3 text-sm text-tinta/80">Todavía no hay rutas creadas.</p>}
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {data.routes.map((route) => <li key={route.id}>
            <Link href={`/admin/settlements/${route.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-bosque/10 bg-white p-4 text-sm">
              <span><strong className="block text-bosque">{route.name}</strong><span className="text-tinta/75">{route.serviceDate}</span></span>
              <ArrowRight className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            </Link>
          </li>)}
        </ul>
      </section>
    </AdminShell>;
  }
  const totalDigital = DEMO_ROUTES.reduce((s, r) => s + r.digitalCents, 0);
  const totalCash = DEMO_ROUTES.reduce((s, r) => s + r.expectedCashCents, 0);
  const totalDelivered = DEMO_ROUTES.reduce((s, r) => s + r.deliveredCount, 0);
  const totalOrders = DEMO_ROUTES.reduce((s, r) => s + r.ordersCount, 0);
  const openIncidents = DEMO_INCIDENTS.filter((i) => i.status === "open").length;

  return (
    <AdminShell
      title="Resumen de jornada"
      subtitle="Vista consolidada por negocio · Zona horaria America/Mexico_City"
    >
      {/* 4 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-tinta/70">
            <span>Digital verificado (CoDi)</span>
            <QrCode className="h-4 w-4 text-esmeralda" aria-hidden="true" />
          </div>
          <Money cents={totalDigital} className="mt-2 block text-2xl text-bosque" />
          <p className="mt-1 text-xs text-esmeralda">100% conciliado por webhook</p>
        </div>

        <div className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-tinta/70">
            <span>Efectivo por liquidar</span>
            <Banknote className="h-4 w-4 text-bosque" aria-hidden="true" />
          </div>
          <Money cents={totalCash} className="mt-2 block text-2xl text-bosque" />
          <p className="mt-1 text-xs text-tinta/70">Pendiente de conteo al cierre</p>
        </div>

        <div className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-tinta/70">
            <span>Entregas completadas</span>
            <CheckCircle2 className="h-4 w-4 text-esmeralda" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-bosque">
            {totalDelivered} / {totalOrders}
          </p>
          <p className="mt-1 text-xs text-tinta/70">En 2 rutas activas hoy</p>
        </div>

        <div className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-tinta/70">
            <span>Incidencias abiertas</span>
            <AlertTriangle className="h-4 w-4 text-peligro" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-peligro">
            {openIncidents}
          </p>
          <Link href="/admin/incidents" className="mt-1 inline-block text-xs font-semibold text-bosque underline">
            Revisar antes de cierre
          </Link>
        </div>
      </section>

      {/* Lista de rutas del día */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-bosque">Rutas de hoy</h2>
          <Link
            href="/admin/orders"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bosque px-4 py-2 text-xs font-semibold text-niebla hover:bg-bosque/90"
          >
            <Package className="h-4 w-4 text-lima" aria-hidden="true" />
            <span>Crear nuevo pedido</span>
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {DEMO_ROUTES.map((route) => (
            <div
              key={route.id}
              className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-bosque">{route.name}</h3>
                  <p className="text-xs text-tinta/75">Repartidor: {route.driverName}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    route.status === "closing"
                      ? "bg-amber-100 text-amber-950"
                      : "bg-esmeralda/15 text-bosque"
                  }`}
                >
                  {route.status === "closing" ? "Lista para cierre" : "En reparto"}
                </span>
              </div>

              <div className="mt-4">
                <RouteProgress completed={route.deliveredCount} total={route.ordersCount} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-niebla p-3 text-xs">
                <div>
                  <p className="text-tinta/70">CoDi confirmado</p>
                  <Money cents={route.digitalCents} className="mt-0.5 block text-sm text-bosque" />
                </div>
                <div>
                  <p className="text-tinta/70">Efectivo esperado</p>
                  <Money cents={route.expectedCashCents} className="mt-0.5 block text-sm text-bosque" />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-bosque/10 pt-3">
                <span className="text-xs text-tinta/70">
                  {route.openIncidents > 0
                    ? `${route.openIncidents} incidencia abierta`
                    : "Sin incidencias"}
                </span>
                <Link
                  href={`/admin/settlements/${route.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-bosque hover:text-esmeralda"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Ir a liquidación</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
