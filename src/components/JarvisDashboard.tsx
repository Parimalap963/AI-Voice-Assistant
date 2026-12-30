"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Menu, Send, Settings, Sparkles } from "lucide-react";
import { useJarvisSession } from "@/hooks/useJarvisSession";
import { useVoiceEngine } from "@/hooks/useVoiceEngine";
import { getLanguageConfig } from "@/lib/languages";
import type {
  ChatMessage,
  ConversationSummary,
  JarvisActionProposal,
  SupportedLanguageCode,
} from "@/lib/types";
import { ActionConfirmationDialog } from "./ActionConfirmationDialog";
import { AuthDialog } from "./AuthDialog";
import { ConversationSidebar } from "./ConversationSidebar";
import { ConversationTranscript } from "./ConversationTranscript";
import { JarvisCoreOrb } from "./JarvisCoreOrb";
import { LanguageSelector } from "./LanguageSelector";
import { SettingsDialog } from "./SettingsDialog";
import { VoiceControls } from "./VoiceControls";

export function JarvisDashboard() {
  const router = useRouter();
  const textInputId = useId();
  const session = useJarvisSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [pendingAction, setPendingAction] = useState<{
    messageId: string;
    action: JarvisActionProposal;
  } | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const sendingChatRef = useRef(false);
  const voiceRef = useRef<ReturnType<typeof useVoiceEngine> | null>(null);

  const sendUserMessage = useCallback(
    async (rawText: string, languageOverride?: SupportedLanguageCode) => {
      const content = rawText.trim();
      if (!content || sendingChatRef.current) return;

      const activeLang = languageOverride ?? session.preferences.preferredLanguage;
      sendingChatRef.current = true;
      setLastFailedText(null);
      setStatusNotice(null);

      // Interrupt any active speech before starting a new turn
      voiceRef.current?.stopPlayback();
      voiceRef.current?.setThinkingState();

      const currentConversationId = session.user
        ? session.activeConversationIdRef.current
        : null;

      const tempUserMsg: ChatMessage = {
        id: `local-user-${Date.now()}`,
        conversation_id: currentConversationId ?? "guest",
        role: "user",
        content,
        language: activeLang,
        created_at: new Date().toISOString(),
      };

      const historySnapshot = session.messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-16)
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

      session.setMessages((prev) => [...prev, tempUserMsg]);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: content,
            language: activeLang,
            conversationId: currentConversationId,
            currentPage: "/",
            history: session.user ? undefined : historySnapshot,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          language?: SupportedLanguageCode;
          conversationId?: string | null;
          persisted?: boolean;
          persistenceWarning?: string;
          action?: JarvisActionProposal | null;
          assistantMessageId?: string;
          createdAt?: string;
          error?: string;
          retryable?: boolean;
        };

        if (!res.ok || !data.reply) {
          setLastFailedText(content);
          voiceRef.current?.setExternalError(
            data.error || "JARVIS could not reply just now. Please try again.",
          );
          return;
        }

        if (
          data.conversationId &&
          data.conversationId !== session.activeConversationIdRef.current
        ) {
          session.setActiveConversationId(data.conversationId);
          void session.loadConversations();
        } else if (data.conversationId && data.persisted) {
          void session.loadConversations();
        }

        if (data.persistenceWarning) {
          setStatusNotice(data.persistenceWarning);
        }

        let spokenSource: "sarvam" | "browser_fallback" | "text_only" = "text_only";
        if (session.preferences.autoPlayTts && voiceRef.current) {
          spokenSource = await voiceRef.current.speakText(
            data.reply,
            data.language ?? activeLang,
          );
        } else {
          voiceRef.current?.setIdleState();
        }

        const assistantMsg: ChatMessage = {
          id: data.assistantMessageId ?? `local-asst-${Date.now()}`,
          conversation_id: data.conversationId ?? "guest",
          role: "assistant",
          content: data.reply,
          language: data.language ?? activeLang,
          created_at: data.createdAt ?? new Date().toISOString(),
          proposedAction: data.action ?? null,
          actionStatus: data.action ? "pending" : undefined,
          spokenSource,
        };

        session.setMessages((prev) => [...prev, assistantMsg]);
      } catch {
        setLastFailedText(content);
        voiceRef.current?.setExternalError(
          "Connection interrupted while contacting JARVIS. Please retry.",
        );
      } finally {
        sendingChatRef.current = false;
      }
    },
    [session],
  );

  const voice = useVoiceEngine({
    language: session.preferences.preferredLanguage,
    speaker: session.preferences.speaker,
    pace: session.preferences.pace,
    autoPlayTts: session.preferences.autoPlayTts,
    allowBrowserSpeechFallback: session.preferences.allowBrowserSpeechFallback,
    onTranscriptReady: async (transcript) => {
      await sendUserMessage(transcript, session.preferences.preferredLanguage);
    },
  });

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  const executeValidatedAction = useCallback(
    async (messageId: string, action: JarvisActionProposal) => {
      const markStatus = (status: "executed" | "cancelled" | "failed") => {
        if (!messageId) return;
        session.setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: status } : m)),
        );
      };

      if (action.type === "navigate" || action.type === "open_settings" || action.type === "open_profile") {
        markStatus("executed");
        if (action.destination === "/settings") {
          setSettingsOpen(true);
        } else {
          router.push(action.destination);
        }
        setStatusNotice(`Navigated to ${action.destination}.`);
        return;
      }

      if (action.type === "new_conversation") {
        markStatus("executed");
        session.startNewConversation();
        setStatusNotice("Started a fresh conversation.");
        return;
      }

      if (action.type === "delete_conversation") {
        const targetId =
          action.destination !== "current"
            ? action.destination
            : session.activeConversationId;
        if (!targetId) {
          markStatus("failed");
          setStatusNotice("No saved conversation is currently active.");
          return;
        }
        const ok = await session.deleteConversation(targetId);
        markStatus(ok ? "executed" : "failed");
        setStatusNotice(ok ? "Conversation deleted." : "Could not delete conversation.");
        return;
      }

      if (action.type === "update_settings" && action.payload) {
        const patch: Record<string, string | number | boolean> = {};
        if (typeof action.payload.pace === "number") patch.pace = action.payload.pace;
        if (typeof action.payload.speaker === "string")
          patch.speaker = action.payload.speaker;
        if (typeof action.payload.autoPlayTts === "boolean")
          patch.autoPlayTts = action.payload.autoPlayTts;
        if (typeof action.payload.allowBrowserSpeechFallback === "boolean")
          patch.allowBrowserSpeechFallback = action.payload.allowBrowserSpeechFallback;

        await session.updatePreferences(patch);
        markStatus("executed");
        setStatusNotice("Concierge settings updated.");
        return;
      }

      markStatus("executed");
      setStatusNotice(`Completed: ${action.label}`);
    },
    [router, session],
  );

  const handleActionTrigger = useCallback(
    (messageId: string, action: JarvisActionProposal) => {
      if (action.requiresConfirmation) {
        setPendingAction({ messageId, action });
      } else {
        void executeValidatedAction(messageId, action);
      }
    },
    [executeValidatedAction],
  );

  const handleOrbPrimaryAction = useCallback(() => {
    if (voice.voiceState === "LISTENING") {
      voice.stopListening();
    } else if (voice.voiceState === "PROCESSING" || voice.voiceState === "THINKING") {
      voice.cancelActiveOperation();
    } else if (voice.voiceState === "SPEAKING") {
      voice.stopPlayback();
      void voice.startListening();
    } else {
      voice.clearError();
      void voice.startListening();
    }
  }, [voice]);

  const handleRetry = useCallback(() => {
    if (lastFailedText) {
      void sendUserMessage(lastFailedText);
      return;
    }
    if (voice.retryPayload?.kind === "tts" && voice.retryPayload.text) {
      void voice.speakText(voice.retryPayload.text, voice.retryPayload.language);
      return;
    }
    if (voice.retryPayload?.kind === "stt" && voice.retryPayload.audioBlob) {
      voice.clearError();
      void voice.startListening();
      return;
    }
    voice.clearError();
  }, [lastFailedText, sendUserMessage, voice]);

  const handleDeleteConversationRequest = useCallback((conv: ConversationSummary) => {
    setPendingAction({
      messageId: "",
      action: {
        type: "delete_conversation",
        destination: conv.id,
        label: `Delete "${conv.title}"`,
        description:
          "This permanently removes the conversation transcript from your Supabase account.",
        requiresConfirmation: true,
      },
    });
  }, []);

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = textInput.trim();
    if (!value) return;
    setTextInput("");
    void sendUserMessage(value);
  };

  // Keyboard shortcut: Escape cancels active speech/recording when dialogs aren't open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !settingsOpen && !authOpen && !pendingAction) {
        if (voice.voiceState !== "IDLE") {
          voice.cancelActiveOperation();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authOpen, pendingAction, settingsOpen, voice]);

  const activeLangCfg = getLanguageConfig(session.preferences.preferredLanguage);
  const canRetry = Boolean(lastFailedText || voice.retryPayload);

  return (
    <MotionConfig reducedMotion="user">
      <div className="jarvis-grid-bg flex min-h-screen w-full">
        <ConversationSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          conversations={session.conversations}
          activeConversationId={session.activeConversationId}
          user={session.user}
          supabaseConfigured={Boolean(session.health?.supabaseConfigured)}
          historyLoading={session.historyLoading}
          historyError={session.historyError}
          onRetryHistory={() => {
            void session.loadConversations();
          }}
          onSelectConversation={(id) => {
            void session.selectConversation(id);
          }}
          onNewConversation={session.startNewConversation}
          onDeleteConversation={handleDeleteConversationRequest}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSignOut={() => {
            void session.signOut();
          }}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="glass-panel flex items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open conversation history"
                className="cursor-pointer rounded-lg border border-slate-700/80 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <div>
                <h1 className="font-display text-base font-semibold tracking-wider text-slate-100 sm:text-lg">
                  JARVIS Console
                </h1>
                <p className="hidden text-[11px] text-slate-400 sm:block">
                  Intelligence with elegance. Assistance without boundaries.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <LanguageSelector
                value={session.preferences.preferredLanguage}
                onChange={session.setLanguage}
                compact
              />
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open concierge settings"
                className="cursor-pointer rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-300 transition-colors hover:border-sky-400/50 hover:text-sky-200"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Main console workspace */}
          <main
            id="jarvis-main"
            className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6"
          >
            {/* Setup banner if Sarvam API key isn't configured yet */}
            {session.health && !session.health.sarvamConfigured && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-100"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    Configure <code className="font-mono text-amber-200">SARVAM_API_KEY</code>{" "}
                    in <code className="font-mono text-amber-200">.env.local</code> to
                    activate live Sarvam AI STT, chat, and TTS.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="cursor-pointer font-medium text-amber-200 underline underline-offset-2"
                >
                  Check Status
                </button>
              </div>
            )}

            {/* Selected language compatibility hint when outside Sarvam voice set */}
            {!activeLangCfg.sarvamSttSupported && (
              <div
                role="status"
                className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-4 py-2 text-xs text-sky-100"
              >
                <strong>{activeLangCfg.name}:</strong> {activeLangCfg.compatibilityNote}
              </div>
            )}

            {/* Voice Orb Card */}
            <section
              aria-label="Voice interaction hub"
              className="glass-panel flex flex-col items-center gap-4 rounded-3xl px-4 py-7 sm:py-9"
            >
              <JarvisCoreOrb
                voiceState={voice.voiceState}
                audioLevels={voice.audioLevels}
                recordingSeconds={voice.recordingSeconds}
                onPrimaryAction={handleOrbPrimaryAction}
              />

              <VoiceControls
                voiceState={voice.voiceState}
                playback={voice.playback}
                canRetry={canRetry}
                onPause={voice.pausePlayback}
                onResume={voice.resumePlayback}
                onStop={voice.stopPlayback}
                onRetry={handleRetry}
                onCancel={voice.cancelActiveOperation}
              />

              {voice.errorMessage && (
                <p
                  role="alert"
                  className="max-w-lg rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-2.5 text-center text-xs text-rose-100"
                >
                  {voice.errorMessage}
                </p>
              )}

              {statusNotice && !voice.errorMessage && (
                <p
                  role="status"
                  className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs text-emerald-200"
                >
                  {statusNotice}
                </p>
              )}
            </section>

            {/* Transcript + Text Fallback */}
            <section
              aria-label="Conversation"
              className="glass-panel flex min-h-[22rem] flex-1 flex-col overflow-hidden rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-3">
                <p className="font-mono text-[11px] tracking-widest text-slate-400 uppercase">
                  Transcript · {activeLangCfg.name}
                </p>
                <span className="font-mono text-[10px] text-slate-500">
                  {session.user ? "Cloud Synced (RLS)" : "Guest Session"}
                </span>
              </div>

              <ConversationTranscript
                messages={session.messages}
                loadingConversation={session.loadingConversation}
                onReplayMessage={(msg) => {
                  void voice.speakText(msg.content, msg.language);
                }}
                onExecuteAction={handleActionTrigger}
              />

              <form
                onSubmit={handleTextSubmit}
                className="flex items-center gap-2 border-t border-slate-800/80 bg-slate-950/50 p-3 sm:p-4"
              >
                <label htmlFor={textInputId} className="visually-hidden">
                  Type a message to JARVIS
                </label>
                <input
                  id={textInputId}
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={`Message JARVIS in ${activeLangCfg.name}...`}
                  className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim() || voice.voiceState === "THINKING"}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 text-xs font-semibold text-sky-50 transition-colors hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </section>
          </main>
        </div>

        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          preferences={session.preferences}
          health={session.health}
          onUpdatePreferences={session.updatePreferences}
        />

        <AuthDialog
          open={authOpen}
          supabase={session.supabase}
          onClose={() => setAuthOpen(false)}
        />

        <ActionConfirmationDialog
          action={pendingAction?.action ?? null}
          onConfirm={(action) => {
            const msgId = pendingAction?.messageId ?? "";
            setPendingAction(null);
            void executeValidatedAction(msgId, action);
          }}
          onCancel={() => {
            if (pendingAction?.messageId) {
              session.setMessages((prev) =>
                prev.map((m) =>
                  m.id === pendingAction.messageId
                    ? { ...m, actionStatus: "cancelled" }
                    : m,
                ),
              );
            }
            setPendingAction(null);
          }}
        />
      </div>
    </MotionConfig>
  );
}
