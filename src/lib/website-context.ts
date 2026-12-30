import type { WebsiteContext } from "./types";

/**
 * Verified website context for JARVIS Digital Concierge.
 * Accuracy rule: never invent pages, prices, policies, or integrations here.
 */

export const VERIFIED_DESTINATIONS = [
  {
    path: "/",
    name: "JARVIS Console",
    description: "Main voice assistant dashboard with live audio waveform, language selector, transcript, and conversation history.",
    available: true,
  },
  {
    path: "/profile",
    name: "Profile & Preferences",
    description: "View your account profile, preferred language, and saved concierge preferences.",
    available: true,
  },
  {
    path: "/settings",
    name: "Concierge Settings",
    description: "Configure voice speaker, speech pace, automatic playback, browser speech fallback, and review privacy rules.",
    available: true,
  },
] as const;

export function buildWebsiteContext(options: {
  currentPage?: string;
  sarvamConfigured?: boolean;
  supabaseConfigured?: boolean;
}): WebsiteContext {
  const currentPage =
    VERIFIED_DESTINATIONS.find((d) => d.path === options.currentPage)?.path || "/";

  return {
    websiteName: "JARVIS Digital Concierge",
    currentPage,
    tagline: "Intelligence with elegance. Assistance without boundaries.",
    availableFeatures: [
      "Push-to-talk and toggle voice recording with live waveform visualization",
      "Multilingual voice recognition and synthesis across 6 verified Sarvam AI languages (English, Hindi, Telugu, Tamil, Kannada, Malayalam)",
      "Extended language selection for Spanish, French, German, and Japanese using text mode with optional browser Speech Synthesis fallback",
      "Seamless mid-session language switching with preserved conversation context",
      "Allowlisted website navigation and confirmation-gated settings actions",
      "Text input fallback with full keyboard accessibility",
      "Authenticated conversation history and preferences stored via Supabase Row Level Security",
    ],
    navigationDestinations: [...VERIFIED_DESTINATIONS],
    productInfo: [
      "JARVIS is a turn-based multilingual AI digital concierge, not a raw full-duplex streaming phone agent.",
      "Responses are concise by default (1 to 3 sentences, under 50 words) for pleasant speech playback.",
    ],
    pricing: {
      status: "not_published",
      details:
        "No subscription pricing or commercial plans are published on this site. If asked about pricing, state clearly that pricing information is not available here.",
    },
    policies: [
      "Raw microphone recordings are NOT saved permanently by default; only conversation transcripts and preferences are stored when signed in.",
      "Sensitive actions and deletions always require explicit user confirmation before execution.",
      "All third-party API credentials remain strictly server-side.",
    ],
    connectedIntegrations: [
      {
        name: "Sarvam AI (STT saaras:v4, Chat sarvam-105b-conversations, TTS bulbul:v3)",
        status: options.sarvamConfigured ? "configured" : "not_configured",
        note: options.sarvamConfigured
          ? "Server-side API key detected."
          : "SARVAM_API_KEY is not configured yet on this server.",
      },
      {
        name: "Supabase PostgreSQL & Authentication (with RLS)",
        status: options.supabaseConfigured ? "configured" : "not_configured",
        note: options.supabaseConfigured
          ? "Supabase URL and publishable key detected."
          : "Supabase environment variables are not configured yet; guest session mode is active.",
      },
    ],
  };
}
