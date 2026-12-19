"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { AlertTriangle, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setErrorMsg("Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createBrowserClient(url, anonKey);
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErrorMsg("Credenciales inválidas o cuenta no autorizada.");
        return;
      }
      router.replace("/driver");
      router.refresh();
    } catch {
      setErrorMsg("No fue posible conectar con Supabase Auth.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-niebla px-4 py-10">
      <div className="w-full max-w-md rounded-card border border-bosque/15 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo />
          <h1 className="mt-4 font-display text-xl font-bold text-bosque">
            Acceso a Ruta Cero
          </h1>
          <p className="mt-1 text-xs text-tinta/75">
            Inicia sesión con tu cuenta de administrador o repartidor.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-peligro/40 bg-peligro/10 p-3 text-xs text-peligro"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-bosque">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 bg-white px-3.5 text-sm text-tinta focus:border-esmeralda focus:outline-none focus:ring-2 focus:ring-esmeralda/30"
              placeholder="usuario@negocio.mx"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-bosque">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 bg-white px-3.5 text-sm text-tinta focus:border-esmeralda focus:outline-none focus:ring-2 focus:ring-esmeralda/30"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-bosque px-4 py-3 text-sm font-semibold text-niebla hover:bg-bosque/90 focus:outline-none focus:ring-2 focus:ring-esmeralda disabled:opacity-60"
          >
            <Lock className="h-4 w-4 text-lima" aria-hidden="true" />
            <span>{loading ? "Verificando..." : "Entrar"}</span>
          </button>
        </form>
      </div>
    </main>
  );
}
