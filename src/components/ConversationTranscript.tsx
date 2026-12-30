"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, Volume2 } from "lucide-react";
import { getLanguageConfig } from "@/lib/languages";
import type { ChatMessage, JarvisActionProposal } from "@/lib/types";

interface ConversationTranscriptProps {
  messages: ChatMessage[];
  loadingConversation: boolean;
  onReplayMessage: (message: ChatMessage) => void;
  onExecuteAction: (messageId: string, action: JarvisActionProposal) => void;
}

export function ConversationTranscript({
  messages,
  loadingConversation,
  onReplayMessage,
  onExecuteAction,
}: ConversationTranscriptProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  if (loadingConversation) {
    return (
      <div className="flex flex-1 items-center justify-center py-10 text-sm text-slate-400">
        Retrieving conversation transcript...
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-10 text-center">
        <p className="font-display text-lg font-medium text-slate-200">
          At your service.
        </p>
        <p className="max-w-md text-sm leading-relaxed text-slate-400">
          Speak using the microphone above or type a message below. You may switch
          languages mid-conversation without losing context.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-slate-700/70 bg-slate-900/60 px-3 py-1">
            &ldquo;Introduce yourself, JARVIS.&rdquo;
          </span>
          <span className="rounded-full border border-slate-700/70 bg-slate-900/60 px-3 py-1">
            &ldquo;Open my settings.&rdquo;
          </span>
          <span className="rounded-full border border-slate-700/70 bg-slate-900/60 px-3 py-1">
            &ldquo;What privacy policies apply here?&rdquo;
          </span>
        </div>
      </div>
    );
  }

  return (
    <ol
      className="jarvis-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5"
      aria-label="Conversation transcript"
    >
      {messages.map((msg) => {
        const isUser = msg.role === "user";
        const lang = getLanguageConfig(msg.language);
        const langTag = msg.language.split("-")[0];

        return (
          <li
            key={msg.id}
            className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
          >
            <div className="mb-1 flex items-center gap-2 px-1 text-[11px] text-slate-400">
              <span className="font-mono uppercase tracking-wider text-slate-300">
                {isUser ? "You" : "JARVIS"}
              </span>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {lang.shortLabel}
              </span>
            </div>

            <div
              lang={langTag}
              className={`max-w-[88%] rounded-2xl border px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                isUser
                  ? "border-sky-400/25 bg-sky-500/12 text-sky-50"
                  : "border-slate-700/70 bg-slate-900/80 text-slate-100"
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>

              {!isUser && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2">
                  <button
                    type="button"
                    onClick={() => onReplayMessage(msg)}
                    aria-label={`Play assistant response: ${msg.content.slice(0, 40)}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors hover:bg-sky-500/15"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Listen
                  </button>

                  {msg.spokenSource === "browser_fallback" && (
                    <span className="text-[10px] text-amber-300/90">
                      Browser voice fallback
                    </span>
                  )}
                  {msg.spokenSource === "text_only" && (
                    <span className="text-[10px] text-slate-400">Text only</span>
                  )}
                </div>
              )}

              {msg.proposedAction && (
                <div className="mt-3 rounded-xl border border-amber-300/25 bg-slate-950/75 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                        {msg.proposedAction.requiresConfirmation ? (
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {msg.proposedAction.label}
                      </p>
                      {msg.proposedAction.description && (
                        <p className="mt-1 text-xs text-slate-400">
                          {msg.proposedAction.description}
                        </p>
                      )}
                    </div>

                    {msg.actionStatus === "executed" ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Done
                      </span>
                    ) : msg.actionStatus === "cancelled" ? (
                      <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-400">
                        Cancelled
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onExecuteAction(msg.id, msg.proposedAction!)}
                        className="shrink-0 cursor-pointer rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-sky-500/25"
                      >
                        {msg.proposedAction.requiresConfirmation
                          ? "Review & Confirm"
                          : "Proceed"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </li>
        );
      })}
      <div ref={bottomRef} />
    </ol>
  );
}
