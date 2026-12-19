"use client";

import Link from "next/link";
import { CalendarDays, ClipboardCheck, Truck } from "lucide-react";
import { createDispatchRoute } from "@/lib/routes/admin-actions";
import type { DeliveryRoute } from "@/lib/routes/types";
import { DispatchNotice, dispatchField, useDispatchForm } from "./DispatchForm";

type Driver = { id: string; name: string; active: boolean };
type DispatchRoute = DeliveryRoute & { driverId: string };
const statuses = { draft: "Borrador", active: "En reparto", closing: "En liquidación", closed: "Cerrada" };

export function DispatchRoutes({ routes, drivers, today }: { routes: DispatchRoute[]; drivers: Driver[]; today: string }) {
  const { submit, busy, result } = useDispatchForm(createDispatchRoute, (form) => form.reset());
  const assignable = drivers.filter((driver) => driver.active);
  const names = new Map(drivers.map((driver) => [driver.id, driver.name]));
  return <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
    <section className="rounded-2xl border border-bosque/10 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold tracking-tight text-bosque">Nueva ruta</h2>
      {assignable.length === 0 ? (
        <p className="mt-3 text-sm text-tinta/80">Necesitas un repartidor activo en este negocio para crear una ruta.</p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <label className="block text-sm font-semibold text-bosque">Nombre de ruta
            <input name="label" className={dispatchField} placeholder="Ruta Norte" required maxLength={100} />
          </label>
          <label className="block text-sm font-semibold text-bosque">Fecha de reparto
            <input name="date" type="date" className={dispatchField} required defaultValue={today} />
          </label>
          <div>
            <label className="block text-sm font-semibold text-bosque" htmlFor="dispatch-driver">Repartidor</label>
            <select id="dispatch-driver" name="driverId" className={dispatchField} defaultValue="" required>
              <option disabled value="">Selecciona un repartidor</option>
              {assignable.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
            </select>
          </div>
          <DispatchNotice result={result} />
          <button className="rc-primary-action w-full" disabled={busy}>
            <Truck className="h-5 w-5" aria-hidden="true" /> {busy ? "Guardando…" : "Crear ruta"}
          </button>
        </form>
      )}
    </section>

    <section aria-labelledby="dispatch-route-list">
      <h2 id="dispatch-route-list" className="mb-3 text-xl font-bold tracking-tight text-bosque">Rutas del negocio</h2>
      {routes.length === 0 && <p className="rounded-2xl bg-white p-5 text-sm text-tinta/80">Todavía no hay rutas.</p>}
      <ul className="space-y-3">
        {routes.map((route) => <li key={route.id} className="rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-bosque">{route.name}</h3>
              <p className="mt-1 text-sm text-tinta/80">{names.get(route.driverId) ?? "Repartidor asignado"}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-tinta/80">
                <CalendarDays className="h-4 w-4" aria-hidden="true" /> {route.serviceDate}
              </p>
            </div>
            <span className="rounded-full bg-niebla px-3 py-1 text-xs font-semibold text-bosque">{statuses[route.status]}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/admin/settlements/${route.id}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-bosque/20 px-3 text-sm font-semibold text-bosque hover:bg-niebla">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> {route.status === "closed" ? "Ver cierre" : "Ver liquidación"}
            </Link>
            {route.status === "active" && <Link href="/admin/orders" className="inline-flex min-h-[44px] items-center px-3 text-sm font-semibold text-bosque underline underline-offset-4">Gestionar pedidos</Link>}
          </div>
        </li>)}
      </ul>
    </section>
  </div>;
}
