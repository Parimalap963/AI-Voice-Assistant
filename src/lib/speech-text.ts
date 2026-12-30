/**
 * Prepares assistant responses for natural speech synthesis and extracts
 * optional structured action proposals without leaking JSON into spoken text.
 */

const SARVAM_TTS_MAX_CHARS = 2400;

export function sanitizeForSpeech(input: string): string {
  if (!input) return "";

  let cleaned = input
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // Remove inline code ticks
    .replace(/`([^`]+)`/g, "$1")
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Remove bare URLs
    .replace(/https?:\/\/\S+/gi, "")
    // Remove markdown headings and blockquotes
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s+/gm, "")
    // Remove bullet points / numbered list markers
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    // Remove emphasis/markdown markers
    .replace(/[*_~]+/g, "")
    // Remove awkward standalone symbols often read aloud poorly
    .replace(/[|<>{}\[\]\\^]/g, " ")
    // Collapse whitespace and newlines to natural pauses
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Avoid double punctuation artifacts
  cleaned = cleaned.replace(/([.!?])\s*\./g, "$1").trim();

  if (cleaned.length > SARVAM_TTS_MAX_CHARS) {
    cleaned = cleaned.slice(0, SARVAM_TTS_MAX_CHARS - 1).trimEnd();
    const lastStop = Math.max(
      cleaned.lastIndexOf("."),
      cleaned.lastIndexOf("?"),
      cleaned.lastIndexOf("!"),
      cleaned.lastIndexOf("।"),
    );
    if (lastStop > SARVAM_TTS_MAX_CHARS * 0.6) {
      cleaned = cleaned.slice(0, lastStop + 1);
    }
  }

  return cleaned;
}

export interface ParsedModelTurn {
  spokenReply: string;
  rawAction: unknown | null;
}

/**
 * Parses a structured JSON turn emitted by JARVIS (`{ "reply": "...", "action": ... }`),
 * falling back cleanly to plain prose if the model omits JSON framing.
 */
export function parseStructuredAssistantOutput(rawContent: string): ParsedModelTurn {
  const trimmed = rawContent.trim();
  if (!trimmed) {
    return { spokenReply: "", rawAction: null };
  }

  const candidateJsonStrings: string[] = [];

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    candidateJsonStrings.push(trimmed);
  }

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    candidateJsonStrings.push(fencedMatch[1].trim());
  }

  // Also check for an embedded <action>...</action> block
  const actionTagMatch = trimmed.match(/<action>\s*([\s\S]*?)\s*<\/action>/i);
  if (actionTagMatch?.[1]) {
    const replyWithoutTag = trimmed.replace(actionTagMatch[0], "").trim();
    try {
      const parsedAction = JSON.parse(actionTagMatch[1]);
      return {
        spokenReply: sanitizeForSpeech(replyWithoutTag),
        rawAction: parsedAction,
      };
    } catch {
      return {
        spokenReply: sanitizeForSpeech(replyWithoutTag),
        rawAction: null,
      };
    }
  }

  for (const jsonCandidate of candidateJsonStrings) {
    try {
      const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;
      if (parsed && typeof parsed.reply === "string") {
        return {
          spokenReply: sanitizeForSpeech(parsed.reply),
          rawAction: parsed.action ?? null,
        };
      }
    } catch {
      // Fall through to plain text handling
    }
  }

  return {
    spokenReply: sanitizeForSpeech(trimmed),
    rawAction: null,
  };
}
