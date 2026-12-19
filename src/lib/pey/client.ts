import { z } from "zod";
import { centsToPeyAmount } from "@/lib/money";

export interface CreatePeyQrInput {
  amountCents: number;
  concept: string;
  numRef: string;
  expirationSeconds?: number;
  attemptId: string;
  bankAccountId?: string | null;
}

export interface PeyQrResult {
  id: string;
  qrString: string;
  qrImage: string | null;
  requestId: string | null;
}

export type PeyErrorKind = "bad_request" | "rate_limited" | "provider_uncertain" | "unauthorized";

export class PeyClientError extends Error {
  readonly kind: PeyErrorKind;
  readonly statusCode: number;
  readonly requestId: string | null;

  constructor(kind: PeyErrorKind, statusCode: number, message: string, requestId: string | null = null) {
    super(message);
    this.name = "PeyClientError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.requestId = requestId;
  }
}

const peyQrResponseSchema = z.object({
  id: z.string().min(1),
  qrString: z.string().min(1),
  qrImage: z.string().nullable().optional(),
});

export function sanitizeConcept(concept: string): string {
  const cleaned = concept.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Ruta Cero cobro";
  return cleaned.slice(0, 40);
}

export function sanitizeNumRef(ref: string): string {
  const digits = ref.replace(/\D/g, "").slice(0, 7);
  return digits.length >= 1 ? digits : "1001";
}

export function validateExpiration(seconds: number): number {
  if (seconds !== 0 && (!Number.isInteger(seconds) || seconds < 360)) {
    throw new Error("INVALID_EXPIRATION_SECONDS");
  }
  return seconds;
}

/**
 * Solicita un QR CoDi real a Pey (POST /codi/qr).
 * - Nunca reintenta ciegamente ante 5xx/timeout (retorna kind="provider_uncertain").
 * - Nunca envía PII en metadata (solo attemptId interno).
 */
export async function createPeyCodiQr(
  input: CreatePeyQrInput,
  options: {
    apiKey: string;
    baseUrl: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<PeyQrResult> {
  const expiration = validateExpiration(input.expirationSeconds ?? 600);
  const amount = centsToPeyAmount(input.amountCents);
  const concept = sanitizeConcept(input.concept);
  const numRef = sanitizeNumRef(input.numRef);

  const payload: Record<string, unknown> = {
    amount,
    concept,
    expiration,
    numRef,
    generateImage: true,
    metadata: {
      attemptId: input.attemptId,
    },
  };

  if (input.bankAccountId) {
    payload.bankAccountId = input.bankAccountId;
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000);

  try {
    const response = await fetchFn(`${options.baseUrl.replace(/\/+$/, "")}/codi/qr`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const requestId = response.headers.get("x-request-id") ?? response.headers.get("request-id");

    if (response.status === 201 || response.status === 200) {
      const json: unknown = await response.json();
      const parsed = peyQrResponseSchema.safeParse(json);
      if (!parsed.success) {
        throw new PeyClientError(
          "provider_uncertain",
          502,
          "Respuesta inesperada de Pey al crear QR.",
          requestId
        );
      }
      return {
        id: parsed.data.id,
        qrString: parsed.data.qrString,
        qrImage: parsed.data.qrImage ?? null,
        requestId,
      };
    }

    if (response.status === 400 || response.status === 422) {
      throw new PeyClientError(
        "bad_request",
        400,
        "Pey rechazó los parámetros del QR. Revisa concepto, referencia o importe.",
        requestId
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new PeyClientError(
        "unauthorized",
        502,
        "Credencial de Pey inválida o sin permiso para la cuenta destino.",
        requestId
      );
    }

    if (response.status === 429) {
      throw new PeyClientError(
        "rate_limited",
        429,
        "Límite temporal de solicitudes en Pey alcanzado. Espera antes de reintentar.",
        requestId
      );
    }

    throw new PeyClientError(
      "provider_uncertain",
      503,
      "Resultado incierto al comunicarse con Pey. Reconcilia antes de generar otro QR.",
      requestId
    );
  } catch (err) {
    if (err instanceof PeyClientError) {
      throw err;
    }
    throw new PeyClientError(
      "provider_uncertain",
      504,
      "Tiempo de espera agotado o error de red con Pey. El intento quedó en estado incierto.",
      null
    );
  } finally {
    clearTimeout(timeout);
  }
}
