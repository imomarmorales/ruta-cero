import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { peyAmountToCents } from "@/lib/money";

export interface VerifiedPeyPaymentEvent {
  eventId: string;
  type: "codi.qr.payment_received";
  transactionId: string;
  codiQrId: string;
  apiKeyId: string | null;
  amountCents: number;
  paidAtIso: string;
  numRef: string | null;
  concept: string | null;
  bankAccountId: string | null;
}

export class WebhookVerificationError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode = 401) {
    super(message);
    this.name = "WebhookVerificationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

const peyPaymentEventSchema = z.object({
  type: z.literal("codi.qr.payment_received"),
  transactionId: z.string().min(1),
  codiQrId: z.string().min(1),
  apiKeyId: z.string().min(1).optional().nullable(),
  amount: z.union([z.number(), z.string()]),
  datePaid: z.number().int().positive(),
  numRef: z.string().optional().nullable(),
  concept: z.string().optional().nullable(),
  bankAccountId: z.string().optional().nullable(),
});

/**
 * Verifica la firma Standard Webhooks sobre los bytes originales (rawBody)
 * y solo después parsea y valida el evento mínimo permitido.
 * Nunca persiste ni retorna CLABE del pagador ni payloads crudos.
 */
export function verifyAndParsePeyWebhook(params: {
  rawBody: string;
  headers: {
    "webhook-id"?: string | null;
    "webhook-timestamp"?: string | null;
    "webhook-signature"?: string | null;
  };
  webhookSecret: string;
}): VerifiedPeyPaymentEvent {
  const webhookId = params.headers["webhook-id"]?.trim() ?? "";
  const webhookTimestamp = params.headers["webhook-timestamp"]?.trim() ?? "";
  const webhookSignature = params.headers["webhook-signature"]?.trim() ?? "";

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    throw new WebhookVerificationError(
      "MISSING_SIGNATURE_HEADERS",
      "Faltan headers obligatorios de Standard Webhooks.",
      401
    );
  }

  let verifiedPayload: unknown;
  try {
    const wh = new Webhook(params.webhookSecret);
    verifiedPayload = wh.verify(params.rawBody, {
      "webhook-id": webhookId,
      "webhook-timestamp": webhookTimestamp,
      "webhook-signature": webhookSignature,
    });
  } catch {
    throw new WebhookVerificationError(
      "INVALID_SIGNATURE",
      "Firma de webhook inválida o timestamp fuera de tolerancia.",
      401
    );
  }

  const parsed = peyPaymentEventSchema.safeParse(verifiedPayload);
  if (!parsed.success) {
    throw new WebhookVerificationError(
      "INVALID_EVENT_SCHEMA",
      "Esquema de evento Pey no reconocido o incompleto.",
      400
    );
  }

  let amountCents: number;
  try {
    amountCents = peyAmountToCents(parsed.data.amount);
  } catch {
    throw new WebhookVerificationError(
      "INVALID_EVENT_AMOUNT",
      "Importe inválido en el evento de pago.",
      400
    );
  }

  return {
    eventId: webhookId,
    type: parsed.data.type,
    transactionId: parsed.data.transactionId,
    codiQrId: parsed.data.codiQrId,
    apiKeyId: parsed.data.apiKeyId ?? null,
    amountCents,
    paidAtIso: new Date(parsed.data.datePaid * 1000).toISOString(),
    numRef: parsed.data.numRef ?? null,
    concept: parsed.data.concept ?? null,
    bankAccountId: parsed.data.bankAccountId ?? null,
  };
}
