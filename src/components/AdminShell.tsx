"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ClipboardCheck,
  LayoutDashboard,
  Package,
  Smartphone,
  Truck,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { DEMO_BUSINESS_NAME } from "@/lib/demo-data";

const NAV_ITEMS = [
  { href: "/admin", label: "Inicio", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Pedidos", icon: Package },
  { href: "/admin/routes", label: "Rutas", icon: Truck },
  { href: "/admin/settlements/route-norte", label: "Liquidaciones", icon: ClipboardCheck },
  { href: "/admin/incidents", label: "Incidencias", icon: AlertTriangle },
];

export function AdminShell({
  title,
  subtitle,
  children,
  preview = true,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  preview?: boolean;
}) {
  const pathname = usePathname();
  const navigation = preview ? NAV_ITEMS : NAV_ITEMS.filter((item) => !item.href.startsWith("/admin/settlements/"));

  return (
    <div className="min-h-screen bg-niebla lg:flex">
      {/* Sidebar Desktop */}
      <aside className="rc-route-surface border-b border-bosque/10 text-niebla lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 lg:border-b lg:border-white/10">
          <Link href="/">
            <Logo inverted />
          </Link>
          {preview && <Link
            href="/driver"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-lima lg:hidden"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>App Móvil</span>
          </Link>}
        </div>

        <div className="hidden px-5 py-3 text-xs text-niebla/70 lg:block">
          <p className="font-semibold text-niebla">{preview ? DEMO_BUSINESS_NAME : "Administración"}</p>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:gap-1 lg:px-3 lg:py-2"
        >
          {navigation.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href.split("/").slice(0, 3).join("/"))
                  || (!preview && item.href === "/admin/routes" && pathname.startsWith("/admin/settlements/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-lima text-bosque font-semibold"
                    : "text-niebla/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {preview && <div className="hidden border-t border-white/10 p-4 lg:block">
          <Link
            href="/driver"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-lima/40 bg-white/5 px-3 py-2 text-xs font-semibold text-lima hover:bg-white/10"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Cambiar a Vista Repartidor</span>
          </Link>
        </div>}
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        {preview && <div className="border-b border-bosque/10 bg-white px-4 py-2 text-center text-xs text-bosque">
          <strong>Datos de demostración</strong> · {DEMO_BUSINESS_NAME}
        </div>}

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-bosque sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-tinta/75">{subtitle}</p>}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
