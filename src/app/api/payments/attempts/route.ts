import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/auth/session";
import { getPeyServerConfig, getWebhookSecret, hasSupabaseServerConfig } from "@/lib/env";
import { PaymentService, PaymentServiceError } from "@/lib/payments/service";
import { SupabasePaymentStore } from "@/lib/payments/supabase-store";
import { getSupabaseServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// Strict schema: rechaza campos no permitidos como amount o bankAccountId desde cliente (P01)
const createAttemptBodySchema = z
  .object({
    subjectId: z.string().uuid(),
    clientRequestId: z.string().min(8).max(128),
  })
  .strict();

export async function POST(request: Request) {
  if (!hasSupabaseServerConfig()) {
    return NextResponse.json(
      { error: "SERVER_NOT_CONFIGURED", message: "Configuración de base de datos pendiente." },
      { status: 503 }
    );
  }

  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Inicia sesión con una cuenta autorizada." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Cuerpo JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = createAttemptBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "INVALID_REQUEST",
        message: "Solicitud inválida. Solo se aceptan subjectId y clientRequestId.",
      },
      { status: 400 }
    );
  }

  try {
    const store = new SupabasePaymentStore(getSupabaseServiceClient());
    const service = new PaymentService(store, () => getPeyServerConfig(), () => getWebhookSecret());

    const result = await service.createPaymentAttempt({
      actor,
      subjectId: parsed.data.subjectId,
      clientRequestId: parsed.data.clientRequestId,
    });

    return NextResponse.json(
      {
        attempt: {
          id: result.attempt.id,
          orderId: result.attempt.orderId,
          expectedCents: result.attempt.expectedCents,
          status: result.attempt.status,
          reference: result.attempt.reference,
          expiresAt: result.attempt.expiresAt,
        },
        qrDataUrl: result.qrDataUrl,
        receptorLabel: result.receptorLabel,
        reused: result.reused,
      },
      { status: result.reused ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof PaymentServiceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Error interno al crear el intento de cobro." },
      { status: 500 }
    );
  }
}
