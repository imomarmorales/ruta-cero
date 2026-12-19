"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, LayoutDashboard, User } from "lucide-react";
import { Logo } from "@/components/Logo";

/**
 * Contenedor Mobile-First (optimizado para 360px–430px en celular y centrado en escritorio).
 */
export function DriverShell({
  children,
  preview = true,
}: {
  children: React.ReactNode;
  preview?: boolean;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-[#E5EAE4] sm:py-6">
      <div className="mx-auto flex min-h-dvh max-w-[440px] flex-col bg-niebla sm:min-h-[820px] sm:rounded-[28px] sm:border sm:border-bosque/15 sm:shadow-xl">
        <header className="flex items-center justify-between gap-3 bg-bosque px-4 py-3 text-niebla sm:rounded-t-[27px]">
          <Link href="/driver" className="inline-flex min-h-[44px] items-center">
            <Logo inverted />
          </Link>
          {preview && (
            <Link
              href="/admin"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-lima hover:bg-white/10"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Administración</span>
            </Link>
          )}
        </header>

        {preview && (
          <p className="border-b border-bosque/10 bg-white px-3 py-1.5 text-center text-xs font-medium text-bosque">
            Datos de demostración
          </p>
        )}

        <main className="min-w-0 flex-1 px-4 pb-8 pt-4">{children}</main>

        <nav
          aria-label="Navegación repartidor"
          className="sticky bottom-0 z-10 grid grid-cols-2 border-t border-bosque/15 bg-white px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:rounded-b-[27px]"
        >
          <Link
            href="/driver"
            aria-current={pathname === "/driver" ? "page" : undefined}
            className="flex min-h-[44px] flex-col items-center justify-center rounded-xl text-xs font-semibold text-bosque aria-[current=page]:bg-niebla"
          >
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            <span>Mi ruta</span>
          </Link>
          <Link
            href="/login"
            className="flex min-h-[44px] flex-col items-center justify-center rounded-xl text-xs font-semibold text-tinta/75 hover:bg-niebla"
          >
            <User className="h-5 w-5" aria-hidden="true" />
            <span>Cuenta</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
