import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSupabaseErrorResponse,
  logSupabaseError,
} from "@/lib/supabase/diagnostics";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const uuidSchema = z.string().uuid();
const patchSchema = z.object({
  title: z.string().trim().min(1).max(160),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid conversation ID.", code: "INVALID_ID" },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    logSupabaseError("conversations[id].GET.auth", authError);
  }
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { data: conversation, error: convError } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (convError) {
    logSupabaseError("conversations[id].GET.conversation", convError);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Unable to load conversation.",
        "DB_QUERY_ERROR",
        convError,
      ),
      { status: 500 },
    );
  }

  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation not found.", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  const { data: messages, error: msgError } = await supabase
    .from("messages")
    .select("id, conversation_id, role, content, language, created_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true })
    .limit(100);

  if (msgError) {
    logSupabaseError("conversations[id].GET.messages", msgError);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Failed to load messages.",
        "DB_QUERY_ERROR",
        msgError,
      ),
      { status: 500 },
    );
  }

  return NextResponse.json({
    conversation,
    messages: messages ?? [],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid conversation ID.", code: "INVALID_ID" },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    logSupabaseError("conversations[id].PATCH.auth", authError);
  }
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

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid title.", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("conversations")
    .update({ title: parsed.data.title, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, user_id, title, created_at, updated_at")
    .maybeSingle();

  if (error) {
    logSupabaseError("conversations[id].PATCH.update", error);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Unable to update conversation.",
        "DB_UPDATE_ERROR",
        error,
      ),
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Conversation not found.", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json({ conversation: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid conversation ID.", code: "INVALID_ID" },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    logSupabaseError("conversations[id].DELETE.auth", authError);
  }
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { error } = await supabase
    .from("conversations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    logSupabaseError("conversations[id].DELETE.delete", error);
    return NextResponse.json(
      buildSupabaseErrorResponse(
        "Unable to delete conversation.",
        "DB_DELETE_ERROR",
        error,
      ),
      { status: 500 },
    );
  }

  return NextResponse.json({ deleted: true, id });
}
