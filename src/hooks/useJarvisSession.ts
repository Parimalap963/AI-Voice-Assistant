"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [loadingConversation, setLoadingConversation] = useState(false);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { conversations?: ConversationSummary[] };
        setConversations(data.conversations ?? []);
      }
    } catch {
      // Safe no-op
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

    supabase.auth
      .getUser()
      .then(({ data: { user: authUser } }) => {
        if (!mounted) return;
        if (authUser) {
          setUser({
            id: authUser.id,
            email: authUser.email ?? "",
            displayName:
              (authUser.user_metadata?.display_name as string | undefined) ||
              authUser.email?.split("@")[0] ||
              "User",
          });
          void loadConversations();
          void loadProfileAndPreferences();
        } else {
          setUser(null);
          setConversations([]);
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
        setUser({
          id: authUser.id,
          email: authUser.email ?? "",
          displayName:
            (authUser.user_metadata?.display_name as string | undefined) ||
            authUser.email?.split("@")[0] ||
            "User",
        });
        void loadConversations();
        void loadProfileAndPreferences();
      } else {
        setUser(null);
        setConversations([]);
        setActiveConversationId(null);
        setMessages([]);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadConversations, loadProfileAndPreferences]);

  const selectConversation = useCallback(async (conversationId: string) => {
    setLoadingConversation(true);
    try {
      const res = await fetch(`/api/conversations/${conversationId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        conversation: ConversationSummary;
        messages: ChatMessage[];
      };
      setActiveConversationId(data.conversation.id);
      setMessages(
        (data.messages ?? []).map((m) => ({
          ...m,
          language: isSupportedLanguageCode(m.language) ? m.language : DEFAULT_LANGUAGE,
        })),
      );
    } finally {
      setLoadingConversation(false);
    }
  }, []);

  const startNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setMessages([]);
  }, []);

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      const res = await fetch(`/api/conversations/${conversationId}`, {
        method: "DELETE",
      });
      if (!res.ok) return false;
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      return true;
    },
    [activeConversationId],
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
    setUser(null);
    setConversations([]);
    setActiveConversationId(null);
    setMessages([]);
  }, [supabase]);

  return {
    supabase,
    health,
    user,
    authLoading,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messages,
    setMessages,
    preferences,
    updatePreferences,
    setLanguage,
    loadingConversation,
    loadConversations,
    selectConversation,
    startNewConversation,
    deleteConversation,
    signOut,
  };
}
