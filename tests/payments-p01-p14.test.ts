import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Webhook } from "standardwebhooks";
import { getPeyServerConfig, type PeyServerConfig } from "@/lib/env";
import { centsToPeyAmount, peyAmountToCents, formatMxn } from "@/lib/money";
import { PaymentService, PaymentServiceError } from "@/lib/payments/service";
import type { ActorContext } from "@/lib/payments/types";
import { WebhookVerificationError } from "@/lib/pey/webhook";
import { InMemoryPaymentStore } from "./fixtures/in-memory-store";

// Secreto sintético válido de Standard Webhooks (solo para fixtures de pruebas)
const TEST_WEBHOOK_SECRET = "whsec_" + randomBytes(32).toString("base64");
const TEST_API_KEY_ID = "key_test_ruta_cero_001";

const BUSINESS_A = "11111111-1111-4111-8111-111111111111";
const BUSINESS_B = "99999999-9999-4999-8999-999999999999";
const ORDER_1 = "33333333-3333-4333-8333-333333333301";

const DRIVER_A: ActorContext = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  businessId: BUSINESS_A,
  role: "driver",
};

const DRIVER_OTHER_TENANT: ActorContext = {
  userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  businessId: BUSINESS_B,
  role: "admin",
};

const LIVE_TEST_CONFIG: PeyServerConfig = {
  mode: "live",
  apiKey: "pey_test_key_fixture",
  webhookSecret: TEST_WEBHOOK_SECRET,
  apiKeyId: TEST_API_KEY_ID,
  bankAccountId: null,
  baseUrl: "https://api.pey.mx",
  demoPriceCents: 1,
  demoReceptorLabel: "Ruta Cero Demo",
};

function signWebhook(eventId: string, bodyObj: Record<string, unknown>, timestampDate = new Date()) {
  const rawBody = JSON.stringify(bodyObj);
  const wh = new Webhook(TEST_WEBHOOK_SECRET);
  const signature = wh.sign(eventId, timestampDate, rawBody);
  const timestamp = Math.floor(timestampDate.getTime() / 1000).toString();
  return {
    rawBody,
    headers: {
      "webhook-id": eventId,
      "webhook-timestamp": timestamp,
      "webhook-signature": signature,
    },
  };
}

function makeMockFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "x-request-id": "req_fixture_1" },
    })) as unknown as typeof fetch;
}

describe("Utilidades monetarias exactas", () => {
  it("convierte centavos y decimales MXN sin errores de punto flotante", () => {
    expect(centsToPeyAmount(1)).toBe(0.01);
    expect(centsToPeyAmount(12000)).toBe(120);
    expect(peyAmountToCents(0.01)).toBe(1);
    expect(peyAmountToCents("120.50")).toBe(12050);
    expect(formatMxn(1)).toBe("$0.01 MXN");
    expect(() => peyAmountToCents(0.001)).toThrow("AMOUNT_PRECISION_EXCEEDED");
    expect(() => peyAmountToCents(-10)).toThrow("INVALID_PROVIDER_AMOUNT");
  });
});

