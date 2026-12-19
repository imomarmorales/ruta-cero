"use client";

import React, { useState } from "react";
import { Plus, CheckCircle2 } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Money } from "@/components/Money";
import { DEMO_ORDERS, DEMO_PRODUCTS, type DemoOrder } from "@/lib/demo-data";

export function DemoAdminOrders() {
  const [orders, setOrders] = useState<DemoOrder[]>(DEMO_ORDERS);
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [productId, setProductId] = useState(DEMO_PRODUCTS[0].id);
  const [qty, setQty] = useState(3);
  const [createdNotice, setCreatedNotice] = useState<string | null>(null);

  const selectedProduct = DEMO_PRODUCTS.find((p) => p.id === productId) ?? DEMO_PRODUCTS[0];
  const previewTotalCents = selectedProduct.unitPriceCents * Math.max(1, qty);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!customer.trim() || !address.trim()) return;
    const newOrder: DemoOrder = {
      id: `demo-${Date.now()}`,
      code: `RC-${1005 + orders.length}`,
      routeId: "route-norte",
      customerLabel: customer.trim(),
      addressLabel: address.trim(),
      totalCents: previewTotalCents,
      paymentStatus: "unpaid",
      deliveryStatus: "assigned",
      isDemoTest: selectedProduct.unitPriceCents === 1,
      items: [
        {
          productName: selectedProduct.name,
          quantity: Math.max(1, qty),
          unitPriceCents: selectedProduct.unitPriceCents,
        },
      ],
    };
    setOrders([newOrder, ...orders]);
    setCustomer("");
    setAddress("");
    setCreatedNotice(`Pedido ${newOrder.code} creado (vista previa local).`);
  }

  return (
    <AdminShell
      title="Pedidos y catálogo"
      subtitle="Los importes se calculan en centavos exactos a partir del catálogo inmutable."
    >
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Formulario rápido de pedido */}
        <section className="min-w-0 rounded-card border border-bosque/15 bg-white p-5 shadow-sm lg:col-span-1">
          <h2 className="font-display text-base font-bold text-bosque">Nuevo pedido rápido</h2>

          {createdNotice && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-esmeralda/10 p-3 text-xs font-medium text-bosque">
              <CheckCircle2 className="h-4 w-4 text-esmeralda" aria-hidden="true" />
              <span>{createdNotice}</span>
            </div>
          )}

          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            <div>
              <label htmlFor="customer" className="block text-xs font-semibold text-bosque">
                Cliente (etiqueta)
              </label>
              <input
                id="customer"
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Ej. Abarrotes Lupita"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="address" className="block text-xs font-semibold text-bosque">
                Dirección de entrega
              </label>
              <input
                id="address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle Ficticia 23, Col. Roma"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="product" className="block text-xs font-semibold text-bosque">
                Producto
              </label>
              <select
                id="product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 bg-white px-3 text-sm"
              >
                {DEMO_PRODUCTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qty" className="block text-xs font-semibold text-bosque">
                Cantidad
              </label>
              <input
                id="qty"
                type="number"
                min={1}
                max={50}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 px-3 text-sm tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl bg-niebla p-3">
              <span className="text-xs font-semibold text-tinta/80">Total calculado</span>
              <Money cents={previewTotalCents} className="text-base text-bosque" />
            </div>

            <button
              type="submit"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-bosque px-4 py-2.5 text-sm font-semibold text-niebla hover:bg-bosque/90"
            >
              <Plus className="h-4 w-4 text-lima" aria-hidden="true" />
              <span>Crear y asignar a Ruta Norte</span>
            </button>
          </form>
        </section>

        {/* Tabla de pedidos */}
        <section className="min-w-0 rounded-card border border-bosque/15 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="font-display text-base font-bold text-bosque">
            Pedidos activos ({orders.length})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-bosque/10 text-xs uppercase text-tinta/65">
                  <th className="pb-2.5">Folio</th>
                  <th className="pb-2.5">Cliente</th>
                  <th className="pb-2.5">Importe</th>
                  <th className="pb-2.5">Pago</th>
                  <th className="pb-2.5">Entrega</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bosque/10">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 font-mono text-xs font-bold text-bosque">{o.code}</td>
                    <td className="py-3">
                      <p className="font-medium text-tinta">{o.customerLabel}</p>
                      <p className="text-xs text-tinta/65">{o.addressLabel}</p>
                    </td>
                    <td className="py-3">
                      <Money cents={o.totalCents} className="text-bosque" />
                    </td>
                    <td className="py-3 text-xs font-semibold text-bosque">
                      {o.paymentStatus === "codi_paid" && "CoDi verificado"}
                      {o.paymentStatus === "cash_recorded" && "Efectivo"}
                      {o.paymentStatus === "unpaid" && "Pendiente"}
                    </td>
                    <td className="py-3 text-xs text-tinta/80">
                      {o.deliveryStatus === "delivered" ? "Entregado" : "En ruta"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
