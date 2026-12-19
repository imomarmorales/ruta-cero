"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, PackagePlus, Plus, Trash2 } from "lucide-react";
import { Money } from "@/components/Money";
import type { CatalogProduct, DispatchOrder } from "@/lib/routes/admin";
import type { DeliveryRoute } from "@/lib/routes/types";
import { assignDispatchOrder, createDispatchOrder, saveDispatchProduct } from "@/lib/routes/admin-actions";
import { DispatchNotice, dispatchField, useDispatchForm } from "./DispatchForm";

const box = "min-w-0 rounded-2xl border border-bosque/10 bg-white p-4 shadow-sm sm:p-5";
const label = "block text-sm font-semibold text-bosque";
const secondary = "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-bosque/20 px-3 text-sm font-semibold text-bosque hover:bg-niebla disabled:opacity-60";
const paymentNames = {
  unpaid: "Por cobrar", awaiting: "Esperando pago", cash_recorded: "Efectivo registrado",
  codi_paid: "CoDi confirmado", review: "En revisión",
};
const deliveryNames = {
  assigned: "Pendiente", in_transit: "En camino", delivered: "Entregado",
  failed: "Fallida", cancelled: "Cancelada",
};

function pricesForInput(cents: number) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function CatalogForm({ product }: { product?: CatalogProduct }) {
  const { submit, result, busy } = useDispatchForm(saveDispatchProduct, product ? undefined : (form) => form.reset());
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    {product && <input name="productId" type="hidden" value={product.id} />}
    <label className={label}>Nombre
      <input className={dispatchField} name="name" maxLength={120} required defaultValue={product?.name} />
    </label>
    <label className={label}>Precio unitario (MXN)
      <input className={dispatchField} name="price" inputMode="decimal" type="number" step="0.01" min="0"
        required defaultValue={product ? pricesForInput(product.unitPriceCents) : undefined} />
    </label>
    {product && <label className={label}>Disponibilidad
      <select name="active" className={dispatchField} defaultValue={product.active ? "yes" : "no"}>
        <option value="yes">Activo</option><option value="no">Inactivo</option>
      </select>
    </label>}
    <div className="sm:col-span-2">
      <button type="submit" className={product ? secondary : "rc-primary-action w-full"} disabled={busy}>
        {busy ? "Guardando…" : product ? "Guardar producto" : "Agregar producto"}
      </button>
    </div>
    <div className="sm:col-span-2"><DispatchNotice result={result} /></div>
  </form>;
}

type Line = { key: number; productId: string; quantity: string };
const firstLine = (): Line => ({ key: 0, productId: "", quantity: "1" });

