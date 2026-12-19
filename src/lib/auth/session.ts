import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseServiceClient } from "@/lib/supabase/server";
import type { ActorContext } from "@/lib/payments/types";

/**
 * Resuelve el actor autenticado desde la sesión Supabase y su membresía activa en DB.
 * Nunca confía en role ni business_id enviados desde el navegador.
 */
export async function getAuthenticatedActor(): Promise<ActorContext | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // Las mutaciones de cookie se manejan en middleware/login
      },
    },
  });

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const admin = getSupabaseServiceClient();
  const { data: membership } = await admin
    .from("memberships")
    .select("business_id, role, active")
    .eq("user_id", user.id)
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return null;
  }

  return {
    userId: user.id,
    businessId: membership.business_id as string,
    role: membership.role as "admin" | "driver",
  };
}
