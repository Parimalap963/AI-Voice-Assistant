"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import { BULBUL_V3_SPEAKERS } from "@/lib/languages";
import type { ServiceHealth, UserPreferences } from "@/lib/types";
import { LanguageSelector } from "./LanguageSelector";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  health: ServiceHealth | null;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
}

export function SettingsDialog({
  open,
  onClose,
  preferences,
  health,
  onUpdatePreferences,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const speakerId = useId();
  const paceId = useId();
  const autoPlayId = useId();
  const fallbackId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="jarvis-dialog"
    >
      <div className="glass-panel max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700/80 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/12 text-sky-200">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 id={titleId} className="font-display text-lg font-semibold text-slate-100">
              Concierge Settings
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings dialog"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <LanguageSelector
            value={preferences.preferredLanguage}
            onChange={(lang) => {
              void onUpdatePreferences({ preferredLanguage: lang });
            }}
          />

          <div className="space-y-1.5">
            <label htmlFor={speakerId} className="block text-xs font-medium text-slate-300">
              Sarvam Bulbul v3 Voice Speaker
            </label>
            <select
              id={speakerId}
              value={preferences.speaker}
              onChange={(e) => {
                void onUpdatePreferences({ speaker: e.target.value });
              }}
              className="w-full cursor-pointer rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-slate-100"
            >
              {BULBUL_V3_SPEAKERS.map((spk) => (
                <option key={spk.id} value={spk.id}>
                  {spk.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={paceId} className="font-medium text-slate-300">
                Speech Pace
              </label>
              <span className="font-mono text-sky-300 tabular-nums">
                {preferences.pace.toFixed(2)}×
              </span>
            </div>
            <input
              id={paceId}
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={preferences.pace}
              onChange={(e) => {
                void onUpdatePreferences({ pace: Number(e.target.value) });
              }}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
            <label htmlFor={autoPlayId} className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-200">Auto-play Responses</p>
                <p className="text-[11px] text-slate-400">
                  Automatically speak JARVIS replies after generation.
                </p>
              </div>
              <input
                id={autoPlayId}
                type="checkbox"
                checked={preferences.autoPlayTts}
                onChange={(e) => {
                  void onUpdatePreferences({ autoPlayTts: e.target.checked });
                }}
                className="h-4 w-4 cursor-pointer"
              />
            </label>

            <label htmlFor={fallbackId} className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
              <div>
                <p className="text-xs font-medium text-slate-200">
                  Browser Speech Fallback
                </p>
                <p className="text-[11px] text-slate-400">
                  Used transparently for Spanish, French, German, and Japanese where
                  Sarvam TTS is unavailable.
                </p>
              </div>
              <input
                id={fallbackId}
                type="checkbox"
                checked={preferences.allowBrowserSpeechFallback}
                onChange={(e) => {
                  void onUpdatePreferences({
                    allowBrowserSpeechFallback: e.target.checked,
                  });
                }}
                className="h-4 w-4 cursor-pointer"
              />
            </label>
          </div>

          {/* Privacy & Integration Status */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
            <p className="flex items-center gap-1.5 font-medium text-slate-200">
              <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              System &amp; Privacy Status
            </p>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Raw microphone recordings are never persisted permanently; only transcripts
              and explicit preferences are saved when signed in.
            </p>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
              <li>
                Sarvam AI:{" "}
                <span
                  className={
                    health?.sarvamConfigured ? "text-emerald-300" : "text-amber-300"
                  }
                >
                  {health?.sarvamConfigured ? "Configured" : "Pending SARVAM_API_KEY"}
                </span>
              </li>
              <li>
                Supabase:{" "}
                <span
                  className={
                    health?.supabaseConfigured ? "text-emerald-300" : "text-amber-300"
                  }
                >
                  {health?.supabaseConfigured
                    ? "Configured (RLS Enabled)"
                    : "Guest Mode (Pending env vars)"}
                </span>
              </li>
              {health && (
                <li className="text-slate-400">
                  Models: {health.sttModel} · {health.chatModel} · {health.ttsModel}
                </li>
              )}
            </ul>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Link
              href="/settings"
              onClick={onClose}
              className="text-xs text-sky-300 hover:underline"
            >
              Open full settings page →
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-800"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
