"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DEMO_ORDERS, type DemoOrder } from "@/lib/demo-data";

type DemoOrderStatus = Pick<DemoOrder, "paymentStatus" | "deliveryStatus">;

const DriverDemoOrdersContext = createContext<{
  orders: DemoOrder[];
  updateOrderStatus: (id: string, status: Partial<DemoOrderStatus>) => void;
} | null>(null);

export function DriverDemoOrdersProvider({ children }: { children: ReactNode }) {
  const [orders, setOrders] = useState(DEMO_ORDERS);

  function updateOrderStatus(id: string, status: Partial<DemoOrderStatus>) {
    setOrders((current) => current.map((order) => order.id === id ? { ...order, ...status } : order));
  }

  return (
    <DriverDemoOrdersContext.Provider value={{ orders, updateOrderStatus }}>
      {children}
    </DriverDemoOrdersContext.Provider>
  );
}

export function useDriverDemoOrders() {
  const route = useContext(DriverDemoOrdersContext);
  if (!route) throw new Error("DriverDemoOrdersProvider is required");
  return route;
}
