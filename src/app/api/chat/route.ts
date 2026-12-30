import { NextResponse } from "next/server";
import { z } from "zod";
import { validateActionProposal } from "@/lib/actions";
import { getMaxHistoryMessages, getSarvamConfig, getSupabasePublicConfig } from "@/lib/env";
import { buildJarvisSystemPrompt } from "@/lib/jarvis-prompt";
import { DEFAULT_LANGUAGE, getLanguageConfig, isSupportedLanguageCode } from "@/lib/languages";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { generateChatWithSarvam, SarvamApiError, type SarvamChatMessage } from "@/lib/sarvam";
import { parseStructuredAssistantOutput } from "@/lib/speech-text";
import {
  buildSupabaseErrorResponse,
  getSupabaseActionableHint,
  logSupabaseError,
} from "@/lib/supabase/diagnostics";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupportedLanguageCode } from "@/lib/types";
import { buildWebsiteContext } from "@/lib/website-context";

export const runtime = "nodejs";
export const maxDuration = 30;

const historyItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty.").max(2500),
  language: z.string().optional(),
  conversationId: z.string().uuid().optional().nullable(),
  currentPage: z.string().trim().max(120).optional(),
  /** Used only for stateless guest sessions when Supabase is unconfigured or user is signed out */
  history: z.array(historyItemSchema).max(40).optional(),
});

