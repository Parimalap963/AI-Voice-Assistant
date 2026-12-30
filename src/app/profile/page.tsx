"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, User } from "lucide-react";
import { JarvisLogo } from "@/components/JarvisLogo";
import { useJarvisSession } from "@/hooks/useJarvisSession";
import { getLanguageConfig } from "@/lib/languages";

export default function ProfilePage() {
  const session = useJarvisSession();
  const displayNameId = useId();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const nameInput =
    draftName ?? session.preferences.displayName ?? session.user?.displayName ?? "";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await session.updatePreferences({ displayName: nameInput.trim() || undefined });
    setDraftName(null);
    setSaved(true);
  };

  const langCfg = getLanguageConfig(session.preferences.preferredLanguage);

  return (
    <div className="jarvis-grid-bg min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <JarvisLogo className="h-8 w-8" />
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-100">
                Profile &amp; Concierge Identity
              </h1>
              <p className="text-xs text-slate-400">
                Manage how JARVIS addresses you and review your account status
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-400/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Console
          </Link>
        </header>

        <main id="jarvis-main" className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-3 border-b border-slate-800/80 pb-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-sky-400/35 bg-sky-500/12 text-sky-200">
              <User className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-100">
                {session.user ? session.user.displayName : "Guest Session"}
              </p>
              <p className="text-xs text-slate-400">
                {session.user
                  ? session.user.email
                  : session.health?.supabaseConfigured
                    ? "Sign in from the Console sidebar to sync preferences securely."
                    : "Configure Supabase env vars to enable persistent accounts."}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={displayNameId} className="block text-xs font-medium text-slate-300">
                Preferred Display Name
              </label>
              <input
                id={displayNameId}
                type="text"
                value={nameInput}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="How should JARVIS address you?"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Default Language</dt>
                <dd className="mt-0.5 font-medium text-slate-200">
                  {langCfg.name} ({langCfg.code})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Selected Speaker</dt>
                <dd className="mt-0.5 font-mono text-slate-200">
                  {session.preferences.speaker}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Saved Conversations</dt>
                <dd className="mt-0.5 font-mono text-slate-200">
                  {session.user ? session.conversations.length : "Guest (not persisted)"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Speech Pace</dt>
                <dd className="mt-0.5 font-mono text-slate-200">
                  {session.preferences.pace.toFixed(2)}×
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between pt-2">
              <div className="text-xs text-emerald-300">
                {saved && (
                  <span className="inline-flex items-center gap-1.5" role="status">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Preferences updated.
                  </span>
                )}
              </div>

              <button
                type="submit"
                className="cursor-pointer rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2 text-xs font-semibold text-sky-50 hover:bg-sky-500/30"
              >
                Save Preferences
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
