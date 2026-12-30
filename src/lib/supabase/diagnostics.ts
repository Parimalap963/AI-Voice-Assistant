/**
 * Safe Supabase diagnostic helpers for server routes.
 * Never logs secrets, API keys, cookies, tokens, or message contents.
 */

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

const isDev = process.env.NODE_ENV !== "production";

export function logSupabaseError(
  operation: string,
  error: SupabaseErrorLike | null | undefined,
): void {
  if (!error) return;
  console.error(`[Supabase:${operation}]`, {
    code: error.code ?? "UNKNOWN",
    message: error.message ?? "Unknown Supabase error",
    details: error.details ?? null,
    hint: error.hint ?? null,
  });
}

export function getSupabaseActionableHint(
  error: SupabaseErrorLike | null | undefined,
): string | undefined {
  if (!error) return undefined;
  switch (error.code) {
    case "42501":
      return "Database permission denied (42501). Run supabase/schema.sql in the Supabase SQL Editor to apply GRANT privileges and RLS policies.";
    case "PGRST205":
      return "Required table is missing from Supabase schema cache (PGRST205). Run supabase/schema.sql in the Supabase SQL Editor.";
    case "PGRST204":
    case "42703":
      return "Database table is missing an expected column (42703/PGRST204). Run the latest supabase/schema.sql migration in the Supabase SQL Editor.";
    default:
      return error.hint ?? undefined;
  }
}

export function buildSupabaseErrorResponse(
  fallbackMessage: string,
  code: string,
  error: SupabaseErrorLike | null | undefined,
) {
  const hint = getSupabaseActionableHint(error);
  return {
    error: hint && isDev ? `${fallbackMessage} ${hint}` : fallbackMessage,
    code,
    ...(isDev && error
      ? {
          diagnostic: {
            pgCode: error.code ?? null,
            message: error.message ?? null,
            hint: hint ?? null,
          },
        }
      : {}),
  };
}
