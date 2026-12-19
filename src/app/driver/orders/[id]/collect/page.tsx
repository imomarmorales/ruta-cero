import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { DriverShell } from "@/components/DriverShell";
import { QRPaymentPanel } from "@/components/QRPaymentPanel";
import { getDemoOrderById } from "@/lib/demo-data";
import { getPaymentsMode } from "@/lib/env";
import { SupabasePaymentStore } from "@/lib/payments/supabase-store";
import { getSupabaseServiceClient } from "@/lib/supabase/server";
import { getDriverOrder, isRouteDemo, requireRouteActor, routeIdSchema } from "@/lib/routes/server";

export default async function CollectOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const receptorLabel =
    process.env.DEMO_RECEPTOR_LABEL?.trim() || "Purificadora Demo Ruta Cero (Cuenta autorizada)";

  if (!isRouteDemo()) {
    const actor = await requireRouteActor();
    if (!routeIdSchema.safeParse(id).success) notFound();
    const store = new SupabasePaymentStore(getSupabaseServiceClient());
    const access = await store.canAccessOrder(actor, id);
    if (!access.allowed || !access.order) notFound();

    const driverOrder = actor.role === "driver" ? await getDriverOrder(actor, id) : null;
    if (actor.role === "driver" && !driverOrder) notFound();
    const orderHref = driverOrder ? `/driver/orders/${id}` : "/admin/routes";
    if (driverOrder && ["codi_paid", "cash_recorded"].includes(access.order.paymentStatus)) redirect(orderHref);
    const canGenerateQr = getPaymentsMode() === "live" && (driverOrder?.allowWrites ?? true);
    return (
      <DriverShell preview={false}>
        <Link href={orderHref} className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-bosque">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {driverOrder ? "Volver al pedido" : "Volver a rutas"}
        </Link>
        {!canGenerateQr && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">CoDi no está disponible para este pedido.</p>}
        <QRPaymentPanel
          orderId={access.order.id}
          customerLabel={access.order.customerLabel}
          expectedCents={access.order.totalCents}
          isDemoTest={access.order.isDemoTest}
          receptorLabel={receptorLabel}
          canGenerateQr={canGenerateQr}
          deliveryHref={driverOrder?.allowWrites ? orderHref : undefined}
        />
      </DriverShell>
    );
  }

  // Vista previa de interfaz móvil (el endpoint POST /api/payments/attempts sigue fallando cerrado)
  const demoOrder = getDemoOrderById(id);
  if (demoOrder.id !== id) notFound();

  return (
    <DriverShell>
      <Link
        href={`/driver/orders/${demoOrder.id}`}
        className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-bosque"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Volver al pedido</span>
      </Link>

      <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Vista previa:</strong> esta sesión de demostración no puede generar cobros.
        </p>
      </div>

      <QRPaymentPanel
        orderId={demoOrder.id}
        customerLabel={demoOrder.customerLabel}
        expectedCents={demoOrder.totalCents}
        isDemoTest={demoOrder.isDemoTest}
        receptorLabel={receptorLabel}
        canGenerateQr={false}
      />
    </DriverShell>
  );
}
