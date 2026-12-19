import { createPeyCodiQr, PeyClientError } from "@/lib/pey/client";
import { resolveAuthenticQrDataUrl } from "@/lib/pey/qr";
import { verifyAndParsePeyWebhook } from "@/lib/pey/webhook";
import type { PeyServerConfig } from "@/lib/env";
import type { ActorContext, ApplyWebhookResult, PaymentAttemptRecord, PaymentStore } from "@/lib/payments/types";

export class PaymentServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "PaymentServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface CreateAttemptResponse {
  attempt: PaymentAttemptRecord;
  qrDataUrl: string | null;
  receptorLabel: string;
  reused: boolean;
}

export class PaymentService {
  constructor(
    private readonly store: PaymentStore,
    private readonly getConfig: () => PeyServerConfig,
    private readonly getWebhookConfig: () => { webhookSecret: string; expectedApiKeyId: string | null },
    private readonly fetchImpl?: typeof fetch
  ) {}

  /**
   * Crea o reutiliza un intento de cobro CoDi.
   * - Nunca acepta importe ni bankAccountId del cliente (P01).
   * - Serializa doble clic / concurrencia en DB (P02).
   * - Llama a Pey fuera de la transacción DB y persiste IDC o marca 'uncertain' (P04).
   */
  async createPaymentAttempt(params: {
    actor: ActorContext;
    subjectId: string;
    clientRequestId: string;
  }): Promise<CreateAttemptResponse> {
    let config: PeyServerConfig;
    try {
      config = this.getConfig();
    } catch (err) {
      const code = err instanceof Error ? err.message : "PAYMENTS_DISABLED";
      throw new PaymentServiceError(
        code,
        "Los cobros CoDi en vivo están deshabilitados o falta configuración en el servidor.",
        503
      );
    }

    const access = await this.store.canAccessOrder(params.actor, params.subjectId);
    if (!access.allowed || !access.order) {
      throw new PaymentServiceError("FORBIDDEN_OR_NOT_FOUND", "Pedido no encontrado o sin permiso.", 404);
    }
    if (access.order.isDemoTest && access.order.totalCents !== config.demoPriceCents) {
      throw new PaymentServiceError("DEMO_AMOUNT_MISMATCH", "El importe del pedido no coincide con la prueba técnica configurada.", 409);
    }

    let reserved;
    try {
      reserved = await this.store.reserveAttempt({
        businessId: params.actor.businessId,
        orderId: access.order.id,
        actorId: params.actor.userId,
        clientRequestId: params.clientRequestId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "RESERVE_ERROR";
      if (msg.includes("ORDER_ALREADY_PAID")) {
        throw new PaymentServiceError("ORDER_ALREADY_PAID", "Este pedido ya cuenta con un pago registrado.", 409);
      }
      if (msg.includes("ORDER_CANCELLED")) {
        throw new PaymentServiceError("ORDER_CANCELLED", "No se puede cobrar un pedido cancelado.", 409);
      }
      if (msg.includes("ROUTE_CLOSED")) {
        throw new PaymentServiceError("ROUTE_CLOSED", "La ruta ya fue cerrada.", 409);
      }
      throw new PaymentServiceError("RESERVE_FAILED", "No fue posible iniciar el intento de cobro.", 409);
    }

    // La solicitud que reservó el intento es la única que puede pedir el QR a Pey.
    if (reserved.reused) {
      const qrDataUrl =
        reserved.attempt.status === "active" && reserved.attempt.qrString
          ? await resolveAuthenticQrDataUrl({ qrString: reserved.attempt.qrString })
          : null;
      return {
        attempt: reserved.attempt,
        qrDataUrl,
        receptorLabel: config.demoReceptorLabel,
        reused: true,
      };
    }

    const numRef = String(100000 + (Math.abs(hashString(reserved.attempt.id)) % 899999));
    const expirationSeconds = 600;
    const concept = access.order.isDemoTest
      ? "Ruta Cero prueba"
      : `Ruta Cero ${access.order.customerLabel}`;

    try {
      const qr = await createPeyCodiQr(
        {
          amountCents: reserved.attempt.expectedCents,
          concept,
          numRef,
          expirationSeconds,
          attemptId: reserved.attempt.id,
          bankAccountId: config.bankAccountId,
        },
        {
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          fetchImpl: this.fetchImpl,
        }
      );

      const expiresAt = new Date(Date.now() + expirationSeconds * 1000).toISOString();
      const updated = await this.store.attachProviderQr({
        businessId: params.actor.businessId,
        attemptId: reserved.attempt.id,
        providerQrId: qr.id,
        providerKeyId: config.apiKeyId,
        reference: numRef,
        expiresAt,
        qrString: qr.qrString,
        status: "active",
      });

      // P10: si un webhook llegó antes de persistir el provider_qr_id, reconciliar ahora
      await this.store.reconcileInboxForQr(qr.id, config.apiKeyId);

      const refreshed = (await this.store.getAttemptForActor(params.actor, updated.id)) ?? updated;
      const qrDataUrl =
        refreshed.status === "active"
          ? await resolveAuthenticQrDataUrl({ qrString: qr.qrString, qrImage: qr.qrImage })
          : null;

      return {
        attempt: refreshed,
        qrDataUrl,
        receptorLabel: config.demoReceptorLabel,
        reused: false,
      };
    } catch (err) {
      if (err instanceof PeyClientError) {
        if (err.kind === "provider_uncertain") {
          await this.store.attachProviderQr({
            businessId: params.actor.businessId,
            attemptId: reserved.attempt.id,
            providerQrId: null,
            providerKeyId: config.apiKeyId,
            reference: numRef,
            expiresAt: null,
            qrString: null,
            status: "uncertain",
          });
        } else {
          await this.store.attachProviderQr({
            businessId: params.actor.businessId,
            attemptId: reserved.attempt.id,
            providerQrId: null,
            providerKeyId: config.apiKeyId,
            reference: numRef,
            expiresAt: null,
            qrString: null,
            status: "expired",
          });
        }
        throw new PaymentServiceError(err.kind.toUpperCase(), err.message, err.statusCode);
      }
      throw err;
    }
  }

  async getAttempt(actor: ActorContext, attemptId: string): Promise<{
    attempt: PaymentAttemptRecord;
    qrDataUrl: string | null;
    isExpiredLocally: boolean;
  }> {
    const attempt = await this.store.getAttemptForActor(actor, attemptId);
    if (!attempt) {
      throw new PaymentServiceError("NOT_FOUND", "Intento de cobro no encontrado.", 404);
    }

    const isExpiredLocally =
      attempt.status === "expired" ||
      (attempt.status === "active" &&
        attempt.expiresAt !== null &&
        Date.parse(attempt.expiresAt) <= Date.now());

    const qrDataUrl =
      attempt.status === "active" && !isExpiredLocally && attempt.qrString
        ? await resolveAuthenticQrDataUrl({ qrString: attempt.qrString })
        : null;

    return {
      attempt,
      qrDataUrl,
      isExpiredLocally,
    };
  }

  async handleWebhook(params: {
    rawBody: string;
    headers: {
      "webhook-id"?: string | null;
      "webhook-timestamp"?: string | null;
      "webhook-signature"?: string | null;
    };
  }): Promise<ApplyWebhookResult> {
    const { webhookSecret, expectedApiKeyId } = this.getWebhookConfig();

    const event = verifyAndParsePeyWebhook({
      rawBody: params.rawBody,
      headers: params.headers,
      webhookSecret,
    });

    return this.store.applyVerifiedPayment({
      eventId: event.eventId,
      providerTransactionId: event.transactionId,
      providerQrId: event.codiQrId,
      providerKeyId: event.apiKeyId,
      amountCents: event.amountCents,
      paidAtIso: event.paidAtIso,
      expectedApiKeyId,
    });
  }
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
  }
  return h;
}
