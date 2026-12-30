import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_LANGUAGE, getLanguageConfig, isSupportedLanguageCode } from "@/lib/languages";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { SarvamApiError, synthesizeWithSarvam } from "@/lib/sarvam";
import { sanitizeForSpeech } from "@/lib/speech-text";

export const runtime = "nodejs";
export const maxDuration = 30;

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(2500),
  language: z.string().optional(),
  speaker: z.string().trim().max(64).optional(),
  pace: z.number().min(0.7).max(1.5).optional(),
});

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const limit = checkRateLimit(`tts:${clientId}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: "Too many speech synthesis requests. Please wait a moment.",
        code: "RATE_LIMITED",
        retryable: true,
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON", retryable: false },
      { status: 400 },
    );
  }

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid text-to-speech request.",
        code: "VALIDATION_ERROR",
        retryable: false,
      },
      { status: 400 },
    );
  }

  const language = isSupportedLanguageCode(parsed.data.language)
    ? parsed.data.language
    : DEFAULT_LANGUAGE;
  const langConfig = getLanguageConfig(language);

  if (!langConfig.sarvamTtsSupported) {
    return NextResponse.json(
      {
        error: `${langConfig.name} audio is not supported by Sarvam TTS. Browser Speech Synthesis fallback can be enabled in Settings.`,
        code: "UNSUPPORTED_TTS_LANGUAGE",
        retryable: false,
        browserFallbackLanguage: langConfig.bcp47BrowserFallback,
      },
      { status: 422 },
    );
  }

  const cleanText = sanitizeForSpeech(parsed.data.text);
  if (!cleanText) {
    return NextResponse.json(
      { error: "No speakable text remained after sanitization.", code: "EMPTY_TEXT", retryable: false },
      { status: 400 },
    );
  }

  try {
    const audio = await synthesizeWithSarvam({
      text: cleanText,
      language,
      speaker: parsed.data.speaker,
      pace: parsed.data.pace,
    });

    return new NextResponse(new Uint8Array(audio.audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Content-Length": String(audio.audioBuffer.byteLength),
        "Cache-Control": "no-store",
        "X-Jarvis-Tts-Model": audio.model,
        "X-Jarvis-Tts-Speaker": audio.speaker,
      },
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
        error: "Unable to synthesize audio right now.",
        code: "TTS_INTERNAL_ERROR",
        retryable: true,
      },
      { status: 500 },
    );
  }
}
