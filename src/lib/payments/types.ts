export type AttemptStatus =
  | "creating"
  | "active"
  | "confirmed"
  | "expired"
  | "uncertain"
  | "review";

export type OrderPaymentStatus =
  | "unpaid"
  | "awaiting"
  | "codi_paid"
  | "cash_recorded"
  | "review";

export interface PaymentAttemptRecord {
  id: string;
  businessId: string;
  orderId: string;
  actorId: string;
  clientRequestId: string;
  expectedCents: number;
  providerQrId: string | null;
  providerKeyId: string | null;
  reference: string | null;
  expiresAt: string | null;
  status: AttemptStatus;
  qrString: string | null;
  orderPaymentStatus?: OrderPaymentStatus;
  orderDeliveryStatus?: string;
}

export interface ReserveAttemptResult {
  attempt: PaymentAttemptRecord;
  reused: boolean;
}

export interface ApplyWebhookResult {
  outcome:
    | "applied"
    | "duplicate_event"
    | "duplicate_transaction"
    | "inbox_unmatched"
    | "review";
  reason?: string;
  attemptId?: string;
  orderId?: string;
  amountCents?: number;
}

export interface ActorContext {
  userId: string;
  businessId: string;
  role: "admin" | "driver";
}

export interface PaymentStore {
  canAccessOrder(actor: ActorContext, orderId: string): Promise<{
    allowed: boolean;
    order?: {
      id: string;
      businessId: string;
      customerLabel: string;
      totalCents: number;
      paymentStatus: OrderPaymentStatus;
      deliveryStatus: string;
      isDemoTest: boolean;
    };
  }>;

  reserveAttempt(params: {
    businessId: string;
    orderId: string;
    actorId: string;
    clientRequestId: string;
  }): Promise<ReserveAttemptResult>;

  attachProviderQr(params: {
    businessId: string;
    attemptId: string;
    providerQrId: string | null;
    providerKeyId: string | null;
    reference: string | null;
    expiresAt: string | null;
    qrString: string | null;
    status: "active" | "uncertain" | "expired";
  }): Promise<PaymentAttemptRecord>;

  getAttemptForActor(actor: ActorContext, attemptId: string): Promise<PaymentAttemptRecord | null>;

  applyVerifiedPayment(params: {
    eventId: string;
    providerTransactionId: string;
    providerQrId: string;
    providerKeyId: string | null;
    amountCents: number;
    paidAtIso: string;
    expectedApiKeyId: string | null;
  }): Promise<ApplyWebhookResult>;

  reconcileInboxForQr(providerQrId: string, expectedApiKeyId: string | null): Promise<ApplyWebhookResult | null>;
}
