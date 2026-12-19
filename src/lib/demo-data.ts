/**
 * Datos ficticios de demostración para previsualización de UI cuando Supabase
 * aún no está conectado. Ningún pago aquí es real ni sustituye webhooks de Pey.
 */

export interface DemoProduct {
  id: string;
  name: string;
  unitPriceCents: number;
}

export interface DemoOrderItem {
  productName: string;
  quantity: number;
  unitPriceCents: number;
}

export interface DemoOrder {
  id: string;
  code: string;
  routeId: string;
  customerLabel: string;
  addressLabel: string;
  totalCents: number;
  paymentStatus: "unpaid" | "awaiting" | "codi_paid" | "cash_recorded" | "review";
  deliveryStatus: "assigned" | "in_transit" | "delivered" | "failed" | "cancelled";
  isDemoTest: boolean;
  items: DemoOrderItem[];
  notes?: string;
}

export interface DemoRoute {
  id: string;
  name: string;
  driverName: string;
  serviceDate: string;
  status: "draft" | "active" | "closing" | "closed";
  ordersCount: number;
  deliveredCount: number;
  digitalCents: number;
  expectedCashCents: number;
  openIncidents: number;
}

export interface DemoIncident {
  id: string;
  orderCode: string;
  routeName: string;
  code: "overpayment_second_tx" | "late_payment" | "failed_delivery_paid";
  title: string;
  description: string;
  amountCents: number;
  status: "open" | "resolved";
  createdAt: string;
}

export const DEMO_BUSINESS_NAME = "Purificadora Demo Ruta Cero";

export const DEMO_PRODUCTS: DemoProduct[] = [
  { id: "prod-1", name: "Garrafón 20L Agua Purificada", unitPriceCents: 4000 },
  { id: "prod-2", name: "Garrafón 10L Agua Purificada", unitPriceCents: 2500 },
  { id: "prod-3", name: "Caja 24 Botellas 500ml", unitPriceCents: 13000 },
  { id: "prod-4", name: "Prueba Técnica CoDi ($0.01)", unitPriceCents: 1 },
];

export const DEMO_ROUTES: DemoRoute[] = [
  {
    id: "route-norte",
    name: "Ruta Norte — Mañana",
    driverName: "Carlos Mendoza",
    serviceDate: "2026-12-09",
    status: "active",
    ordersCount: 4,
    deliveredCount: 2,
    digitalCents: 12000,
    expectedCashCents: 8000,
    openIncidents: 0,
  },
  {
    id: "route-centro",
    name: "Ruta Centro — Vespertina",
    driverName: "Lucía Herrera",
    serviceDate: "2026-12-09",
    status: "closing",
    ordersCount: 3,
    deliveredCount: 3,
    digitalCents: 24000,
    expectedCashCents: 12000,
    openIncidents: 1,
  },
];

export const DEMO_ORDERS: DemoOrder[] = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    code: "RC-1001",
    routeId: "route-norte",
    customerLabel: "Tienda La Esquina (Demo)",
    addressLabel: "Calle Ficticia 100, Col. Narvarte, CDMX",
    totalCents: 12000,
    paymentStatus: "unpaid",
    deliveryStatus: "in_transit",
    isDemoTest: false,
    items: [{ productName: "Garrafón 20L Agua Purificada", quantity: 3, unitPriceCents: 4000 }],
    notes: "Tocar timbre azul. Paga preferentemente con CoDi.",
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    code: "RC-1002",
    routeId: "route-norte",
    customerLabel: "Prueba Técnica G1 ($0.01)",
    addressLabel: "Av. Demo 200, Col. Del Valle, CDMX",
    totalCents: 1,
    paymentStatus: "unpaid",
    deliveryStatus: "assigned",
    isDemoTest: true,
    items: [{ productName: "Prueba Técnica CoDi ($0.01)", quantity: 1, unitPriceCents: 1 }],
    notes: "Pedido de validación real Gate G1 (no reembolsable).",
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    code: "RC-1003",
    routeId: "route-norte",
    customerLabel: "Café El Bosque (Demo)",
    addressLabel: "Eje 5 Sur 45, Col. Nápoles, CDMX",
    totalCents: 12000,
    paymentStatus: "codi_paid",
    deliveryStatus: "delivered",
    isDemoTest: false,
    items: [{ productName: "Garrafón 20L Agua Purificada", quantity: 3, unitPriceCents: 4000 }],
  },
  {
    id: "33333333-3333-4333-8333-333333333304",
    code: "RC-1004",
    routeId: "route-norte",
    customerLabel: "Consultorio Dental Sur (Demo)",
    addressLabel: "Av. Insurgentes Ficticia 812, CDMX",
    totalCents: 8000,
    paymentStatus: "cash_recorded",
    deliveryStatus: "delivered",
    isDemoTest: false,
    items: [{ productName: "Garrafón 20L Agua Purificada", quantity: 2, unitPriceCents: 4000 }],
  },
];

export const DEMO_INCIDENTS: DemoIncident[] = [
  {
    id: "inc-001",
    orderCode: "RC-0987",
    routeName: "Ruta Centro — Vespertina",
    code: "late_payment",
    title: "Pago CoDi recibido después de expiración local",
    description:
      "El cliente escaneó el QR tras vencer la ventana de 10 minutos. El webhook firmado fue conservado para conciliación manual antes de cerrar ruta.",
    amountCents: 8000,
    status: "open",
    createdAt: "Hoy · 16:42 CDMX",
  },
  {
    id: "inc-002",
    orderCode: "RC-0962",
    routeName: "Ruta Norte — Ayer",
    code: "overpayment_second_tx",
    title: "Segundo pago detectado en mismo QR (sobrepago)",
    description:
      "Se recibió un segundo transactionId distinto para un QR ya liquidado. No se duplicó la entrega; resuelto mediante contacto directo del comercio.",
    amountCents: 12000,
    status: "resolved",
    createdAt: "Ayer · 14:15 CDMX",
  },
];

export function getDemoOrderById(id: string): DemoOrder {
  return DEMO_ORDERS.find((o) => o.id === id) ?? DEMO_ORDERS[0];
}

export function getDemoRouteById(id: string): DemoRoute {
  return DEMO_ROUTES.find((r) => r.id === id) ?? DEMO_ROUTES[0];
}
