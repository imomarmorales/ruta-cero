import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth/session";
import { getPeyServerConfig, getWebhookSecret, hasSupabaseServerConfig } from "@/lib/env";
import { PaymentService, PaymentServiceError } from "@/lib/payments/service";
import { SupabasePaymentStore } from "@/lib/payments/supabase-store";
import { getSupabaseServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const idSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!hasSupabaseServerConfig()) {
    return NextResponse.json(
      { error: "SERVER_NOT_CONFIGURED", message: "Configuración de base de datos pendiente." },
      { status: 503 }
    );
  }

  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Inicia sesión para consultar este cobro." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "INVALID_ID", message: "Identificador inválido." }, { status: 400 });
  }

  try {
    const store = new SupabasePaymentStore(getSupabaseServiceClient());
    const service = new PaymentService(store, () => getPeyServerConfig(), () => getWebhookSecret());
    const result = await service.getAttempt(actor, id);

    return NextResponse.json({
      attempt: {
        id: result.attempt.id,
        orderId: result.attempt.orderId,
        expectedCents: result.attempt.expectedCents,
        status: result.attempt.status,
        reference: result.attempt.reference,
        expiresAt: result.attempt.expiresAt,
        orderPaymentStatus: result.attempt.orderPaymentStatus,
        orderDeliveryStatus: result.attempt.orderDeliveryStatus,
      },
      qrDataUrl: result.qrDataUrl,
      isExpiredLocally: result.isExpiredLocally,
    });
  } catch (err) {
    if (err instanceof PaymentServiceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "No se pudo consultar el intento de cobro." },
      { status: 500 }
    );
  }
}
