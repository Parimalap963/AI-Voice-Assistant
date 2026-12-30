import { getSarvamConfig } from "./env";
import { getLanguageConfig, isValidBulbulV3Speaker } from "./languages";
import type { SupportedLanguageCode } from "./types";

/**
 * Official Sarvam AI REST client (server-side only).
 * Verified endpoints & models from https://docs.sarvam.ai:
 * - STT:  POST https://api.sarvam.ai/speech-to-text         (model: saaras:v4)
 * - Chat: POST https://api.sarvam.ai/v2/chat/completions    (model: sarvam-105b-conversations)
 * - TTS:  POST https://api.sarvam.ai/text-to-speech         (model: bulbul:v3)
 */

export class SarvamApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(message: string, status: number, code: string, retryable = false) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

const REQUEST_TIMEOUT_MS = 28_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new SarvamApiError(
        "Sarvam AI took too long to respond. Please try again.",
        504,
        "SARVAM_TIMEOUT",
        true,
      );
    }
    throw new SarvamApiError(
      "Unable to reach Sarvam AI right now. Please try again shortly.",
      502,
      "SARVAM_NETWORK_ERROR",
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseSafeErrorStatus(status: number, context: string): SarvamApiError {
  if (status === 401 || status === 403) {
    return new SarvamApiError(
      "Sarvam AI authentication failed. Please verify SARVAM_API_KEY on the server.",
      502,
      "SARVAM_AUTH_ERROR",
      false,
    );
  }
  if (status === 429) {
    return new SarvamApiError(
      "Sarvam AI rate limit reached. Please pause a moment and try again.",
      429,
      "SARVAM_RATE_LIMITED",
      true,
    );
  }
  if (status >= 500) {
    return new SarvamApiError(
      `Sarvam AI ${context} is temporarily unavailable.`,
      502,
      "SARVAM_UPSTREAM_ERROR",
      true,
    );
  }
  return new SarvamApiError(
    `Sarvam AI rejected the ${context} request.`,
    400,
    "SARVAM_BAD_REQUEST",
    false,
  );
}

export interface SttResult {
  transcript: string;
  languageCode: string | null;
  languageProbability: number | null;
  requestId: string | null;
  model: string;
}

function normalizeSarvamAudioMime(rawType: string, fileName: string): string {
  const base = rawType.split(";")[0]?.trim().toLowerCase() || "";
  if (base === "video/webm" || base === "audio/webm") return "audio/webm";
  if (base === "audio/x-wav" || base === "audio/wave" || base === "audio/wav") {
    return "audio/wav";
  }
  if (base === "audio/mp3" || base === "audio/mpeg") return "audio/mpeg";
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "audio/mp4") {
    return "audio/mp4";
  }
  if (base === "audio/opus" || base === "audio/ogg") return "audio/ogg";
  if (base === "audio/aac") return "audio/aac";
  if (base === "audio/flac") return "audio/flac";

  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith(".wav")) return "audio/wav";
  if (lowerName.endsWith(".mp3")) return "audio/mpeg";
  if (lowerName.endsWith(".m4a") || lowerName.endsWith(".mp4")) return "audio/mp4";
  if (lowerName.endsWith(".ogg") || lowerName.endsWith(".opus")) return "audio/ogg";
  if (lowerName.endsWith(".aac")) return "audio/aac";
  if (lowerName.endsWith(".flac")) return "audio/flac";
  return "audio/webm";
}

export async function transcribeWithSarvam(params: {
  audioBlob: Blob;
  fileName: string;
  language: SupportedLanguageCode;
}): Promise<SttResult> {
  const cfg = getSarvamConfig();
  if (!cfg.apiKey) {
    throw new SarvamApiError(
      "Sarvam AI is not configured yet. Add SARVAM_API_KEY to enable speech recognition.",
      503,
      "SARVAM_NOT_CONFIGURED",
      false,
    );
  }

  const langConfig = getLanguageConfig(params.language);
  if (!langConfig.sarvamSttSupported) {
    throw new SarvamApiError(
      `${langConfig.name} speech-to-text is not supported by Sarvam ${cfg.sttModel}. Please switch to a verified Indian language or English, or use the text input.`,
      422,
      "UNSUPPORTED_STT_LANGUAGE",
      false,
    );
  }

  // Strip codec suffixes like ";codecs=opus" because Sarvam validates exact MIME types.
  const cleanMime = normalizeSarvamAudioMime(params.audioBlob.type || "", params.fileName);
  const bytes = await params.audioBlob.arrayBuffer();
  const normalizedBlob = new Blob([bytes], { type: cleanMime });

  const formData = new FormData();
  formData.append("file", normalizedBlob, params.fileName);
  formData.append("model", cfg.sttModel);
  formData.append("mode", "transcribe");
  formData.append("language_code", langConfig.code);

  const response = await fetchWithTimeout(`${cfg.baseUrl}/speech-to-text`, {
    method: "POST",
    headers: {
      "api-subscription-key": cfg.apiKey,
    },
    body: formData,
  });

  if (!response.ok) {
    throw parseSafeErrorStatus(response.status, "speech-to-text");
  }

  const data = (await response.json()) as {
    transcript?: string;
    language_code?: string | null;
    language_probability?: number | null;
    request_id?: string | null;
  };

  return {
    transcript: (data.transcript ?? "").trim(),
    languageCode: data.language_code ?? null,
    languageProbability:
      typeof data.language_probability === "number" ? data.language_probability : null,
    requestId: data.request_id ?? null,
    model: cfg.sttModel,
  };
}

