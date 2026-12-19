/**
 * Validación de entorno server-only.
 * En modo live falla cerrado (fail closed) si falta cualquier secreto requerido.
 */

export type PaymentsMode = "disabled" | "live";

export interface PeyServerConfig {
  mode: PaymentsMode;
  apiKey: string;
  webhookSecret: string;
  apiKeyId: string | null;
  bankAccountId: string | null;
  baseUrl: string;
  demoPriceCents: number;
  demoReceptorLabel: string;
}

export function getPaymentsMode(env: Record<string, string | undefined> = process.env): PaymentsMode {
  return env.PAYMENTS_MODE === "live" ? "live" : "disabled";
}

export function getPeyServerConfig(env: Record<string, string | undefined> = process.env): PeyServerConfig {
  const mode = getPaymentsMode(env);
  if (mode !== "live") {
    throw new Error("PAYMENTS_DISABLED");
  }

  const apiKey = env.PEY_API_KEY?.trim() ?? "";
  const webhookSecret = env.PEY_WEBHOOK_SECRET?.trim() ?? "";
  const baseUrl = (env.PEY_BASE_URL?.trim() || "https://api.pey.mx").replace(/\/+$/, "");

  if (!apiKey) {
    throw new Error("MISSING_PEY_API_KEY");
  }
  if (!webhookSecret) {
    throw new Error("MISSING_PEY_WEBHOOK_SECRET");
  }

  const demoPriceRaw = Number(env.DEMO_PRICE_CENTS ?? "1");
  const demoPriceCents = Number.isSafeInteger(demoPriceRaw) && demoPriceRaw > 0 ? demoPriceRaw : 1;

  return {
    mode,
    apiKey,
    webhookSecret,
    apiKeyId: env.PEY_API_KEY_ID?.trim() || null,
    bankAccountId: env.PEY_BANK_ACCOUNT_ID?.trim() || null,
    baseUrl,
    demoPriceCents,
    demoReceptorLabel: env.DEMO_RECEPTOR_LABEL?.trim() || "Ruta Cero Demo (Cuenta autorizada)",
  };
}

export function getWebhookSecret(env: Record<string, string | undefined> = process.env): {
  webhookSecret: string;
  expectedApiKeyId: string | null;
} {
  const webhookSecret = env.PEY_WEBHOOK_SECRET?.trim() ?? "";
  if (!webhookSecret) {
    throw new Error("MISSING_PEY_WEBHOOK_SECRET");
  }
  return {
    webhookSecret,
    expectedApiKeyId: env.PEY_API_KEY_ID?.trim() || null,
  };
}

export function hasSupabaseServerConfig(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}
