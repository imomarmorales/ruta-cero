import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Money } from "@/components/Money";
import { DEMO_INCIDENTS } from "@/lib/demo-data";
import { getAdminIncidents } from "@/lib/routes/admin";
import { isRouteDemo, requireRouteActor } from "@/lib/routes/server";

export default async function AdminIncidentsPage() {
  if (!isRouteDemo()) {
    const rows = await getAdminIncidents(await requireRouteActor("admin"));
    const titles: Record<string, string> = {
      overpayment_second_tx: "Segundo pago para el mismo QR",
      late_payment: "Pago posterior al vencimiento",
      route_already_closed: "Pago después del cierre de ruta",
      amount_mismatch: "Importe diferente al pedido",
      api_key_mismatch: "Clave de cobro diferente",
      order_cancelled: "Pago de un pedido cancelado",
      cash_already_recorded: "CoDi en un pedido ya cobrado en efectivo",
      failed_delivery_paid: "Entrega fallida con pago registrado",
    };
    return <AdminShell title="Incidencias" preview={false}>
      {rows.length === 0 && <p className="rounded-xl bg-white p-4 text-bosque">No hay incidencias registradas.</p>}
      <ul className="space-y-3">
        {rows.map((row) => <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-bosque/10 bg-white p-4">
          <div>
            <h2 className="font-semibold text-bosque">{titles[row.code] ?? row.code.replaceAll("_", " ")}</h2>
            <p className="mt-1 text-sm text-tinta/80">
              {row.order_id ? `Pedido ${row.order_id.slice(-8).toUpperCase()} · ` : ""}
              {new Date(row.created_at).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: "America/Mexico_City" })}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${row.status === "open" ? "bg-peligro/10 text-peligro" : "bg-esmeralda/10 text-bosque"}`}>
            {row.status === "open" ? "Abierta" : "Resuelta"}
          </span>
        </li>)}
      </ul>
    </AdminShell>;
  }
  return (
    <AdminShell
      title="Incidencias y excepciones"
      subtitle="Ningún sobrepago, pago tardío o entrega fallida con dinero se silencia."
    >
      <div className="space-y-4">
        {DEMO_INCIDENTS.map((inc) => (
          <article
            key={inc.id}
            className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {inc.status === "open" ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-peligro" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-esmeralda" aria-hidden="true" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-bosque">{inc.orderCode}</span>
                    <span className="text-xs text-tinta/65">· {inc.routeName}</span>
                    <span className="text-xs text-tinta/65">· {inc.createdAt}</span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-bosque">{inc.title}</h2>
                  <p className="mt-1 text-sm text-tinta/80">{inc.description}</p>
                </div>
              </div>

              <div className="text-right">
                <Money cents={inc.amountCents} className="block text-base text-bosque" />
                <span
                  className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    inc.status === "open"
                      ? "bg-peligro/10 text-peligro"
                      : "bg-esmeralda/15 text-bosque"
                  }`}
                >
                  {inc.status === "open" ? "Abierta" : "Resuelta"}
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </AdminShell>
  );
}
