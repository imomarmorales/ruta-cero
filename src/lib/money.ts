/**
 * Utilidades monetarias exactas en centavos (enteros) para MXN.
 * Regla: nunca sumar ni comparar importes con aritmética flotante.
 */

export function centsToPeyAmount(cents: number): number {
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error("INVALID_CENTS_AMOUNT");
  }
  const pesos = Math.floor(cents / 100);
  const rem = cents % 100;
  return Number(`${pesos}.${String(rem).padStart(2, "0")}`);
}

/**
 * Convierte un importe numérico o string decimal de Pey a centavos enteros exactos.
 * Rechaza negativos, cero, NaN o más de 2 decimales.
 */
export function peyAmountToCents(amount: number | string): number {
  const raw = typeof amount === "number" ? amount.toFixed(6) : amount.trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error("INVALID_PROVIDER_AMOUNT");
  }

  const [intPart, fracRaw = ""] = raw.split(".");
  const fracTrimmed = fracRaw.replace(/0+$/, "");
  if (fracTrimmed.length > 2) {
    throw new Error("AMOUNT_PRECISION_EXCEEDED");
  }

  const fracPadded = fracTrimmed.padEnd(2, "0");
  const cents = Number(intPart) * 100 + Number(fracPadded);

  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error("INVALID_CENTS_AMOUNT");
  }
  return cents;
}

export function parseMxnInput(input: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim().replace(",", "."));
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatMxn(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const pesos = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, "0");
  const formattedPesos = pesos.toLocaleString("es-MX");
  return `${sign}$${formattedPesos}.${rem} MXN`;
}
