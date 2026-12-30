"use client";

import { useId } from "react";
import { Globe } from "lucide-react";
import { SUPPORTED_LANGUAGES, getLanguageConfig } from "@/lib/languages";
import type { SupportedLanguageCode } from "@/lib/types";

interface LanguageSelectorProps {
  value: SupportedLanguageCode;
  onChange: (lang: SupportedLanguageCode) => void;
  compact?: boolean;
}

export function LanguageSelector({
  value,
  onChange,
  compact = false,
}: LanguageSelectorProps) {
  const selectId = useId();
  const active = getLanguageConfig(value);
  const fullSarvamSupport = active.sarvamSttSupported && active.sarvamTtsSupported;

  return (
    <div className={compact ? "flex items-center gap-2" : "flex flex-col gap-1.5"}>
      <label
        htmlFor={selectId}
        className={
          compact
            ? "visually-hidden"
            : "flex items-center gap-1.5 text-xs font-medium text-slate-300"
        }
      >
        <Globe className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
        Active Language
      </label>

      <div className="relative flex items-center">
        <Globe
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-sky-300"
          aria-hidden="true"
        />
        <select
          id={selectId}
          value={value}
          onChange={(e) => onChange(e.target.value as SupportedLanguageCode)}
          className="cursor-pointer rounded-xl border border-slate-700/80 bg-slate-900/90 py-2 pr-8 pl-8 text-xs font-medium text-slate-100 transition-colors hover:border-sky-400/50"
        >
          <optgroup label="Verified Sarvam AI Voice (STT + Chat + TTS)">
            {SUPPORTED_LANGUAGES.filter((l) => l.sarvamSttSupported).map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </optgroup>
          <optgroup label="Text / Browser Fallback (Not in Sarvam STT/TTS)">
            {SUPPORTED_LANGUAGES.filter((l) => !l.sarvamSttSupported).map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} ({lang.nativeName}) — Text/Fallback
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {!compact && (
        <p
          className={`text-[11px] leading-snug ${
            fullSarvamSupport ? "text-emerald-300/85" : "text-amber-300/90"
          }`}
        >
          {fullSarvamSupport
            ? "Verified end-to-end with Sarvam AI voice."
            : active.compatibilityNote}
        </p>
      )}
    </div>
  );
}
