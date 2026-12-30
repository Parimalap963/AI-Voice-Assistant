import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLanguageCode, isValidBulbulV3Speaker } from "@/lib/languages";
import { logSupabaseError } from "@/lib/supabase/diagnostics";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  preferredLanguage: z.string().optional(),
  speaker: z.string().optional(),
  pace: z.number().min(0.7).max(1.5).optional(),
  autoPlayTts: z.boolean().optional(),
  allowBrowserSpeechFallback: z.boolean().optional(),
});

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const [{ data: profile, error: profileErr }, { data: preferences, error: prefsErr }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, display_name, preferred_language, created_at")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_preferences")
        .select("preference_key, preference_value, updated_at")
        .eq("user_id", user.id),
    ]);

  if (profileErr) {
    logSupabaseError("profile.GET.profiles", profileErr);
  }
  if (prefsErr) {
    logSupabaseError("profile.GET.user_preferences", prefsErr);
  }

  return NextResponse.json({
    profile: profile ?? {
      id: user.id,
      display_name: user.email?.split("@")[0] ?? "User",
      preferred_language: "en-IN",
    },
    preferences: preferences ?? [],
  });
}

export async function PATCH(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body.", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile update.", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const profilePatch: Record<string, string> = {};
  if (parsed.data.displayName) {
    profilePatch.display_name = parsed.data.displayName;
  }
  if (parsed.data.preferredLanguage && isSupportedLanguageCode(parsed.data.preferredLanguage)) {
    profilePatch.preferred_language = parsed.data.preferredLanguage;
  }

  if (Object.keys(profilePatch).length > 0) {
    const { error: upsertProfileErr } = await supabase.from("profiles").upsert({
      id: user.id,
      ...profilePatch,
    });
    if (upsertProfileErr) {
      logSupabaseError("profile.PATCH.profiles", upsertProfileErr);
    }
  }

  const prefUpserts: Array<{
    user_id: string;
    preference_key: string;
    preference_value: Record<string, string | number | boolean>;
    updated_at: string;
  }> = [];
  const now = new Date().toISOString();

  if (parsed.data.speaker && isValidBulbulV3Speaker(parsed.data.speaker)) {
    prefUpserts.push({
      user_id: user.id,
      preference_key: "speaker",
      preference_value: { value: parsed.data.speaker },
      updated_at: now,
    });
  }
  if (typeof parsed.data.pace === "number") {
    prefUpserts.push({
      user_id: user.id,
      preference_key: "pace",
      preference_value: { value: parsed.data.pace },
      updated_at: now,
    });
  }
  if (typeof parsed.data.autoPlayTts === "boolean") {
    prefUpserts.push({
      user_id: user.id,
      preference_key: "autoPlayTts",
      preference_value: { value: parsed.data.autoPlayTts },
      updated_at: now,
    });
  }
  if (typeof parsed.data.allowBrowserSpeechFallback === "boolean") {
    prefUpserts.push({
      user_id: user.id,
      preference_key: "allowBrowserSpeechFallback",
      preference_value: { value: parsed.data.allowBrowserSpeechFallback },
      updated_at: now,
    });
  }

  if (prefUpserts.length > 0) {
    const { error: upsertPrefsErr } = await supabase
      .from("user_preferences")
      .upsert(prefUpserts, { onConflict: "user_id,preference_key" });
    if (upsertPrefsErr) {
      logSupabaseError("profile.PATCH.user_preferences", upsertPrefsErr);
    }
  }

  return NextResponse.json({ saved: true });
}
