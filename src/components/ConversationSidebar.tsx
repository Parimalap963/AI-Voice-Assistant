"use client";

import Link from "next/link";
import {
  LogIn,
  LogOut,
  MessageSquarePlus,
  Settings,
  Trash2,
  User,
  X,
} from "lucide-react";
import type { AuthUserSummary } from "@/hooks/useJarvisSession";
import type { ConversationSummary } from "@/lib/types";
import { JarvisLogo } from "./JarvisLogo";

interface ConversationSidebarProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  user: AuthUserSummary | null;
  supabaseConfigured: boolean;
  historyLoading: boolean;
  historyError: string | null;
  onRetryHistory: () => void;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (conv: ConversationSummary) => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function ConversationSidebar({
  open,
  onClose,
  conversations,
  activeConversationId,
  user,
  supabaseConfigured,
  historyLoading,
  historyError,
  onRetryHistory,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onOpenAuth,
  onOpenSettings,
  onSignOut,
}: ConversationSidebarProps) {
  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <button
          type="button"
          aria-label="Close conversation history drawer"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        aria-label="Conversation history and navigation"
        className={`glass-panel fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800/80 transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <JarvisLogo className="h-8 w-8" />
            <div>
              <p className="font-display text-sm font-semibold tracking-[0.18em] text-slate-100">
                JARVIS
              </p>
              <p className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                Digital Concierge
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* New conversation CTA */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              onNewConversation();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/12 px-3.5 py-2.5 text-xs font-medium text-sky-100 transition-colors hover:bg-sky-500/20"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            New Conversation
          </button>
        </div>

        {/* History list */}
        <div className="jarvis-scroll flex-1 overflow-y-auto px-3 pb-3">
          <p className="px-2 pb-2 font-mono text-[10px] tracking-widest text-slate-500 uppercase">
            History
          </p>

          {!supabaseConfigured ? (
            <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs leading-relaxed text-slate-400">
              Running in guest session mode. Add Supabase environment variables to
              save conversations securely across sessions.
            </p>
          ) : !user ? (
            <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs leading-relaxed text-slate-400">
              Sign in to access your private, RLS-protected conversation history.
            </p>
          ) : historyError ? (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-100"
            >
              <p>{historyError}</p>
              <button
                type="button"
                onClick={onRetryHistory}
                className="cursor-pointer rounded-lg border border-rose-300/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-500/25"
              >
                Retry
              </button>
            </div>
          ) : historyLoading ? (
            <p className="px-2 py-3 text-xs text-slate-400">
              Loading conversation history...
            </p>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-500">
              No saved conversations yet. Start speaking or typing to begin.
            </p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <li key={conv.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onClose();
                      }}
                      className={`flex-1 cursor-pointer truncate rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? "bg-sky-500/15 text-sky-100"
                          : "text-slate-300 hover:bg-slate-800/70"
                      }`}
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv)}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="cursor-pointer rounded-md p-1.5 text-slate-500 opacity-70 transition-opacity hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Navigation footer */}
        <nav
          aria-label="Account and settings"
          className="space-y-1 border-t border-slate-800/80 p-3"
        >
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition-colors hover:bg-slate-800/70"
          >
            <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
            Concierge Settings
          </button>

          <Link
            href="/profile"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition-colors hover:bg-slate-800/70"
          >
            <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
            Profile
          </Link>

          {user ? (
            <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-200">
                  {user.displayName}
                </p>
                <p className="truncate text-[10px] text-slate-500">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400/40"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {supabaseConfigured ? "Sign In / Register" : "Account Setup"}
            </button>
          )}
        </nav>
      </aside>
    </>
  );
}
