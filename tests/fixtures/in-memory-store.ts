import crypto from "crypto";
import type {
  ActorContext,
  ApplyWebhookResult,
  OrderPaymentStatus,
  PaymentAttemptRecord,
  PaymentStore,
  ReserveAttemptResult,
} from "@/lib/payments/types";

export interface TestOrder {
  id: string;
  businessId: string;
  driverId: string | null;
  customerLabel: string;
  totalCents: number;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: "assigned" | "in_transit" | "delivered" | "failed" | "cancelled";
  isDemoTest: boolean;
}

export interface TestIncident {
  businessId: string;
  orderId: string | null;
  attemptId: string | null;
  code: string;
}

export interface TestTransaction {
  businessId: string;
  attemptId: string;
  providerTransactionId: string;
  amountCents: number;
  status: "applied" | "review";
  reason?: string;
}

/**
 * Fixture en memoria exclusivo para tests locales P01–P14.
 * Nunca se importa en código de producción.
 */
export class InMemoryPaymentStore implements PaymentStore {
  orders = new Map<string, TestOrder>();
  attempts = new Map<string, PaymentAttemptRecord>();
  transactions = new Map<string, TestTransaction>();
  webhookEvents = new Map<
    string,
    {
      eventId: string;
      providerTransactionId: string;
      providerQrId: string;
      providerKeyId: string | null;
      amountCents: number;
      paidAtIso: string;
      processingStatus: "applied" | "duplicate_transaction" | "inbox_unmatched" | "review";
    }
  >();
  incidents: TestIncident[] = [];
  simulateDbFailure = false;

  seedOrder(order: TestOrder) {
    this.orders.set(order.id, { ...order });
  }

  async canAccessOrder(actor: ActorContext, orderId: string) {
    const order = this.orders.get(orderId);
    if (!order || order.businessId !== actor.businessId) {
      return { allowed: false };
    }
    if (actor.role === "driver" && order.driverId !== actor.userId) {
      return { allowed: false };
    }
    return { allowed: true, order: { ...order } };
  }

  async reserveAttempt(params: {
    businessId: string;
    orderId: string;
    actorId: string;
    clientRequestId: string;
  }): Promise<ReserveAttemptResult> {
    const order = this.orders.get(params.orderId);
    if (!order || order.businessId !== params.businessId) {
      throw new Error("ORDER_NOT_FOUND");
    }

    for (const attempt of this.attempts.values()) {
      if (
        attempt.businessId === params.businessId &&
        attempt.actorId === params.actorId &&
        attempt.clientRequestId === params.clientRequestId
      ) {
        return { attempt: { ...attempt }, reused: true };
      }
    }

    if (order.deliveryStatus === "cancelled") {
      throw new Error("ORDER_CANCELLED");
    }
    if (order.paymentStatus === "codi_paid" || order.paymentStatus === "cash_recorded") {
      throw new Error("ORDER_ALREADY_PAID");
    }

    for (const attempt of this.attempts.values()) {
      if (
        attempt.orderId === params.orderId &&
        attempt.businessId === params.businessId &&
        (attempt.status === "creating" || attempt.status === "active")
      ) {
        if (
          attempt.status === "active" &&
          attempt.expiresAt &&
          Date.parse(attempt.expiresAt) <= Date.now()
        ) {
          attempt.status = "expired";
        } else {
          return { attempt: { ...attempt }, reused: true };
        }
      }
    }

    const created: PaymentAttemptRecord = {
      id: crypto.randomUUID(),
      businessId: params.businessId,
      orderId: params.orderId,
      actorId: params.actorId,
      clientRequestId: params.clientRequestId,
      expectedCents: order.totalCents,
      providerQrId: null,
      providerKeyId: null,
      reference: null,
      expiresAt: null,
      status: "creating",
      qrString: null,
    };
    this.attempts.set(created.id, created);
    if (order.paymentStatus === "unpaid") {
      order.paymentStatus = "awaiting";
    }
    return { attempt: { ...created }, reused: false };
  }

  async attachProviderQr(params: {
    businessId: string;
    attemptId: string;
    providerQrId: string | null;
    providerKeyId: string | null;
    reference: string | null;
    expiresAt: string | null;
    qrString: string | null;
    status: "active" | "uncertain" | "expired";
  }): Promise<PaymentAttemptRecord> {
    const attempt = this.attempts.get(params.attemptId);
    if (!attempt || attempt.businessId !== params.businessId) {
      throw new Error("ATTEMPT_NOT_FOUND");
    }
    if (params.providerQrId !== null) attempt.providerQrId = params.providerQrId;
    if (params.providerKeyId !== null) attempt.providerKeyId = params.providerKeyId;
    if (params.reference !== null) attempt.reference = params.reference;
    if (params.expiresAt !== null) attempt.expiresAt = params.expiresAt;
    if (params.qrString !== null) attempt.qrString = params.qrString;
    if (attempt.status !== "confirmed") {
      attempt.status = params.status;
    }
    return { ...attempt };
  }