function NewOrderForm({ products, routes }: { products: CatalogProduct[]; routes: DeliveryRoute[] }) {
  const nextKey = useRef(0);
  const [lines, setLines] = useState<Line[]>(() => [firstLine()]);
  const { submit, result, busy } = useDispatchForm(createDispatchOrder, (form) => {
    form.reset();
    setLines([firstLine()]);
  });
  const activeProducts = products.filter((product) => product.active);
  const previewCents = lines.reduce((sum, line) => {
    const product = activeProducts.find((item) => item.id === line.productId);
    const count = Number(line.quantity);
    return sum + (product && Number.isInteger(count) && count > 0 ? product.unitPriceCents * count : 0);
  }, 0);
  function update(key: number, changes: Partial<Omit<Line, "key">>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...changes } : line));
  }

  return <section className={box} aria-labelledby="dispatch-new-order">
    <h2 id="dispatch-new-order" className="text-xl font-bold tracking-tight text-bosque">Nuevo pedido</h2>
    {activeProducts.length === 0 ? (
      <p className="mt-3 text-sm text-tinta/80">Agrega un producto activo al catálogo para crear un pedido.</p>
    ) : (
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className={label}>Cliente
          <input name="customer" className={dispatchField} maxLength={120} required placeholder="Tienda La Esquina" />
        </label>
        <label className={label}>Dirección de entrega
          <input name="address" className={dispatchField} maxLength={240} required placeholder="Calle, número y colonia" />
        </label>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-bold text-bosque">Partidas</legend>
          {lines.map((line, index) => (
            <div key={line.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] items-end gap-2">
              <label className={label}>Producto {index + 1}
                <select name="productId" className={dispatchField} required value={line.productId}
                  onChange={(event) => update(line.key, { productId: event.target.value })}>
                  <option value="">Selecciona</option>
                  {activeProducts.map((p) => <option key={p.id} value={p.id}
                    disabled={lines.some((item) => item.key !== line.key && item.productId === p.id)}>{p.name}</option>)}
                </select>
              </label>
              <label className={label}>Cantidad
                <input name="quantity" className={dispatchField} type="number" min="1" max="99"
                  required value={line.quantity} onChange={(event) => update(line.key, { quantity: event.target.value })} />
              </label>
              {lines.length > 1 && <button type="button" className={secondary}
                aria-label={`Quitar partida ${index + 1}`}
                onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>}
            </div>
          ))}
          <button type="button" className={secondary} disabled={lines.length >= Math.min(activeProducts.length, 20)}
            onClick={() => {
              const key = ++nextKey.current;
              setLines((current) => [...current, { key, productId: "", quantity: "1" }]);
            }}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Agregar partida
          </button>
        </fieldset>
        <label className={label}>Ruta
          <select name="routeId" className={dispatchField}>
            <option value="">Asignar después</option>
            {routes.map((route) => <option key={route.id} value={route.id}>{route.name} · {route.serviceDate}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-niebla p-3 text-sm text-bosque">
          <span>Total estimado</span>
          {Number.isSafeInteger(previewCents) && <Money cents={previewCents} className="text-lg" />}
        </div>
        <DispatchNotice result={result} />
        <button type="submit" className="rc-primary-action w-full" disabled={busy}>
          <PackagePlus className="h-5 w-5" aria-hidden="true" /> {busy ? "Guardando…" : "Crear pedido"}
        </button>
      </form>
    )}
  </section>;
}

function Assignment({ order, routes }: { order: DispatchOrder; routes: DeliveryRoute[] }) {
  const { submit, result, busy } = useDispatchForm(assignDispatchOrder);
  return <form onSubmit={submit} className="mt-3 space-y-2">
    <input name="orderId" type="hidden" value={order.id} />
    <div className="flex flex-wrap items-end gap-2">
      <label className={`${label} w-full max-w-xs`}>Asignar ruta
        <select name="routeId" className={dispatchField} key={order.routeId ?? ""} defaultValue={order.routeId ?? ""} required>
          <option value="" disabled>Selecciona una ruta</option>
          {routes.map((route) => <option key={route.id} value={route.id}>{route.name} · {route.serviceDate}</option>)}
        </select>
      </label>
      <button type="submit" className={secondary} disabled={busy}>{busy ? "Guardando…" : "Asignar"}</button>
    </div>
    <DispatchNotice result={result} />
  </form>;
}

export function DispatchOrders({ orders, products, routes, page, pageCount, count }: {
  orders: DispatchOrder[];
  products: CatalogProduct[];
  routes: DeliveryRoute[];
  page: number;
  pageCount: number;
  count: number;
}) {
  const openRoutes = routes.filter((route) => route.status === "active");
  const routeNames = new Map(routes.map((route) => [route.id, route.name]));

  return <>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
      <NewOrderForm products={products} routes={openRoutes} />
      <section className={box} aria-labelledby="dispatch-orders">
        <h2 id="dispatch-orders" className="text-xl font-bold tracking-tight text-bosque">Pedidos ({count})</h2>
        {orders.length === 0 && <p className="mt-3 text-sm text-tinta/80">Todavía no hay pedidos en esta lista.</p>}
        <ul className="mt-3 divide-y divide-bosque/10">
          {orders.map((order) => (
            <li key={order.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-tinta/75">{order.code} · {order.routeId ? routeNames.get(order.routeId) ?? "Ruta asignada" : "Sin ruta"}</p>
                  <h3 className="mt-1 font-display text-lg font-bold text-bosque">{order.customerLabel}</h3>
                  <p className="text-sm text-tinta/80">{order.addressLabel}</p>
                </div>
                <Money cents={order.totalCents} className="text-lg text-bosque" />
              </div>
              <p className="mt-2 text-sm font-medium text-bosque">{paymentNames[order.paymentStatus]} · {deliveryNames[order.deliveryStatus]}</p>
              {openRoutes.length > 0 && order.paymentStatus === "unpaid" && order.deliveryStatus === "assigned"
                && <Assignment order={order} routes={openRoutes} />}
            </li>
          ))}
        </ul>
        {pageCount > 1 && <nav aria-label="Páginas de pedidos" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          {page > 1 && <Link className={secondary} href={`/admin/orders?pagina=${page - 1}`}>Anterior</Link>}
          <span>Página {page} de {pageCount}</span>
          {page < pageCount && <Link className={secondary} href={`/admin/orders?pagina=${page + 1}`}>Siguiente <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
        </nav>}
      </section>
    </div>

    <section className={`${box} mt-5`} aria-labelledby="dispatch-catalog">
      <h2 id="dispatch-catalog" className="text-xl font-bold tracking-tight text-bosque">Catálogo</h2>
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
        <div className="rounded-xl bg-niebla/60 p-4">
          <h3 className="mb-3 font-bold text-bosque">Nuevo producto</h3>
          <CatalogForm />
        </div>
        <div className="space-y-2">
          {products.length === 0 && <p className="text-sm text-tinta/80">Todavía no hay productos.</p>}
          {products.map((product) => <details key={product.id} className="rounded-xl border border-bosque/10 p-3">
            <summary className="cursor-pointer rounded-lg p-1 text-sm font-semibold text-bosque">
              {product.name} · <Money cents={product.unitPriceCents} />{product.active ? "" : " · Inactivo"}
            </summary>
            <div className="mt-3"><CatalogForm key={`${product.name}-${product.unitPriceCents}-${product.active}`} product={product} /></div>
          </details>)}
        </div>
      </div>
    </section>
  </>;
}
