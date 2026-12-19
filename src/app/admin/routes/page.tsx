import React from "react";
import Link from "next/link";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Money } from "@/components/Money";
import { RouteProgress } from "@/components/RouteProgress";
import { DEMO_ROUTES } from "@/lib/demo-data";
import { DispatchRoutes } from "@/components/admin/DispatchRoutes";
import { getAdminRoutes } from "@/lib/routes/admin";
import { isRouteDemo, requireRouteActor } from "@/lib/routes/server";

export default async function AdminRoutesPage() {
  if (!isRouteDemo()) {
    const data = await getAdminRoutes(await requireRouteActor("admin"));
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" });
    return <AdminShell title="Rutas de reparto" preview={false}>
      <DispatchRoutes {...data} today={today} />
    </AdminShell>;
  }

  return (
    <AdminShell
      title="Rutas de reparto"
      subtitle="Asignación por repartidor y seguimiento de conciliación diaria."
    >
      <div className="space-y-4">
        {DEMO_ROUTES.map((route) => (
          <div
            key={route.id}
            className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-bosque">{route.name}</h2>
                <p className="text-xs text-tinta/75">
                  Repartidor: <strong>{route.driverName}</strong> · Fecha: {route.serviceDate}
                </p>
              </div>
              <Link
                href={`/admin/settlements/${route.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bosque px-4 py-2 text-xs font-semibold text-niebla hover:bg-bosque/90"
              >
                <ClipboardCheck className="h-4 w-4 text-lima" aria-hidden="true" />
                <span>Cerrar y liquidar ruta</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div className="md:col-span-1">
                <RouteProgress completed={route.deliveredCount} total={route.ordersCount} />
              </div>
              <div className="rounded-xl bg-niebla p-3 text-xs">
                <span className="text-tinta/70">Digital confirmado (CoDi)</span>
                <Money cents={route.digitalCents} className="mt-1 block text-base text-bosque" />
              </div>
              <div className="rounded-xl bg-niebla p-3 text-xs">
                <span className="text-tinta/70">Efectivo esperado</span>
                <Money cents={route.expectedCashCents} className="mt-1 block text-base text-bosque" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
