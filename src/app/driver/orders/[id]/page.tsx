import React from "react";
import { notFound } from "next/navigation";
import { DriverOrderDetail } from "@/components/DriverOrderDetail";
import { DriverShell } from "@/components/DriverShell";
import { getDemoOrderById } from "@/lib/demo-data";
import { getDriverOrder, isRouteDemo, requireRouteActor } from "@/lib/routes/server";

export default async function DriverOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isRouteDemo()) {
    const actor = await requireRouteActor("driver");
    const data = await getDriverOrder(actor, id);
    if (!data) notFound();
    return <DriverShell preview={false}>
      <DriverOrderDetail key={id} initialOrder={data.order} preview={false} allowWrites={data.allowWrites} />
    </DriverShell>;
  }

  const order = getDemoOrderById(id);
  if (order.id !== id) notFound();

  return (
    <DriverShell>
      <DriverOrderDetail initialOrder={order} />
    </DriverShell>
  );
}