function deriveTitle(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim();
  if (clean.length <= 48) return clean;
  return `${clean.slice(0, 45).trimEnd()}...`;
}

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const limit = checkRateLimit(`chat:${clientId}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: "Too many messages sent in a short time. Please pause briefly.",
        code: "RATE_LIMITED",
        retryable: true,
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON", retryable: false },
      { status: 400 },
    );
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid chat request.",
        code: "VALIDATION_ERROR",
        retryable: false,
      },
      { status: 400 },
    );
  }

  const language: SupportedLanguageCode = isSupportedLanguageCode(parsed.data.language)
    ? parsed.data.language
    : DEFAULT_LANGUAGE;
  const langConfig = getLanguageConfig(language);
  const maxHistory = getMaxHistoryMessages();
  const sarvamCfg = getSarvamConfig();
  const supabaseCfg = getSupabasePublicConfig();

  const supabase = await createSupabaseServerClient();
  let user: { id: string; email?: string | null } | null = null;
  let userDisplayName: string | undefined;
  let userPreferencesSummary: string | undefined;
  let persistedConversationId: string | null = null;
  let contextMessages: SarvamChatMessage[] = [];

  if (supabase) {
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) {
      logSupabaseError("chat.auth", authError);
    }
    user = authUser;
  }

  // Authenticated persistence flow (strictly scoped by auth.uid() + RLS)
  if (supabase && user) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("display_name, preferred_language")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      logSupabaseError("chat.profiles.select", profileError);
    } else if (profile?.display_name) {
      userDisplayName = profile.display_name;
    }

    const { data: prefs, error: prefsError } = await supabase
      .from("user_preferences")
      .select("preference_key, preference_value")
      .eq("user_id", user.id)
      .limit(20);

    if (prefsError) {
      logSupabaseError("chat.user_preferences.select", prefsError);
    } else if (prefs && prefs.length > 0) {
      userPreferencesSummary = prefs
        .map((p) => `- ${p.preference_key}: ${JSON.stringify(p.preference_value)}`)
        .join("\n");
    }

    if (parsed.data.conversationId) {
      // Explicitly verify ownership before loading messages
      const { data: conv, error: convErr } = await supabase
        .from("conversations")
        .select("id")
        .eq("id", parsed.data.conversationId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (convErr) {
        logSupabaseError("chat.conversations.verify", convErr);
        return NextResponse.json(
          {
            ...buildSupabaseErrorResponse(
              "Could not verify the conversation record.",
              "DB_QUERY_ERROR",
              convErr,
            ),
            retryable: true,
          },
          { status: 500 },
        );
      }

      if (!conv) {
        return NextResponse.json(
          {
            error: "Conversation not found or you do not have access to it.",
            code: "CONVERSATION_FORBIDDEN",
            retryable: false,
          },
          { status: 404 },
        );
      }
      persistedConversationId = conv.id;

      const { data: recentRows, error: recentErr } = await supabase
        .from("messages")
        .select("role, content")
        .eq("conversation_id", conv.id)
        .order("created_at", { ascending: false })
        .limit(maxHistory);

      if (recentErr) {
        logSupabaseError("chat.messages.history", recentErr);
      } else if (recentRows) {
        contextMessages = recentRows
          .reverse()
          .filter((r) => r.role === "user" || r.role === "assistant")
          .map((r) => ({ role: r.role as "user" | "assistant", content: r.content }));
      }
    } else {
      const { data: newConv, error: createErr } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          title: deriveTitle(parsed.data.message),
        })
        .select("id")
        .single();

      if (createErr || !newConv) {
        logSupabaseError("chat.conversations.insert", createErr);
        return NextResponse.json(
          {
            ...buildSupabaseErrorResponse(
              "Could not create a conversation record. Verify your Supabase schema and RLS policies.",
              "DB_CREATE_ERROR",
              createErr,
            ),
            retryable: true,
          },
          { status: 500 },
        );
      }
      persistedConversationId = newConv.id;
    }
  } else {
    // Guest session mode: strictly uses client-supplied transient context, never touches DB
    const guestHistory = parsed.data.history ?? [];
    contextMessages = guestHistory
      .slice(-maxHistory)
      .map((m) => ({ role: m.role, content: m.content }));
  }

  const websiteContext = buildWebsiteContext({
    currentPage: parsed.data.currentPage || "/",
    sarvamConfigured: sarvamCfg.configured,
    supabaseConfigured: supabaseCfg.configured,
  });

  const systemPrompt = buildJarvisSystemPrompt({
    language,
    websiteContext,
    userDisplayName,
    userPreferencesSummary,
  });

  const messagesForModel: SarvamChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...contextMessages,
    { role: "user", content: parsed.data.message },
  ];

  try {
    const completion = await generateChatWithSarvam({
      messages: messagesForModel,
      sessionAffinityId: persistedConversationId ?? user?.id,
      maxTokens: 700,
      temperature: 0.55,
    });

    const parsedTurn = parseStructuredAssistantOutput(completion.content);
    const reply =
      parsedTurn.spokenReply ||
      "My apologies, I seem to have misplaced my words. Would you mind asking that again?";
    const action = validateActionProposal(parsedTurn.rawAction);

    let savedUserMessageId: string | undefined;
    let savedAssistantMessageId: string | undefined;
    let persisted = false;
    let persistenceWarning: string | undefined;
    const nowIso = new Date().toISOString();

    if (supabase && user && persistedConversationId) {
      const { data: insertedRows, error: msgInsertErr } = await supabase
        .from("messages")
        .insert([
          {
            conversation_id: persistedConversationId,
            role: "user",
            content: parsed.data.message,
            language,
          },
          {
            conversation_id: persistedConversationId,
            role: "assistant",
            content: reply,
            language,
          },
        ])
        .select("id, role");

      if (msgInsertErr) {
        logSupabaseError("chat.messages.insert", msgInsertErr);
        persistenceWarning =
          getSupabaseActionableHint(msgInsertErr) ??
          "Messages could not be saved to Supabase.";
      } else if (insertedRows && insertedRows.length > 0) {
        persisted = true;
        savedUserMessageId = insertedRows.find((r) => r.role === "user")?.id;
        savedAssistantMessageId = insertedRows.find((r) => r.role === "assistant")?.id;
      }
    }

    return NextResponse.json({
      reply,
      language,
      model: completion.model,
      conversationId: persistedConversationId,
      persisted,
      ...(persistenceWarning ? { persistenceWarning } : {}),
      action,
      sarvamTtsSupported: langConfig.sarvamTtsSupported,
      userMessageId: savedUserMessageId,
      assistantMessageId: savedAssistantMessageId,
      createdAt: nowIso,
    });
  } catch (error: unknown) {
    console.error("JARVIS API request failed:", {
      type: error instanceof Error ? error.name : "UnknownError",
    });

    if (error instanceof SarvamApiError) {
      return NextResponse.json(
        {
          success: false,
          error: "The AI service could not process your request.",
          code: "SARVAM_API_ERROR",
          retryable: error.retryable,
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "Something went wrong. Please try again.",
        code: "INTERNAL_ERROR",
        retryable: true,
      },
      { status: 500 },
    );
  }
}
