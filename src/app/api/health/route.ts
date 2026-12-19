import { NextResponse } from "next/server";
import { getPaymentsMode, hasSupabaseServerConfig } from "@/lib/env";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    app: "ruta-cero",
    paymentsMode: getPaymentsMode(),
    supabaseConfigured: hasSupabaseServerConfig(),
  });
}
