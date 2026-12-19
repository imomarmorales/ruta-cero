"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Package, QrCode, RefreshCw, ShieldCheck, WifiOff } from "lucide-react";
import { Money } from "@/components/Money";
import { StatusChip } from "@/components/StatusChip";

interface QRPaymentPanelProps {
  orderId: string;
  customerLabel: string;
  expectedCents: number;
  isDemoTest: boolean;
  receptorLabel: string;
  canGenerateQr?: boolean;
  deliveryHref?: string;
}

const DELIVERY_LABELS: Partial<Record<string, string>> = {
  assigned: "Entrega pendiente",
  in_transit: "Entrega pendiente",
  delivered: "Entrega registrada",
  failed: "Entrega fallida",
  cancelled: "Entrega cancelada",
};

interface AttemptView {
  id: string;
  orderId: string;
  expectedCents: number;
  status: "creating" | "active" | "confirmed" | "expired" | "uncertain" | "review";
  reference: string | null;
  expiresAt: string | null;
  orderPaymentStatus?: string;
  orderDeliveryStatus?: string;
}

export function QRPaymentPanel({
  orderId,
  customerLabel,
  expectedCents,
  isDemoTest,
  receptorLabel,
  canGenerateQr = true,
  deliveryHref,
}: QRPaymentPanelProps) {
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [receptor, setReceptor] = useState<string>(receptorLabel);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [networkUnverified, setNetworkUnverified] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const clientRequestIdRef = useRef<string | null>(null);

  const pollStatus = useCallback(async (attemptId: string) => {
    try {
      const res = await fetch(`/api/payments/attempts/${attemptId}`, {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) {
        setNetworkUnverified(true);
        return;
      }
      const data = await res.json();
      setNetworkUnverified(false);
      setAttempt(data.attempt);
      if (data.qrDataUrl) {
        setQrDataUrl(data.qrDataUrl);
      } else if (data.attempt.status !== "active") {
        setQrDataUrl(null);
      }
    } catch {
      setNetworkUnverified(true);
    }
  }, []);

  useEffect(() => {
    if (!attempt || (attempt.status !== "active" && attempt.status !== "creating")) return;
    const interval = setInterval(() => {
      void pollStatus(attempt.id);
    }, 3000);
    return () => clearInterval(interval);
  }, [attempt, pollStatus]);

  useEffect(() => {
    if (!attempt?.expiresAt || attempt.status !== "active") {
      setRemainingSec(null);
      return;
    }
    const updateClock = () => {
      const diff = Math.max(0, Math.floor((Date.parse(attempt.expiresAt!) - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [attempt]);

  async function handleGenerateQr() {
    setLoading(true);
    setErrorMsg(null);
    setNetworkUnverified(false);

    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current = `rc-${orderId.slice(0, 8)}-${crypto.randomUUID()}`;
    }

    try {
      const res = await fetch("/api/payments/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: orderId,
          clientRequestId: clientRequestIdRef.current,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message ?? "No se pudo generar el QR CoDi.");
        return;
      }

      setAttempt(data.attempt);
      setQrDataUrl(data.qrDataUrl ?? null);
      if (data.receptorLabel) {
        setReceptor(data.receptorLabel);
      }
    } catch {
      setErrorMsg("Sin conexión con el servidor. Estado no verificado.");
      setNetworkUnverified(true);
    } finally {
      setLoading(false);
    }
  }

  const currentStatus = attempt?.status ?? "unpaid";
  const isConfirmed = currentStatus === "confirmed";
  const deliveryLabel = DELIVERY_LABELS[attempt?.orderDeliveryStatus ?? ""] ?? "Entrega sin verificar";
  const minutes = remainingSec !== null ? Math.floor(remainingSec / 60) : 0;
  const seconds = remainingSec !== null ? String(remainingSec % 60).padStart(2, "0") : "00";

  return (
    <section className="overflow-hidden rounded-2xl border border-bosque/10 bg-white shadow-sm">
      <header className="rc-route-surface px-5 py-4 text-white">
        <h1 className="text-xl font-bold tracking-tight">Cobro CoDi</h1>
      </header>
      <div className="px-4 pb-5 pt-5 sm:p-6">
        <div className="text-center">
          <h2 className="break-words text-xl font-bold leading-tight tracking-tight text-bosque">{customerLabel}</h2>
          <p className="mt-1.5 break-words text-sm text-tinta/80">Receptor: {receptor}</p>
        </div>

        <div className="mt-5 text-center" role="status" aria-live="polite">
          {isConfirmed ? (
            <>
              <span aria-hidden="true" className="relative mx-auto grid h-28 w-28 place-items-center rounded-full bg-lima/20">
                <span className="absolute inset-3 rounded-full bg-lima/45 motion-safe:animate-[rc-payment-pulse_560ms_ease-out_both]" />
                <span className="relative grid h-16 w-16 place-items-center rounded-full bg-lima text-bosque">
                  <Check className="h-9 w-9" strokeWidth={3} />
                </span>
              </span>
              <p className="mt-3 font-display text-2xl font-bold tracking-tight text-bosque">Pago confirmado</p>
            </>
          ) : (
            <StatusChip status={loading ? "creating" : currentStatus} />
          )}
        </div>

        <div className={`mt-4 rounded-xl px-3 py-3 text-center ${isConfirmed ? "" : "bg-niebla"}`}>
          {!isConfirmed && <p className="text-sm font-medium text-tinta/80">Importe a cobrar</p>}
          <div className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2 font-display text-bosque">
            <Money cents={attempt?.expectedCents ?? expectedCents} showCurrency={false} className="break-all text-[clamp(1.9rem,9vw,2.5rem)] leading-none tracking-tight" />
            <span className="text-base font-bold">MXN</span>
          </div>
        </div>

        {isDemoTest && (
          <div
            role="note"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-bosque/20 bg-niebla p-3.5 text-xs text-tinta"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            <p>
              <strong>Modo prueba técnica consentida:</strong> importe de{" "}
              <Money cents={expectedCents} /> dirigido a la cuenta autorizada ({receptor}). El pago
              bancario real no es reembolsable automáticamente.
            </p>
          </div>
        )}

        {networkUnverified && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-50 p-3 text-xs font-medium text-amber-950"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Red inestable: estado no verificado. No confirmes entrega sin confirmación en servidor.</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-peligro/40 bg-peligro/10 p-3.5 text-sm text-peligro"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Estado inicial: generar QR */}
        {!attempt && (
          <div className="mt-5">
            <button
              type="button"
              disabled={loading || !canGenerateQr}
              onClick={() => void handleGenerateQr()}
              className="rc-primary-action w-full"
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              <span>{loading ? "Solicitando QR CoDi..." : "Generar QR CoDi"}</span>
            </button>
          </div>
        )}

        {/* Estado activo: mostrar QR auténtico de Pey */}
        {attempt?.status === "active" && (
          <div className="mt-5 flex flex-col items-center">
            {qrDataUrl ? (
              <div className="w-full max-w-[18rem] rounded-2xl border-2 border-bosque bg-white p-2 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Código QR CoDi para pago bancario"
                  className="aspect-square w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[16rem] items-center justify-center rounded-2xl border border-dashed border-bosque/30 bg-niebla p-3 text-center text-xs text-tinta/70">
                Cargando imagen QR auténtica...
              </div>
            )}

            <div className="mt-4 grid w-full grid-cols-2 gap-3 text-center text-xs">
              <div className="rounded-lg bg-niebla p-2.5">
                <p className="text-tinta/70">Referencia</p>
                <p className="mt-0.5 font-mono font-semibold text-bosque">
                  {attempt.reference ?? "—"}
                </p>
              </div>
              <div className="rounded-lg bg-niebla p-2.5">
                <p className="text-tinta/70">Vigencia</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-bosque">
                  {remainingSec !== null ? `${minutes}:${seconds}` : "Vigente"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void pollStatus(attempt.id)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-bosque/25 bg-white px-4 py-2 text-xs font-semibold text-bosque hover:bg-niebla focus:outline-none focus:ring-2 focus:ring-esmeralda"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Actualizar estado</span>
            </button>

            <p className="mt-3 text-center text-xs text-tinta/70">
              El estado se actualiza cuando Pey confirma el pago.
            </p>
          </div>
        )}

        {/* Estado confirmado por webhook firmado */}
        {isConfirmed && (
          <div className="mt-4">
            <div className="flex items-center gap-2.5 rounded-xl border border-bosque/10 bg-niebla px-4 py-3 text-sm font-semibold text-bosque">
              <Package className="h-5 w-5 shrink-0 text-esmeralda" aria-hidden="true" />
              {deliveryLabel}
            </div>
            {attempt?.reference && <p className="mt-2 text-center text-xs text-tinta/75">Referencia {attempt.reference}</p>}
            {deliveryHref && ["assigned", "in_transit"].includes(attempt?.orderDeliveryStatus ?? "") && (
              <Link href={deliveryHref} className="rc-primary-action mt-4 w-full">Ir a la entrega</Link>
            )}
          </div>
        )}

        {/* Estado vencido, incierto o en revisión */}
        {(attempt?.status === "expired" ||
          attempt?.status === "uncertain" ||
          attempt?.status === "review") && (
          <div className="mt-5 rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">
              {attempt.status === "expired" && "El QR ha vencido localmente."}
              {attempt.status === "uncertain" && "El resultado con Pey es incierto."}
              {attempt.status === "review" && "Se registró una incidencia para revisión."}
            </p>
            <p className="mt-1 text-xs">
              No se genera un nuevo cobro automáticamente para evitar pagos duplicados. Verifica en el
              panel de administración o actualiza el estado antes de continuar.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
