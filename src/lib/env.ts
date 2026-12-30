/**
 * Server-side and public environment configuration helpers.
 * Never throws during static builds; callers check availability explicitly.
 */

export const SERVER_DEFAULTS = {
  sarvamBaseUrl: "https://api.sarvam.ai",
  sttModel: "saaras:v4",
  chatModel: "sarvam-105b-conversations",
  ttsModel: "bulbul:v3",
  ttsSpeaker: "shubh",
  maxHistoryMessages: 16,
  maxAudioBytes: 10 * 1024 * 1024, // 10 MB limit for short voice turns
} as const;

export function getSarvamApiKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getSarvamConfig() {
  const apiKey = getSarvamApiKey();
  return {
    apiKey,
    configured: Boolean(apiKey),
    baseUrl: SERVER_DEFAULTS.sarvamBaseUrl,
    sttModel: process.env.SARVAM_STT_MODEL?.trim() || SERVER_DEFAULTS.sttModel,
    chatModel: process.env.SARVAM_CHAT_MODEL?.trim() || SERVER_DEFAULTS.chatModel,
    ttsModel: process.env.SARVAM_TTS_MODEL?.trim() || SERVER_DEFAULTS.ttsModel,
    ttsSpeaker: process.env.SARVAM_TTS_SPEAKER?.trim() || SERVER_DEFAULTS.ttsSpeaker,
  };
}

export function getMaxHistoryMessages(): number {
  const raw = Number(process.env.JARVIS_MAX_HISTORY_MESSAGES);
  if (Number.isFinite(raw) && raw >= 4 && raw <= 60) {
    return Math.floor(raw);
  }
  return SERVER_DEFAULTS.maxHistoryMessages;
}

export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";

  return {
    url,
    publishableKey,
    configured: Boolean(url && publishableKey),
  };
}

export function getSupabaseSecretKey(): string | null {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  return key && key.length > 0 ? key : null;
}