export interface SarvamChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatResult {
  content: string;
  model: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export async function generateChatWithSarvam(params: {
  messages: SarvamChatMessage[];
  sessionAffinityId?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<ChatResult> {
  const cfg = getSarvamConfig();
  if (!cfg.apiKey) {
    throw new SarvamApiError(
      "Sarvam AI is not configured yet. Add SARVAM_API_KEY to enable conversations.",
      503,
      "SARVAM_NOT_CONFIGURED",
      false,
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "api-subscription-key": cfg.apiKey,
  };

  if (params.sessionAffinityId) {
    headers["x-session-affinity"] = params.sessionAffinityId;
  }

  const response = await fetchWithTimeout(`${cfg.baseUrl}/v2/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: cfg.chatModel,
      messages: params.messages,
      max_tokens: params.maxTokens ?? 400,
      temperature: params.temperature ?? 0.55,
      top_p: 0.92,
      stream: false,
    }),
  });

  if (!response.ok) {
    throw parseSafeErrorStatus(response.status, "chat completion");
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
    usage?: ChatResult["usage"];
  };

  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new SarvamApiError(
      "Sarvam AI returned an empty response. Please try again.",
      502,
      "SARVAM_EMPTY_RESPONSE",
      true,
    );
  }

  return {
    content,
    model: cfg.chatModel,
    usage: data.usage,
  };
}

export interface TtsResult {
  audioBuffer: Buffer;
  contentType: string;
  model: string;
  speaker: string;
  requestId: string | null;
}

export async function synthesizeWithSarvam(params: {
  text: string;
  language: SupportedLanguageCode;
  speaker?: string;
  pace?: number;
}): Promise<TtsResult> {
  const cfg = getSarvamConfig();
  if (!cfg.apiKey) {
    throw new SarvamApiError(
      "Sarvam AI is not configured yet. Add SARVAM_API_KEY to enable voice synthesis.",
      503,
      "SARVAM_NOT_CONFIGURED",
      false,
    );
  }

  const langConfig = getLanguageConfig(params.language);
  if (!langConfig.sarvamTtsSupported) {
    throw new SarvamApiError(
      `${langConfig.name} voice synthesis is not supported by Sarvam ${cfg.ttsModel}. Use a supported Indian language or English, or enable browser Speech Synthesis fallback.`,
      422,
      "UNSUPPORTED_TTS_LANGUAGE",
      false,
    );
  }

  const chosenSpeaker =
    cfg.ttsModel === "bulbul:v3"
      ? isValidBulbulV3Speaker(params.speaker)
        ? params.speaker
        : isValidBulbulV3Speaker(cfg.ttsSpeaker)
          ? cfg.ttsSpeaker
          : "shubh"
      : params.speaker || cfg.ttsSpeaker;

  const pace =
    typeof params.pace === "number" && Number.isFinite(params.pace)
      ? Math.min(1.5, Math.max(0.7, params.pace))
      : 1.0;

  const response = await fetchWithTimeout(`${cfg.baseUrl}/text-to-speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": cfg.apiKey,
    },
    body: JSON.stringify({
      text: params.text,
      language_code: langConfig.code,
      model: cfg.ttsModel,
      speaker: chosenSpeaker,
      pace,
      speech_sample_rate: 22050,
      output_audio_codec: "mp3",
    }),
  });

  if (!response.ok) {
    throw parseSafeErrorStatus(response.status, "text-to-speech");
  }

  const data = (await response.json()) as {
    request_id?: string | null;
    audios?: string[];
  };

  const base64Audio = data.audios?.[0];
  if (!base64Audio) {
    throw new SarvamApiError(
      "Sarvam AI returned no audio payload.",
      502,
      "SARVAM_EMPTY_AUDIO",
      true,
    );
  }

  const audioBuffer = Buffer.from(base64Audio, "base64");
  if (audioBuffer.byteLength === 0) {
    throw new SarvamApiError(
      "Synthesized audio payload was empty.",
      502,
      "SARVAM_EMPTY_AUDIO",
      true,
    );
  }

  return {
    audioBuffer,
    contentType: "audio/mpeg",
    model: cfg.ttsModel,
    speaker: chosenSpeaker,
    requestId: data.request_id ?? null,
  };
}
