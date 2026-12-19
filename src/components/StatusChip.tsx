import React from "react";
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";

type StatusVariant =
  | "unpaid"
  | "creating"
  | "active"
  | "confirmed"
  | "expired"
  | "uncertain"
  | "review";

const STATUS_MAP: Record<
  StatusVariant,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  unpaid: {
    label: "Pendiente de cobro",
    className: "bg-niebla text-tinta border border-bosque/20",
    Icon: Clock,
  },
  creating: {
    label: "Generando QR...",
    className: "bg-niebla text-bosque border border-bosque/30",
    Icon: Clock,
  },
  active: {
    label: "Esperando pago CoDi",
    className: "bg-bosque text-lima border border-bosque",
    Icon: Clock,
  },
  confirmed: {
    label: "Pago confirmado",
    className: "bg-esmeralda/15 text-bosque border border-esmeralda",
    Icon: CheckCircle2,
  },
  expired: {
    label: "QR vencido",
    className: "bg-amber-100 text-amber-950 border border-amber-400",
    Icon: XCircle,
  },
  uncertain: {
    label: "Estado incierto — revisar",
    className: "bg-amber-100 text-amber-950 border border-amber-500",
    Icon: HelpCircle,
  },
  review: {
    label: "Incidencia en revisión",
    className: "bg-peligro/10 text-peligro border border-peligro/40",
    Icon: AlertTriangle,
  },
};

export function StatusChip({ status }: { status: StatusVariant }) {
  const cfg = STATUS_MAP[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cfg.className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
