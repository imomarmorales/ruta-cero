import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasSupabaseServerConfig } from "@/lib/env";

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Cliente Supabase server-only con service_role.
 * Usar exclusivamente en Route Handlers / servicios de servidor tras validar pertenencia y rol.
 */
export function getSupabaseServiceClient(): SupabaseClient {
  if (!hasSupabaseServerConfig()) {
    throw new Error("MISSING_SUPABASE_SERVER_CONFIG");
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return cachedAdminClient;
}