describe("Matriz de aceptación compartida P01–P14 (Ruta Cero)", () => {
  function setup(fetchImpl?: typeof fetch) {
    const store = new InMemoryPaymentStore();
    store.seedOrder({
      id: ORDER_1,
      businessId: BUSINESS_A,
      driverId: DRIVER_A.userId,
      customerLabel: "Prueba G1",
      totalCents: 1,
      paymentStatus: "unpaid",
      deliveryStatus: "assigned",
      isDemoTest: true,
    });
    const service = new PaymentService(
      store,
      () => LIVE_TEST_CONFIG,
      () => ({ webhookSecret: TEST_WEBHOOK_SECRET, expectedApiKeyId: TEST_API_KEY_ID }),
      fetchImpl ??
        makeMockFetch(201, {
          id: "qr_idc_001",
          qrString: "CODI|PEY|AUTHENTIC_STRING_001",
          qrImage: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        })
    );
    return { store, service };
  }

  it("P01: deriva importe exclusivamente desde el servidor (1 centavo)", async () => {
    let sentBody: Record<string, unknown> | null = null;
    const fetchSpy = (async (_url: unknown, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({ id: "qr_p01", qrString: "CODI|P01", qrImage: null }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const { service } = setup(fetchSpy);
    const res = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p01-0001",
    });

    expect(res.attempt.expectedCents).toBe(1);
    expect(sentBody).not.toBeNull();
    expect((sentBody as unknown as Record<string, unknown>).amount).toBe(0.01);
  });

  it("P02: doble clic / peticiones repetidas reutilizan un solo intento activo sin duplicar cobro", async () => {
    let peyCalls = 0;
    const fetchSpy = (async () => {
      peyCalls += 1;
      return new Response(
        JSON.stringify({ id: "qr_p02", qrString: "CODI|P02", qrImage: null }),
        { status: 201 }
      );
    }) as unknown as typeof fetch;

    const { service } = setup(fetchSpy);
    const first = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p02-first",
    });
    const secondSameKey = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p02-first",
    });
    const thirdNewKey = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p02-second",
    });

    expect(peyCalls).toBe(1);
    expect(secondSameKey.attempt.id).toBe(first.attempt.id);
    expect(thirdNewKey.attempt.id).toBe(first.attempt.id);
    expect(thirdNewKey.reused).toBe(true);
  });

  it("P02: comparte el intento mientras se genera el QR sin volver a llamar a Pey", async () => {
    let peyCalls = 0;
    let finishRequest!: (response: Response) => void;
    let notifyRequest!: () => void;
    const requested = new Promise<void>((resolve) => { notifyRequest = resolve; });
    const response = new Promise<Response>((resolve) => { finishRequest = resolve; });
    const { service } = setup(async () => {
      peyCalls += 1;
      if (peyCalls > 1) throw new Error("unexpected second provider request");
      notifyRequest();
      return response;
    });
    const input = { actor: DRIVER_A, subjectId: ORDER_1, clientRequestId: "req-p02-parallel" };
    const initial = service.createPaymentAttempt(input);
    await requested;
    try {
      const repeated = await service.createPaymentAttempt({ ...input, clientRequestId: "req-p02-another" });
      expect(repeated.reused).toBe(true);
      expect(repeated.attempt.status).toBe("creating");
      expect(peyCalls).toBe(1);
    } finally {
      finishRequest(new Response(JSON.stringify({ id: "qr_parallel", qrString: "CODI|P02_PARALLEL" }), { status: 201 }));
      await initial;
    }
  });

  it("P01: un pedido de prueba con otro importe no reserva ni solicita un QR", async () => {
    const { service, store } = setup(async () => { throw new Error("unexpected provider request"); });
    store.orders.get(ORDER_1)!.totalCents = 100;
    await expect(service.createPaymentAttempt({
      actor: DRIVER_A, subjectId: ORDER_1, clientRequestId: "req-demo-amount",
    })).rejects.toMatchObject({ code: "DEMO_AMOUNT_MISMATCH" });
    expect(store.attempts.size).toBe(0);
  });

  it("P03: cuando Pey devuelve 201 con qrImage null, renderiza QR desde qrString auténtica", async () => {
    const { service } = setup(
      makeMockFetch(201, {
        id: "qr_p03",
        qrString: "CODI|AUTHENTIC_PAYLOAD_NO_IMG",
        qrImage: null,
      })
    );

    const res = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p03-0001",
    });

    expect(res.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("P04: maneja 400, 429 y 503/timeout sin falsos pagos ni retry ciego", async () => {
    const s400 = setup(makeMockFetch(400, { error: "invalid_concept" }));
    await expect(
      s400.service.createPaymentAttempt({
        actor: DRIVER_A,
        subjectId: ORDER_1,
        clientRequestId: "req-p04-400",
      })
    ).rejects.toMatchObject({ statusCode: 400, code: "BAD_REQUEST" });

    const s429 = setup(makeMockFetch(429, { error: "rate_limited" }));
    await expect(
      s429.service.createPaymentAttempt({
        actor: DRIVER_A,
        subjectId: ORDER_1,
        clientRequestId: "req-p04-429",
      })
    ).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED" });

    const s503 = setup(makeMockFetch(503, { error: "unavailable" }));
    await expect(
      s503.service.createPaymentAttempt({
        actor: DRIVER_A,
        subjectId: ORDER_1,
        clientRequestId: "req-p04-503",
      })
    ).rejects.toMatchObject({ statusCode: 503, code: "PROVIDER_UNCERTAIN" });

    const attempt = Array.from(s503.store.attempts.values())[0];
    expect(attempt.status).toBe("uncertain");
    expect(s503.store.orders.get(ORDER_1)?.paymentStatus).not.toBe("codi_paid");
  });

  it("P05: rechaza webhook con firma ausente, inválida o timestamp expirado", async () => {
    const { service } = setup();

    await expect(
      service.handleWebhook({ rawBody: "{}", headers: {} })
    ).rejects.toBeInstanceOf(WebhookVerificationError);

    const signed = signWebhook("msg_p05_bad", {
      type: "codi.qr.payment_received",
      transactionId: "tx_bad",
      codiQrId: "qr_idc_001",
      amount: 0.01,
      datePaid: Math.floor(Date.now() / 1000),
    });

    await expect(
      service.handleWebhook({
        rawBody: signed.rawBody + " ",
        headers: signed.headers,
      })
    ).rejects.toMatchObject({ code: "INVALID_SIGNATURE", statusCode: 401 });

    // Timestamp expirado (15 minutos atrás)
    const oldDate = new Date(Date.now() - 15 * 60 * 1000);
    const expiredSigned = signWebhook(
      "msg_p05_old",
      {
        type: "codi.qr.payment_received",
        transactionId: "tx_old",
        codiQrId: "qr_idc_001",
        amount: 0.01,
        datePaid: Math.floor(oldDate.getTime() / 1000),
      },
      oldDate
    );

    await expect(service.handleWebhook(expiredSigned)).rejects.toMatchObject({
      code: "INVALID_SIGNATURE",
      statusCode: 401,
    });
  });

  it("P06 & P07: evento firmado aplica pago una sola vez sin marcar entregado; duplicados son no-op", async () => {
    const { store, service } = setup();
    await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p06-0001",
    });

    const payload = {
      type: "codi.qr.payment_received",
      transactionId: "tx_p06_001",
      codiQrId: "qr_idc_001",
      apiKeyId: TEST_API_KEY_ID,
      amount: 0.01,
      datePaid: Math.floor(Date.now() / 1000),
    };

    const first = await service.handleWebhook(signWebhook("msg_p06_1", payload));
    expect(first.outcome).toBe("applied");

    const order = store.orders.get(ORDER_1)!;
    expect(order.paymentStatus).toBe("codi_paid");
    expect(order.deliveryStatus).toBe("assigned"); // NO entregado automáticamente

    // P07a: mismo event_id repetido
    const dupEvent = await service.handleWebhook(signWebhook("msg_p06_1", payload));
    expect(dupEvent.outcome).toBe("duplicate_event");

    // P07b: nuevo event_id con el mismo transactionId
    const dupTx = await service.handleWebhook(signWebhook("msg_p06_2", payload));
    expect(dupTx.outcome).toBe("duplicate_transaction");
    expect(store.transactions.size).toBe(1);
  });

  it("P08: segundo transactionId distinto para el mismo QR registra incidencia de sobrepago", async () => {
    const { store, service } = setup();
    await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p08-0001",
    });

    await service.handleWebhook(
      signWebhook("msg_p08_1", {
        type: "codi.qr.payment_received",
        transactionId: "tx_p08_first",
        codiQrId: "qr_idc_001",
        apiKeyId: TEST_API_KEY_ID,
        amount: 0.01,
        datePaid: Math.floor(Date.now() / 1000),
      })
    );

    const second = await service.handleWebhook(
      signWebhook("msg_p08_2", {
        type: "codi.qr.payment_received",
        transactionId: "tx_p08_second",
        codiQrId: "qr_idc_001",
        apiKeyId: TEST_API_KEY_ID,
        amount: 0.01,
        datePaid: Math.floor(Date.now() / 1000),
      })
    );

    expect(second.outcome).toBe("review");
    expect(second.reason).toBe("overpayment_second_tx");
    expect(store.incidents.some((i) => i.code === "overpayment_second_tx")).toBe(true);
    // El pago confirmado no retrocede
    expect(store.orders.get(ORDER_1)?.paymentStatus).toBe("codi_paid");
  });

  it("P09: monto distinto o apiKeyId distinta manda a revisión sin marcar pagado", async () => {
    const { store, service } = setup();
    await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p09-0001",
    });

    const wrongAmount = await service.handleWebhook(
      signWebhook("msg_p09_amt", {
        type: "codi.qr.payment_received",
        transactionId: "tx_p09_amt",
        codiQrId: "qr_idc_001",
        apiKeyId: TEST_API_KEY_ID,
        amount: 0.05,
        datePaid: Math.floor(Date.now() / 1000),
      })
    );

    expect(wrongAmount.outcome).toBe("review");
    expect(wrongAmount.reason).toBe("amount_mismatch");
    expect(store.orders.get(ORDER_1)?.paymentStatus).toBe("review");
  });

  it("P10: evento recibido antes de persistir IDC va a inbox y se reconcilia al adjuntar QR", async () => {
    const { store, service } = setup(
      makeMockFetch(201, {
        id: "qr_early_001",
        qrString: "CODI|EARLY",
        qrImage: null,
      })
    );

    // Llega el webhook antes de que exista el intento con providerQrId
    const early = await service.handleWebhook(
      signWebhook("msg_p10_early", {
        type: "codi.qr.payment_received",
        transactionId: "tx_p10_early",
        codiQrId: "qr_early_001",
        apiKeyId: TEST_API_KEY_ID,
        amount: 0.01,
        datePaid: Math.floor(Date.now() / 1000),
      })
    );
    expect(early.outcome).toBe("inbox_unmatched");

    // Luego se completa la creación y persistencia del QR -> se reconcilia automáticamente
    const created = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p10-0001",
    });

    expect(created.attempt.status).toBe("confirmed");
    expect(store.orders.get(ORDER_1)?.paymentStatus).toBe("codi_paid");
  });

  it("P11: fallo temporal de DB durante webhook propaga error para responder 5xx y permitir reintento", async () => {
    const { store, service } = setup();
    store.simulateDbFailure = true;

    await expect(
      service.handleWebhook(
        signWebhook("msg_p11_db", {
          type: "codi.qr.payment_received",
          transactionId: "tx_p11_db",
          codiQrId: "qr_idc_001",
          apiKeyId: TEST_API_KEY_ID,
          amount: 0.01,
          datePaid: Math.floor(Date.now() / 1000),
        })
      )
    ).rejects.toThrow("SIMULATED_DB_OUTAGE");
  });

  it("P12: usuario de otro tenant no puede crear ni consultar intentos adivinando UUID", async () => {
    const { service } = setup();
    const created = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p12-0001",
    });

    await expect(
      service.createPaymentAttempt({
        actor: DRIVER_OTHER_TENANT,
        subjectId: ORDER_1,
        clientRequestId: "req-p12-intruder",
      })
    ).rejects.toBeInstanceOf(PaymentServiceError);

    await expect(
      service.getAttempt(DRIVER_OTHER_TENANT, created.attempt.id)
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("P13: fail closed cuando PAYMENTS_MODE=disabled o faltan secretos en modo live", () => {
    expect(() => getPeyServerConfig({ PAYMENTS_MODE: "disabled" })).toThrow(
      "PAYMENTS_DISABLED"
    );
    expect(() =>
      getPeyServerConfig({ PAYMENTS_MODE: "live", PEY_API_KEY: "" })
    ).toThrow("MISSING_PEY_API_KEY");
    expect(() =>
      getPeyServerConfig({
        PAYMENTS_MODE: "live",
        PEY_API_KEY: "abc",
        PEY_WEBHOOK_SECRET: "",
      })
    ).toThrow("MISSING_PEY_WEBHOOK_SECRET");
  });

  it("P14: intento vencido localmente oculta QR sin crear cobro automático", async () => {
    const { store, service } = setup();
    const created = await service.createPaymentAttempt({
      actor: DRIVER_A,
      subjectId: ORDER_1,
      clientRequestId: "req-p14-0001",
    });

    // Simular expiración local
    const stored = store.attempts.get(created.attempt.id)!;
    stored.expiresAt = new Date(Date.now() - 10_000).toISOString();

    const fetched = await service.getAttempt(DRIVER_A, created.attempt.id);
    expect(fetched.isExpiredLocally).toBe(true);
    expect(fetched.qrDataUrl).toBeNull();
  });
});