  async getAttemptForActor(actor: ActorContext, attemptId: string): Promise<PaymentAttemptRecord | null> {
    const attempt = this.attempts.get(attemptId);
    if (!attempt || attempt.businessId !== actor.businessId) {
      return null;
    }
    const access = await this.canAccessOrder(actor, attempt.orderId);
    if (!access.allowed || !access.order) {
      return null;
    }
    return {
      ...attempt,
      orderPaymentStatus: access.order.paymentStatus,
      orderDeliveryStatus: access.order.deliveryStatus,
    };
  }

  async applyVerifiedPayment(params: {
    eventId: string;
    providerTransactionId: string;
    providerQrId: string;
    providerKeyId: string | null;
    amountCents: number;
    paidAtIso: string;
    expectedApiKeyId: string | null;
  }): Promise<ApplyWebhookResult> {
    if (this.simulateDbFailure) {
      throw new Error("SIMULATED_DB_OUTAGE");
    }

    const existingEvent = this.webhookEvents.get(params.eventId);
    if (existingEvent && existingEvent.processingStatus !== "inbox_unmatched") {
      return { outcome: "duplicate_event" };
    }

    if (this.transactions.has(params.providerTransactionId)) {
      this.webhookEvents.set(params.eventId, {
        ...params,
        processingStatus: "duplicate_transaction",
      });
      return { outcome: "duplicate_transaction" };
    }

    const attempt = Array.from(this.attempts.values()).find(
      (a) => a.providerQrId === params.providerQrId
    );
    if (!attempt) {
      this.webhookEvents.set(params.eventId, {
        ...params,
        processingStatus: "inbox_unmatched",
      });
      return { outcome: "inbox_unmatched" };
    }

    const order = this.orders.get(attempt.orderId)!;
    let reason: string | undefined;

    if (
      params.expectedApiKeyId &&
      params.providerKeyId !== params.expectedApiKeyId
    ) {
      reason = "api_key_mismatch";
    } else if (attempt.status === "confirmed" || order.paymentStatus === "codi_paid") {
      reason = "overpayment_second_tx";
    } else if (params.amountCents !== attempt.expectedCents) {
      reason = "amount_mismatch";
    } else if (order.deliveryStatus === "cancelled") {
      reason = "order_cancelled";
    } else if (
      attempt.status === "expired" ||
      (attempt.expiresAt !== null && Date.parse(params.paidAtIso) > Date.parse(attempt.expiresAt))
    ) {
      reason = "late_payment";
    } else if (order.paymentStatus === "cash_recorded") {
      reason = "cash_already_recorded";
    }

    if (reason) {
      this.transactions.set(params.providerTransactionId, {
        businessId: attempt.businessId,
        attemptId: attempt.id,
        providerTransactionId: params.providerTransactionId,
        amountCents: params.amountCents,
        status: "review",
        reason,
      });
      this.incidents.push({
        businessId: attempt.businessId,
        orderId: order.id,
        attemptId: attempt.id,
        code: reason,
      });
      if (order.paymentStatus !== "codi_paid" && order.paymentStatus !== "cash_recorded") {
        order.paymentStatus = "review";
      }
      this.webhookEvents.set(params.eventId, {
        ...params,
        processingStatus: "review",
      });
      return { outcome: "review", reason, attemptId: attempt.id };
    }

    this.transactions.set(params.providerTransactionId, {
      businessId: attempt.businessId,
      attemptId: attempt.id,
      providerTransactionId: params.providerTransactionId,
      amountCents: params.amountCents,
      status: "applied",
    });
    attempt.status = "confirmed";
    order.paymentStatus = "codi_paid";
    // Nunca marcar entregado automáticamente
    this.webhookEvents.set(params.eventId, {
      ...params,
      processingStatus: "applied",
    });

    return {
      outcome: "applied",
      attemptId: attempt.id,
      orderId: order.id,
      amountCents: params.amountCents,
    };
  }

  async reconcileInboxForQr(
    providerQrId: string,
    expectedApiKeyId: string | null
  ): Promise<ApplyWebhookResult | null> {
    let last: ApplyWebhookResult | null = null;
    for (const ev of this.webhookEvents.values()) {
      if (ev.providerQrId === providerQrId && ev.processingStatus === "inbox_unmatched") {
        last = await this.applyVerifiedPayment({
          eventId: ev.eventId,
          providerTransactionId: ev.providerTransactionId,
          providerQrId: ev.providerQrId,
          providerKeyId: ev.providerKeyId,
          amountCents: ev.amountCents,
          paidAtIso: ev.paidAtIso,
          expectedApiKeyId,
        });
      }
    }
    return last;
  }
}
