import { NextResponse } from "next/server";
import { getPeyServerConfig, getWebhookSecret, hasSupabaseServerConfig } from "@/lib/env";
import { PaymentService } from "@/lib/payments/service";
import { SupabasePaymentStore } from "@/lib/payments/supabase-store";
import { WebhookVerificationError } from "@/lib/pey/webhook";
import { getSupabaseServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Webhook público de Pey (HTTPS sin sesión).
 * - Lee rawBody antes de parsear JSON.
 * - Valida firma Standard Webhooks (webhook-id, webhook-timestamp, webhook-signature).
 * - Error temporal de DB devuelve 503 para reintento seguro (P11).
 * - Responde 200 solo después de persistencia durable.
 */
export async function POST(request: Request) {
  if (!hasSupabaseServerConfig()) {
    return NextResponse.json({ error: "SERVER_NOT_CONFIGURED" }, { status: 503 });
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "UNREADABLE_BODY" }, { status: 400 });
  }

  try {
    const store = new SupabasePaymentStore(getSupabaseServiceClient());
    const service = new PaymentService(store, () => getPeyServerConfig(), () => getWebhookSecret());

    const result = await service.handleWebhook({
      rawBody,
      headers: {
        "webhook-id": request.headers.get("webhook-id"),
        "webhook-timestamp": request.headers.get("webhook-timestamp"),
        "webhook-signature": request.headers.get("webhook-signature"),
      },
    });

    return NextResponse.json({ ok: true, outcome: result.outcome }, { status: 200 });
  } catch (err) {
    if (err instanceof WebhookVerificationError) {
      return NextResponse.json({ error: err.code }, { status: err.statusCode });
    }
    if (err instanceof Error && err.message === "MISSING_PEY_WEBHOOK_SECRET") {
      return NextResponse.json({ error: "WEBHOOK_NOT_CONFIGURED" }, { status: 503 });
    }
    // P11: error de DB o infraestructura -> 503 para reintento seguro por parte de Pey
    return NextResponse.json({ error: "TEMPORARY_PROCESSING_ERROR" }, { status: 503 });
  }
}
