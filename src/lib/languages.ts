import type { LanguageConfig, SupportedLanguageCode } from "./types";

/**
 * Central language configuration module for JARVIS.
 *
 * Sarvam compatibility verified directly against https://docs.sarvam.ai:
 * - Speech-to-Text (`saaras:v4`): 22 Indian languages + English (en-IN).
 *   Does NOT support Spanish, French, German, or Japanese.
 * - Chat Completions (`sarvam-105b-conversations`): 10 Indian languages + English.
 *   Does NOT officially target Spanish, French, German, or Japanese.
 * - Text-to-Speech (`bulbul:v3` / `bulbul:v4-flash`): 11 languages (10 Indian languages + en-IN).
 *   Does NOT support Spanish, French, German, or Japanese.
 */

export const DEFAULT_LANGUAGE: SupportedLanguageCode = "en-IN";

export const BULBUL_V3_SPEAKERS = [
  { id: "shubh", label: "Shubh (Default · Composed)", gender: "male" },
  { id: "aditya", label: "Aditya (Warm · Articulated)", gender: "male" },
  { id: "kabir", label: "Kabir (Deep · Calm)", gender: "male" },
  { id: "ratan", label: "Ratan (Crisp · Executive)", gender: "male" },
  { id: "dev", label: "Dev (Balanced · Conversational)", gender: "male" },
  { id: "ritu", label: "Ritu (Refined · Clear)", gender: "female" },
  { id: "priya", label: "Priya (Polished · Friendly)", gender: "female" },
  { id: "ishita", label: "Ishita (Expressive · Smooth)", gender: "female" },
  { id: "simran", label: "Simran (Poised · Concierge)", gender: "female" },
] as const;

export const SUPPORTED_LANGUAGES: readonly LanguageConfig[] = [
  {
    code: "en-IN",
    name: "English",
    nativeName: "English",
    shortLabel: "EN",
    bcp47BrowserFallback: "en-GB",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "hi-IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    shortLabel: "HI",
    bcp47BrowserFallback: "hi-IN",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "te-IN",
    name: "Telugu",
    nativeName: "తెలుగు",
    shortLabel: "TE",
    bcp47BrowserFallback: "te-IN",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "ta-IN",
    name: "Tamil",
    nativeName: "தமிழ்",
    shortLabel: "TA",
    bcp47BrowserFallback: "ta-IN",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "kn-IN",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    shortLabel: "KN",
    bcp47BrowserFallback: "kn-IN",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "ml-IN",
    name: "Malayalam",
    nativeName: "മലയാളം",
    shortLabel: "ML",
    bcp47BrowserFallback: "ml-IN",
    sarvamSttSupported: true,
    sarvamChatSupported: true,
    sarvamTtsSupported: true,
    defaultSpeaker: "shubh",
    compatibilityNote: "Verified end-to-end with Sarvam saaras:v4, sarvam-105b-conversations, and bulbul:v3.",
  },
  {
    code: "es-ES",
    name: "Spanish",
    nativeName: "Español",
    shortLabel: "ES",
    bcp47BrowserFallback: "es-ES",
    sarvamSttSupported: false,
    sarvamChatSupported: false,
    sarvamTtsSupported: false,
    defaultSpeaker: "shubh",
    compatibilityNote:
      "Not supported by Sarvam STT (saaras:v4) or TTS (bulbul:v3). Uses text input with optional browser Speech Synthesis fallback.",
  },
  {
    code: "fr-FR",
    name: "French",
    nativeName: "Français",
    shortLabel: "FR",
    bcp47BrowserFallback: "fr-FR",
    sarvamSttSupported: false,
    sarvamChatSupported: false,
    sarvamTtsSupported: false,
    defaultSpeaker: "shubh",
    compatibilityNote:
      "Not supported by Sarvam STT (saaras:v4) or TTS (bulbul:v3). Uses text input with optional browser Speech Synthesis fallback.",
  },
  {
    code: "de-DE",
    name: "German",
    nativeName: "Deutsch",
    shortLabel: "DE",
    bcp47BrowserFallback: "de-DE",
    sarvamSttSupported: false,
    sarvamChatSupported: false,
    sarvamTtsSupported: false,
    defaultSpeaker: "shubh",
    compatibilityNote:
      "Not supported by Sarvam STT (saaras:v4) or TTS (bulbul:v3). Uses text input with optional browser Speech Synthesis fallback.",
  },
  {
    code: "ja-JP",
    name: "Japanese",
    nativeName: "日本語",
    shortLabel: "JA",
    bcp47BrowserFallback: "ja-JP",
    sarvamSttSupported: false,
    sarvamChatSupported: false,
    sarvamTtsSupported: false,
    defaultSpeaker: "shubh",
    compatibilityNote:
      "Not supported by Sarvam STT (saaras:v4) or TTS (bulbul:v3). Uses text input with optional browser Speech Synthesis fallback.",
  },
] as const;

const LANGUAGE_MAP = new Map<SupportedLanguageCode, LanguageConfig>(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang]),
);

const VALID_SPEAKER_IDS = new Set<string>(BULBUL_V3_SPEAKERS.map((s) => s.id));

export function isSupportedLanguageCode(value: unknown): value is SupportedLanguageCode {
  return typeof value === "string" && LANGUAGE_MAP.has(value as SupportedLanguageCode);
}

export function getLanguageConfig(code: string | null | undefined): LanguageConfig {
  if (code && isSupportedLanguageCode(code)) {
    return LANGUAGE_MAP.get(code)!;
  }
  return LANGUAGE_MAP.get(DEFAULT_LANGUAGE)!;
}

export function isValidBulbulV3Speaker(speaker: unknown): speaker is string {
  return typeof speaker === "string" && VALID_SPEAKER_IDS.has(speaker);
}

export function getSarvamVoiceLanguages(): LanguageConfig[] {
  return SUPPORTED_LANGUAGES.filter((l) => l.sarvamSttSupported && l.sarvamTtsSupported);
}
