import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ActorContext,
  ApplyWebhookResult,
  AttemptStatus,
  OrderPaymentStatus,
  PaymentAttemptRecord,
  PaymentStore,
  ReserveAttemptResult,
} from "@/lib/payments/types";

export class SupabasePaymentStore implements PaymentStore {
  constructor(private readonly supabase: SupabaseClient) {}

  async canAccessOrder(actor: ActorContext, orderId: string) {
    const { data: order, error } = await this.supabase
      .from("orders")
      .select("id, business_id, route_id, customer_label, total_cents, payment_status, delivery_status, is_demo_test")
      .eq("id", orderId)
      .eq("business_id", actor.businessId)
      .maybeSingle();

    if (error || !order) {
      return { allowed: false };
    }

    if (actor.role === "driver") {
      if (!order.route_id) {
        return { allowed: false };
      }
      const { data: route } = await this.supabase
        .from("routes")
        .select("id, driver_id")
        .eq("id", order.route_id)
        .eq("business_id", actor.businessId)
        .maybeSingle();

      if (!route || route.driver_id !== actor.userId) {
        return { allowed: false };
      }
    }

    return {
      allowed: true,
      order: {
        id: order.id as string,
        businessId: order.business_id as string,
        customerLabel: order.customer_label as string,
        totalCents: Number(order.total_cents),
        paymentStatus: order.payment_status as OrderPaymentStatus,
        deliveryStatus: order.delivery_status as string,
        isDemoTest: Boolean(order.is_demo_test),
      },
    };
  }

  async reserveAttempt(params: {
    businessId: string;
    orderId: string;
    actorId: string;
    clientRequestId: string;
  }): Promise<ReserveAttemptResult> {
    const { data, error } = await this.supabase.rpc("rc_reserve_payment_attempt", {
      p_business_id: params.businessId,
      p_order_id: params.orderId,
      p_actor_id: params.actorId,
      p_client_request_id: params.clientRequestId,
    });

    if (error) {
      throw new Error(error.message);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new Error("RESERVE_ATTEMPT_EMPTY");
    }

    return {
      reused: Boolean(row.reused),
      attempt: {
        id: row.attempt_id as string,
        businessId: params.businessId,
        orderId: row.order_id as string,
        actorId: params.actorId,
        clientRequestId: params.clientRequestId,
        expectedCents: Number(row.expected_cents),
        providerQrId: (row.provider_qr_id as string | null) ?? null,
        providerKeyId: null,
        reference: (row.reference as string | null) ?? null,
        expiresAt: (row.expires_at as string | null) ?? null,
        status: row.status as AttemptStatus,
        qrString: (row.qr_string as string | null) ?? null,
      },
    };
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
    const { data, error } = await this.supabase.rpc("rc_attach_provider_qr", {
      p_business_id: params.businessId,
      p_attempt_id: params.attemptId,
      p_provider_qr_id: params.providerQrId,
      p_provider_key_id: params.providerKeyId,
      p_reference: params.reference,
      p_expires_at: params.expiresAt,
      p_qr_string: params.qrString,
      p_status: params.status,
    });

    if (error || !data) {
      throw new Error(error?.message ?? "ATTACH_QR_FAILED");
    }

    return {
      id: data.id as string,
      businessId: data.business_id as string,
      orderId: data.order_id as string,
      actorId: data.actor_id as string,
      clientRequestId: data.client_request_id as string,
      expectedCents: Number(data.expected_cents),
      providerQrId: (data.provider_qr_id as string | null) ?? null,
      providerKeyId: (data.provider_key_id as string | null) ?? null,
      reference: (data.reference as string | null) ?? null,
      expiresAt: (data.expires_at as string | null) ?? null,
      status: data.status as AttemptStatus,
      qrString: (data.qr_string as string | null) ?? null,
    };
  }

  async getAttemptForActor(actor: ActorContext, attemptId: string): Promise<PaymentAttemptRecord | null> {
    const { data, error } = await this.supabase
      .from("payment_attempts")
      .select(
        "id, business_id, order_id, actor_id, client_request_id, expected_cents, provider_qr_id, provider_key_id, reference, expires_at, status, qr_string"
      )
      .eq("id", attemptId)
      .eq("business_id", actor.businessId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const access = await this.canAccessOrder(actor, data.order_id as string);
    if (!access.allowed || !access.order) {
      return null;
    }

    return {
      id: data.id as string,
      businessId: data.business_id as string,
      orderId: data.order_id as string,
      actorId: data.actor_id as string,
      clientRequestId: data.client_request_id as string,
      expectedCents: Number(data.expected_cents),
      providerQrId: (data.provider_qr_id as string | null) ?? null,
      providerKeyId: (data.provider_key_id as string | null) ?? null,
      reference: (data.reference as string | null) ?? null,
      expiresAt: (data.expires_at as string | null) ?? null,
      status: data.status as AttemptStatus,
      qrString: (data.qr_string as string | null) ?? null,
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
    const { data, error } = await this.supabase.rpc("rc_apply_verified_payment", {
      p_event_id: params.eventId,
      p_provider_transaction_id: params.providerTransactionId,
      p_provider_qr_id: params.providerQrId,
      p_provider_key_id: params.providerKeyId,
      p_amount_cents: params.amountCents,
      p_paid_at: params.paidAtIso,
      p_expected_api_key_id: params.expectedApiKeyId,
    });

    if (error || !data) {
      throw new Error(error?.message ?? "DB_WEBHOOK_APPLY_FAILED");
    }

    return {
      outcome: data.outcome,
      reason: data.reason,
      attemptId: data.attempt_id,
      orderId: data.order_id,
      amountCents: data.amount_cents !== undefined ? Number(data.amount_cents) : undefined,
    };
  }

  async reconcileInboxForQr(
    providerQrId: string,
    expectedApiKeyId: string | null
  ): Promise<ApplyWebhookResult | null> {
    const { data: rows, error } = await this.supabase
      .from("webhook_events")
      .select("event_id, provider_transaction_id, provider_qr_id, provider_key_id, amount_cents, paid_at")
      .eq("provider_qr_id", providerQrId)
      .eq("processing_status", "inbox_unmatched")
      .order("received_at", { ascending: true })
      .limit(5);

    if (error || !rows || rows.length === 0) {
      return null;
    }

    let lastResult: ApplyWebhookResult | null = null;
    for (const row of rows) {
      if (!row.provider_transaction_id || row.amount_cents == null || !row.paid_at) continue;
      lastResult = await this.applyVerifiedPayment({
        eventId: row.event_id as string,
        providerTransactionId: row.provider_transaction_id as string,
        providerQrId: row.provider_qr_id as string,
        providerKeyId: (row.provider_key_id as string | null) ?? null,
        amountCents: Number(row.amount_cents),
        paidAtIso: row.paid_at as string,
        expectedApiKeyId,
      });
    }
    return lastResult;
  }
}
