import React from "react";

interface RouteProgressProps {
  completed: number;
  total: number;
  label?: string;
}

export function RouteProgress({ completed, total, label }: RouteProgressProps) {
  const safeTotal = Math.max(total, 1);
  const pct = Math.min(100, Math.round((completed / safeTotal) * 100));

  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-tinta/80">{label ?? "Progreso de entregas"}</span>
        <span className="font-mono font-semibold tabular-nums text-bosque">
          {completed}/{total} ({pct}%)
        </span>
      </div>
      <div
        className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-bosque/10"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-esmeralda transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
