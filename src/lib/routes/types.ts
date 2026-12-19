import type { OrderPaymentStatus } from "@/lib/payments/types";

export interface RouteOrder {
  id: string;
  code: string;
  routeId: string;
  customerLabel: string;
  addressLabel: string;
  totalCents: number;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: "assigned" | "in_transit" | "delivered" | "failed" | "cancelled";
  isDemoTest: boolean;
  items: { productName: string; quantity: number; unitPriceCents: number }[];
  notes?: string;
}

export interface DeliveryRoute {
  id: string;
  name: string;
  serviceDate: string;
  status: "draft" | "active" | "closing" | "closed";
}

export interface RouteSettlementSummary {
  digitalCents: number;
  expectedCashCents: number;
  openIncidents: number;
  orderCount: number;
  pendingCount: number;
  events: Pick<RouteOrder, "id" | "customerLabel" | "paymentStatus" | "totalCents">[];
}

export interface RouteReceipt {
  closedAt: string;
  expectedCashCents: number;
  receivedCashCents: number;
  digitalCents: number;
}
