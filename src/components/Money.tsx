import React from "react";
import { formatMxn } from "@/lib/money";

interface MoneyProps {
  cents: number;
  className?: string;
  showCurrency?: boolean;
}

export function Money({ cents, className = "", showCurrency = true }: MoneyProps) {
  const formatted = formatMxn(cents);
  return (
    <span className={`tabular-nums font-semibold ${className}`}>
      {showCurrency ? formatted : formatted.replace(/ MXN$/, "")}
    </span>
  );
}
