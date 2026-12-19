"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, Check, Lock, QrCode } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Money } from "@/components/Money";
import { parseMxnInput } from "@/lib/money";
import { saveRouteSettlement } from "@/lib/routes/actions";
import type { DeliveryRoute, RouteReceipt, RouteSettlementSummary } from "@/lib/routes/types";

export function RouteSettlement({ route, summary, receipt, preview = false, driverName }: {
  route: DeliveryRoute;
  summary: RouteSettlementSummary;
  receipt: RouteReceipt | null;
  preview?: boolean;
  driverName?: string;
}) {
  const [receivedPesos, setReceivedPesos] = useState("");
  const [savedAt, setSavedAt] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const closedAt = receipt?.closedAt ?? savedAt;
  const receivedCents = receipt?.receivedCashCents ?? parseMxnInput(receivedPesos);
  const expectedCashCents = receipt?.expectedCashCents ?? summary.expectedCashCents;
  const digitalCents = receipt?.digitalCents ?? summary.digitalCents;
  const diffCents = receivedCents === null ? null : receivedCents - expectedCashCents;
  const cashMatches = diffCents === 0;
  const open = ["active", "closing"].includes(route.status);
  const canClose = open && cashMatches && summary.openIncidents === 0
    && summary.pendingCount === 0 && summary.orderCount > 0 && !closedAt && !busy;
  const totalCents = digitalCents + expectedCashCents;
  const { events } = summary;

  async function handleCloseRoute() {
    if (!canClose || receivedCents === null) return;
    if (preview) {
      setSavedAt(new Date().toISOString());
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const result = await saveRouteSettlement(route.id, receivedCents);
      if (result.closedAt) setSavedAt(result.closedAt);
      else setError(result.error);
    } catch {
      setError("No se pudo comprobar el cierre. Reintenta o recarga para consultar el recibo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell title="Cierre de ruta" subtitle={driverName ? `${route.name} · ${driverName}` : route.name} preview={preview}>
      <div className="max-w-4xl space-y-5">
        <dl className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-bosque/10 bg-white p-4 sm:p-5">
            <dt className="flex items-center gap-2 text-sm font-semibold text-bosque">
              <QrCode className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" /> CoDi confirmado
            </dt>
            <dd className="mt-2"><Money cents={digitalCents} className="text-2xl tracking-tight text-bosque" /></dd>
          </div>
          <div className="rounded-2xl border border-bosque/10 bg-white p-4 sm:p-5">
            <dt className="flex items-center gap-2 text-sm font-semibold text-bosque">
              <Banknote className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" /> Efectivo recibido
            </dt>
            <dd className="mt-2 text-bosque">
              {receivedCents === null
                ? <span className="text-2xl font-semibold tracking-tight">Por contar</span>
                : <Money cents={receivedCents} className="break-words text-2xl tracking-tight" />}
            </dd>
          </div>
          <div className="rc-route-surface rounded-2xl p-4 text-white sm:p-5">
            <dt className="text-sm font-semibold">{cashMatches ? "Total conciliado" : "Total esperado"}</dt>
            <dd className="mt-2"><Money cents={totalCents} className="text-2xl tracking-tight text-lima" /></dd>
          </div>
        </dl>

        <section aria-labelledby="cash-heading" className="space-y-4 rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="cash-heading" className="text-lg font-bold text-bosque">Conteo de efectivo</h2>
              <p id="cash-expected" className="mt-1 text-sm text-tinta/80">Efectivo esperado <Money cents={expectedCashCents} /></p>
            </div>
            <div className="w-full sm:w-56">
              <label htmlFor="cashInput" className="text-sm font-semibold text-bosque">Efectivo recibido (MXN)</label>
              <input
                id="cashInput"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0.00"
                disabled={Boolean(closedAt) || !open || busy}
                value={receipt ? (receipt.receivedCashCents / 100).toFixed(2) : receivedPesos}
                onChange={(e) => setReceivedPesos(e.target.value)}
                aria-describedby="cash-expected"
                aria-invalid={receivedPesos !== "" && receivedCents === null}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-bosque/25 px-3 text-lg font-semibold tabular-nums text-bosque disabled:bg-niebla"
              />
            </div>
          </div>

          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${cashMatches ? "border-lima bg-lima/35 text-bosque" : diffCents === null ? "border-bosque/10 bg-niebla text-bosque" : "border-peligro/30 bg-peligro/10 text-peligro"}`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {cashMatches && <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden="true" />}
              {diffCents !== null && !cashMatches && <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />}
              Diferencia de caja
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {diffCents !== null && <Money cents={diffCents} className="break-words text-xl tracking-tight" />}
              <span className="text-sm font-semibold">
                {cashMatches ? "Caja cuadrada" : diffCents === null ? "Pendiente de conteo" : "Cierre bloqueado"}
              </span>
            </div>
          </div>
          {receivedPesos !== "" && receivedCents === null && (
            <p className="text-sm text-peligro" role="alert">Ingresa un importe válido con hasta dos decimales.</p>
          )}
          {diffCents !== null && !cashMatches && (
            <p className="text-sm text-peligro">Revisa el efectivo recibido antes de cerrar la ruta.</p>
          )}
          {summary.openIncidents > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Incidencias abiertas en la ruta: {summary.openIncidents}.{" "}
              <Link href="/admin/incidents" className="font-semibold underline underline-offset-2">Ver incidencias</Link>
            </p>
          )}
          {!closedAt && (summary.pendingCount > 0 || summary.orderCount === 0 || !open) && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
              {!open ? "La ruta no está abierta." : summary.orderCount === 0
                ? "La ruta todavía no tiene pedidos." : "Revisa las entregas y cobros pendientes antes de cerrar."}
            </p>
          )}
        </section>

        <section aria-labelledby="events-heading" className="rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm sm:p-6">
          <h2 id="events-heading" className="text-lg font-bold text-bosque">Eventos de la ruta</h2>
          {events.length > 0 ? (
            <ul className="mt-2 divide-y divide-bosque/10">
              {events.map((order) => {
                const isCodi = order.paymentStatus === "codi_paid";
                const Icon = isCodi ? QrCode : Banknote;
                return (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-esmeralda/10 text-bosque">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-bosque">{isCodi ? "Cobro CoDi" : "Cobro en efectivo"}</p>
                        <p className="text-sm text-tinta/75">{order.customerLabel}</p>
                      </div>
                    </div>
                    <Money cents={order.totalCents} className="whitespace-nowrap text-sm text-bosque" />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-tinta/75">Sin cobros conciliados para esta ruta.</p>
          )}
        </section>

        {error && <p role="alert" className="rounded-xl bg-peligro/10 p-3 text-sm font-medium text-peligro">{error}</p>}
        {closedAt ? (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-lima/35 p-4 font-bold text-bosque">
            <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
            {preview ? "Cierre de demostración registrado" : "Cierre registrado"} · {new Date(closedAt).toLocaleString("es-MX", {
              dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City",
            })}
          </p>
        ) : (
          <button type="button" disabled={!canClose} onClick={() => void handleCloseRoute()} className="rc-primary-action w-full">
            <Lock className="h-4 w-4" aria-hidden="true" /> {busy ? "Guardando cierre…" : "Cerrar ruta"}
          </button>
        )}
      </div>
    </AdminShell>
  );
}
