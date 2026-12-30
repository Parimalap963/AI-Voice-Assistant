import { NextResponse } from "next/server";
import { SERVER_DEFAULTS } from "@/lib/env";
import { DEFAULT_LANGUAGE, isSupportedLanguageCode } from "@/lib/languages";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { SarvamApiError, transcribeWithSarvam } from "@/lib/sarvam";

export const runtime = "nodejs";
export const maxDuration = 30;

const ALLOWED_AUDIO_MIME_PREFIXES = [
  "audio/webm",
  "audio/ogg",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "audio/opus",
  "video/webm", // Some browsers tag MediaRecorder webm opus as video/webm
];

const ALLOWED_EXTENSIONS = new Set([
  ".webm",
  ".ogg",
  ".wav",
  ".mp3",
  ".m4a",
  ".mp4",
  ".aac",
  ".flac",
  ".opus",
]);

function inferExtension(fileName: string, mimeType: string): string {
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = fileName.slice(dotIdx).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) return ext;
  }
  const cleanMime = mimeType.toLowerCase().split(";")[0]?.trim() || "";
  if (cleanMime.includes("webm")) return ".webm";
  if (cleanMime.includes("ogg") || cleanMime.includes("opus")) return ".ogg";
  if (cleanMime.includes("wav")) return ".wav";
  if (cleanMime.includes("mpeg") || cleanMime.includes("mp3")) return ".mp3";
  if (cleanMime.includes("mp4") || cleanMime.includes("m4a")) return ".m4a";
  if (cleanMime.includes("flac")) return ".flac";
  return ".webm";
}

function isAllowedAudioType(mimeType: string, fileName: string): boolean {
  const cleanMime = mimeType.toLowerCase().split(";")[0]?.trim() || "";
  if (ALLOWED_AUDIO_MIME_PREFIXES.some((prefix) => cleanMime === prefix)) {
    return true;
  }
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx !== -1) {
    return ALLOWED_EXTENSIONS.has(fileName.slice(dotIdx).toLowerCase());
  }
  return false;
}

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const limit = checkRateLimit(`stt:${clientId}`, 25, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: "Too many speech recognition requests. Please wait a moment.",
        code: "RATE_LIMITED",
        retryable: true,
      },
      { status: 429 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        error: "Expected multipart form data containing an audio file.",
        code: "INVALID_FORM_DATA",
        retryable: false,
      },
      { status: 400 },
    );
  }

  const audioField = formData.get("audio") ?? formData.get("file");
  if (!(audioField instanceof Blob)) {
    return NextResponse.json(
      {
        error: "No audio recording was provided.",
        code: "MISSING_AUDIO",
        retryable: false,
      },
      { status: 400 },
    );
  }

  if (audioField.size === 0) {
    return NextResponse.json(
      {
        error: "The audio recording appears to be empty.",
        code: "EMPTY_AUDIO",
        retryable: true,
      },
      { status: 400 },
    );
  }

  if (audioField.size > SERVER_DEFAULTS.maxAudioBytes) {
    return NextResponse.json(
      {
        error: "Audio file exceeds the 10 MB limit for single voice turns.",
        code: "AUDIO_TOO_LARGE",
        retryable: false,
      },
      { status: 413 },
    );
  }

  const rawFileName =
    audioField instanceof File && audioField.name ? audioField.name : "recording.webm";
  const mimeType = audioField.type || "";

  if (!isAllowedAudioType(mimeType, rawFileName)) {
    return NextResponse.json(
      {
        error: "Unsupported audio format. Use WebM, WAV, OGG, MP3, M4A, AAC, FLAC, or Opus.",
        code: "UNSUPPORTED_AUDIO_TYPE",
        retryable: false,
      },
      { status: 415 },
    );
  }

  const rawLanguage = formData.get("language");
  const language =
    typeof rawLanguage === "string" && isSupportedLanguageCode(rawLanguage)
      ? rawLanguage
      : DEFAULT_LANGUAGE;

  const safeFileName = `jarvis-turn${inferExtension(rawFileName, mimeType)}`;

  try {
    const result = await transcribeWithSarvam({
      audioBlob: audioField,
      fileName: safeFileName,
      language,
    });

    if (!result.transcript) {
      return NextResponse.json(
        {
          error: "I couldn't catch any clear speech in that recording. Please try speaking again.",
          code: "EMPTY_TRANSCRIPT",
          retryable: true,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      transcript: result.transcript,
      languageCode: result.languageCode ?? language,
      languageProbability: result.languageProbability,
      model: result.model,
    });
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, retryable: err.retryable },
        { status: err.status },
      );
    }
    return NextResponse.json(
      {
        error: "Speech recognition encountered an unexpected error.",
        code: "STT_INTERNAL_ERROR",
        retryable: true,
      },
      { status: 500 },
    );
  }
}
