"use client";

import { useId } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { JarvisLogo } from "@/components/JarvisLogo";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useJarvisSession } from "@/hooks/useJarvisSession";
import { BULBUL_V3_SPEAKERS, SUPPORTED_LANGUAGES } from "@/lib/languages";

export default function SettingsPage() {
  const session = useJarvisSession();
  const speakerId = useId();
  const paceId = useId();
  const autoPlayId = useId();
  const fallbackId = useId();

  return (
    <div className="jarvis-grid-bg min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <JarvisLogo className="h-8 w-8" />
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-100">
                Concierge Settings
              </h1>
              <p className="text-xs text-slate-400">
                Voice, language compatibility, and privacy controls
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

        <main id="jarvis-main" className="space-y-6">
          <section className="glass-panel space-y-5 rounded-2xl p-6">
            <h2 className="font-display text-base font-medium text-slate-100">
              Voice &amp; Language Preferences
            </h2>

            <LanguageSelector
              value={session.preferences.preferredLanguage}
              onChange={(lang) => {
                void session.updatePreferences({ preferredLanguage: lang });
              }}
            />

            <div className="space-y-1.5">
              <label htmlFor={speakerId} className="block text-xs font-medium text-slate-300">
                Sarvam Bulbul v3 Speaker
              </label>
              <select
                id={speakerId}
                value={session.preferences.speaker}
                onChange={(e) => {
                  void session.updatePreferences({ speaker: e.target.value });
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-slate-100"
              >
                {BULBUL_V3_SPEAKERS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor={paceId} className="font-medium text-slate-300">
                  Speech Pace
                </label>
                <span className="font-mono text-sky-300 tabular-nums">
                  {session.preferences.pace.toFixed(2)}×
                </span>
              </div>
              <input
                id={paceId}
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={session.preferences.pace}
                onChange={(e) => {
                  void session.updatePreferences({ pace: Number(e.target.value) });
                }}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <label htmlFor={autoPlayId} className="flex cursor-pointer items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-200">Auto-play Responses</p>
                  <p className="text-[11px] text-slate-400">
                    Speak assistant replies automatically once generated.
                  </p>
                </div>
                <input
                  id={autoPlayId}
                  type="checkbox"
                  checked={session.preferences.autoPlayTts}
                  onChange={(e) => {
                    void session.updatePreferences({ autoPlayTts: e.target.checked });
                  }}
                  className="h-4 w-4"
                />
              </label>

              <label htmlFor={fallbackId} className="flex cursor-pointer items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-200">
                    Browser Speech Synthesis Fallback
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Optional fallback for languages outside Sarvam TTS coverage.
                  </p>
                </div>
                <input
                  id={fallbackId}
                  type="checkbox"
                  checked={session.preferences.allowBrowserSpeechFallback}
                  onChange={(e) => {
                    void session.updatePreferences({
                      allowBrowserSpeechFallback: e.target.checked,
                    });
                  }}
                  className="h-4 w-4"
                />
              </label>
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-base font-medium text-slate-100">
              Verified Language Compatibility Matrix
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Validated against Sarvam AI documentation (saaras:v4, sarvam-105b-conversations,
              bulbul:v3).
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="visually-hidden">
                  Sarvam AI language support by capability
                </caption>
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Language
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Code
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Sarvam STT
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Sarvam Chat
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      Sarvam TTS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <tr key={lang.code}>
                      <td className="py-2.5 pr-4 text-slate-200">
                        {lang.name}{" "}
                        <span className="text-slate-500">({lang.nativeName})</span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-400">{lang.code}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={
                            lang.sarvamSttSupported ? "text-emerald-300" : "text-amber-300"
                          }
                        >
                          {lang.sarvamSttSupported ? "Verified" : "Unsupported"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={
                            lang.sarvamChatSupported ? "text-emerald-300" : "text-amber-300"
                          }
                        >
                          {lang.sarvamChatSupported ? "Verified" : "Best-effort"}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span
                          className={
                            lang.sarvamTtsSupported ? "text-emerald-300" : "text-amber-300"
                          }
                        >
                          {lang.sarvamTtsSupported ? "Verified" : "Fallback"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6 text-xs leading-relaxed text-slate-400">
            <h2 className="flex items-center gap-2 font-display text-sm font-medium text-slate-200">
              <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              Privacy &amp; Audio Handling
            </h2>
            <p className="mt-2">
              Private microphone recordings are processed transiently for speech-to-text and
              are never stored permanently by default. Authenticated accounts store only
              transcripts and explicit user preferences protected by Supabase Row Level
              Security.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
