import type { ReactNode } from "react";
import { DriverDemoOrdersProvider } from "@/components/DriverDemoOrders";

export const dynamic = "force-dynamic";

export default function DriverLayout({ children }: { children: ReactNode }) {
  return <DriverDemoOrdersProvider>{children}</DriverDemoOrdersProvider>;
}
