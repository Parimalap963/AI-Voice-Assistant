"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_LANGUAGE, isSupportedLanguageCode } from "@/lib/languages";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ChatMessage,
  ConversationSummary,
  ServiceHealth,
  SupportedLanguageCode,
  UserPreferences,
} from "@/lib/types";

const DEFAULT_PREFERENCES: UserPreferences = {
  preferredLanguage: DEFAULT_LANGUAGE,
  speaker: "shubh",
  pace: 1.0,
  autoPlayTts: true,
  allowBrowserSpeechFallback: true,
};

export interface AuthUserSummary {
  id: string;
  email: string;
  displayName: string;
}

export function useJarvisSession() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(supabase));
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationIdState] = useState<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const lastHydratedUserIdRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const setActiveConversationId = useCallback((id: string | null) => {
    activeConversationIdRef.current = id;
    setActiveConversationIdState(id);
  }, []);

  const loadConversations = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch("/api/conversations", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        conversations?: ConversationSummary[];
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        const message =
          data.error || `Unable to load conversation history (${res.status}).`;
        setHistoryError(message);
        if (process.env.NODE_ENV !== "production") {
          console.warn("[JARVIS:history]", { status: res.status, code: data.code, message });
        }
        return;
      }
      setConversations(data.conversations ?? []);
    } catch {
      setHistoryError("Network error while loading conversation history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadProfileAndPreferences = useCallback(async () => {
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        profile?: { display_name?: string; preferred_language?: string };
        preferences?: Array<{
          preference_key: string;
          preference_value: { value?: unknown };
        }>;
      };

      const prefMap = new Map<string, unknown>();
      for (const item of data.preferences ?? []) {
        prefMap.set(item.preference_key, item.preference_value?.value);
      }

      setPreferences((prev) => ({
        preferredLanguage: isSupportedLanguageCode(data.profile?.preferred_language)
          ? data.profile!.preferred_language
          : prev.preferredLanguage,
        speaker:
          typeof prefMap.get("speaker") === "string"
            ? (prefMap.get("speaker") as string)
            : prev.speaker,
        pace:
          typeof prefMap.get("pace") === "number"
            ? (prefMap.get("pace") as number)
            : prev.pace,
        autoPlayTts:
          typeof prefMap.get("autoPlayTts") === "boolean"
            ? (prefMap.get("autoPlayTts") as boolean)
            : prev.autoPlayTts,
        allowBrowserSpeechFallback:
          typeof prefMap.get("allowBrowserSpeechFallback") === "boolean"
            ? (prefMap.get("allowBrowserSpeechFallback") as boolean)
            : prev.allowBrowserSpeechFallback,
        displayName: data.profile?.display_name || prev.displayName,
      }));
    } catch {
      // Safe no-op
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ServiceHealth>) : null))
      .then((data) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {
        // Keep UI responsive even if health check briefly fails
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    const hydrateSignedInUser = (authUser: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    }) => {
      setUser({
        id: authUser.id,
        email: authUser.email ?? "",
        displayName:
          (authUser.user_metadata?.display_name as string | undefined) ||
          authUser.email?.split("@")[0] ||
          "User",
      });
      if (lastHydratedUserIdRef.current !== authUser.id) {
        lastHydratedUserIdRef.current = authUser.id;
        void loadConversations();
        void loadProfileAndPreferences();
      }
    };

    supabase.auth
      .getUser()
      .then(({ data: { user: authUser }, error }) => {
        if (!mounted) return;
        if (error && process.env.NODE_ENV !== "production") {
          console.warn("[JARVIS:auth]", { message: error.message });
        }
        if (authUser) {
          hydrateSignedInUser(authUser);
        } else {
          lastHydratedUserIdRef.current = null;
          setUser(null);
          setConversations([]);
          setHistoryError(null);
        }
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const authUser = session?.user;
      if (authUser) {
        hydrateSignedInUser(authUser);
      } else {
        lastHydratedUserIdRef.current = null;
        setUser(null);
        setConversations([]);
        setHistoryError(null);
        setActiveConversationId(null);
        setMessages([]);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadConversations, loadProfileAndPreferences, setActiveConversationId]);

  const selectConversation = useCallback(
    async (conversationId: string) => {
      setLoadingConversation(true);
      setHistoryError(null);
      try {
        const res = await fetch(`/api/conversations/${conversationId}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => ({}))) as {
          conversation?: ConversationSummary;
          messages?: ChatMessage[];
          error?: string;
          code?: string;
        };
        if (!res.ok || !data.conversation) {
          setHistoryError(
            data.error || `Could not open conversation (${res.status}).`,
          );
          if (process.env.NODE_ENV !== "production") {
            console.warn("[JARVIS:selectConversation]", {
              status: res.status,
              code: data.code,
              error: data.error,
            });
          }
          return;
        }
        setActiveConversationId(data.conversation.id);
        setMessages(
          (data.messages ?? []).map((m) => ({
            ...m,
            language: isSupportedLanguageCode(m.language)
              ? m.language
              : DEFAULT_LANGUAGE,
          })),
        );
      } catch {
        setHistoryError("Network error while loading conversation messages.");
      } finally {
        setLoadingConversation(false);
      }
    },
    [setActiveConversationId],
  );

  const startNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setMessages([]);
    setHistoryError(null);
  }, [setActiveConversationId]);

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      const res = await fetch(`/api/conversations/${conversationId}`, {
        method: "DELETE",
      });
      if (!res.ok) return false;
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationIdRef.current === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      return true;
    },
    [setActiveConversationId],
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => ({ ...prev, ...patch }));
      if (user) {
        await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }).catch(() => {});
      }
    },
    [user],
  );

  const setLanguage = useCallback(
    (lang: SupportedLanguageCode) => {
      void updatePreferences({ preferredLanguage: lang });
    },
    [updatePreferences],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    lastHydratedUserIdRef.current = null;
    setUser(null);
    setConversations([]);
    setHistoryError(null);
    setActiveConversationId(null);
    setMessages([]);
  }, [supabase, setActiveConversationId]);

  return {
    supabase,
    health,
    user,
    authLoading,
    conversations,
    activeConversationId,
    activeConversationIdRef,
    setActiveConversationId,
    messages,
    setMessages,
    preferences,
    updatePreferences,
    setLanguage,
    loadingConversation,
    historyLoading,
    historyError,
    loadConversations,
    selectConversation,
    startNewConversation,
    deleteConversation,
    signOut,
  };
}
