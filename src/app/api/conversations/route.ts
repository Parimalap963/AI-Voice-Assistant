import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSupabaseErrorResponse,
  logSupabaseError,
} from "@/lib/supabase/diagnostics";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
});

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "Supabase is not configured on this server.",
        code: "SUPABASE_NOT_CONFIGURED",
        conversations: [],
      },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    logSupabaseError("conversations.GET.auth", authError);
  }
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    logSupabaseError("conversations.GET.select", error);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Unable to load conversations.",
        "DB_QUERY_ERROR",
        error,
      ),
      { status: 500 },
    );
  }

  return NextResponse.json({ conversations: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "Supabase is not configured on this server.",
        code: "SUPABASE_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    logSupabaseError("conversations.POST.auth", authError);
  }
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text) rawBody = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsed = createConversationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid conversation title.", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("conversations")
    .insert({
      user_id: user.id,
      title: parsed.data.title || "New Conversation",
    })
    .select("id, user_id, title, created_at, updated_at")
    .single();

  if (error || !data) {
    logSupabaseError("conversations.POST.insert", error);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Failed to create conversation.",
        "DB_INSERT_ERROR",
        error,
      ),
      { status: 500 },
    );
  }

  return NextResponse.json({ conversation: data }, { status: 201 });
}
