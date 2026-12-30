import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig, getSupabaseSecretKey } from "../env";

/**
 * Privileged server-only Supabase client using SUPABASE_SECRET_KEY.
 * Only use when explicitly required for administrative server tasks;
 * standard user requests MUST use createSupabaseServerClient() so RLS applies.
 */
export function createSupabaseAdminClient() {
  const { url } = getSupabasePublicConfig();
  const secretKey = getSupabaseSecretKey();
  if (!url || !secretKey) {
    return null;
  }
  return createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
