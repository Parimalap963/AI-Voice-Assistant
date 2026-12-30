export type VoiceState =
  | "IDLE"
  | "LISTENING"
  | "PROCESSING"
  | "THINKING"
  | "SPEAKING"
  | "ERROR";

export type SupportedLanguageCode =
  | "en-IN"
  | "hi-IN"
  | "te-IN"
  | "ta-IN"
  | "kn-IN"
  | "ml-IN"
  | "es-ES"
  | "fr-FR"
  | "de-DE"
  | "ja-JP";

export interface LanguageConfig {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  bcp47BrowserFallback: string;
  /** Verified against docs.sarvam.ai for saaras:v4 */
  sarvamSttSupported: boolean;
  /** Verified against docs.sarvam.ai for sarvam-105b-conversations */
  sarvamChatSupported: boolean;
  /** Verified against docs.sarvam.ai for bulbul:v3 and bulbul:v4-flash */
  sarvamTtsSupported: boolean;
  defaultSpeaker: string;
  compatibilityNote: string;
}

export type MessageRole = "user" | "assistant" | "system";

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  language: SupportedLanguageCode;
  created_at: string;
  proposedAction?: JarvisActionProposal | null;
  actionStatus?: "pending" | "executed" | "cancelled" | "failed";
  spokenSource?: "sarvam" | "browser_fallback" | "text_only";
}

export interface ConversationSummary {
  id: string;
  user_id?: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export type AllowedActionType =
  | "navigate"
  | "open_settings"
  | "open_profile"
  | "search_info"
  | "update_settings"
  | "new_conversation"
  | "delete_conversation"
  | "get_feature_info";

export interface JarvisActionProposal {
  type: AllowedActionType;
  destination: string;
  label: string;
  description?: string;
  requiresConfirmation: boolean;
  payload?: Record<string, string | number | boolean>;
}

export interface ActionExecutionResult {
  success: boolean;
  message: string;
  destination?: string;
}

export interface WebsitePageInfo {
  path: string;
  name: string;
  description: string;
  available: boolean;
}

export interface WebsiteContext {
  websiteName: string;
  currentPage: string;
  tagline: string;
  availableFeatures: string[];
  navigationDestinations: WebsitePageInfo[];
  productInfo: string[];
  pricing: {
    status: "not_published" | "verified";
    details: string;
  };
  policies: string[];
  connectedIntegrations: {
    name: string;
    status: "configured" | "not_configured" | "available";
    note: string;
  }[];
}

export interface UserPreferences {
  preferredLanguage: SupportedLanguageCode;
  speaker: string;
  pace: number;
  autoPlayTts: boolean;
  allowBrowserSpeechFallback: boolean;
  displayName?: string;
}

export interface ServiceHealth {
  sarvamConfigured: boolean;
  supabaseConfigured: boolean;
  sttModel: string;
  chatModel: string;
  ttsModel: string;
  maxHistoryMessages: number;
}

export interface ApiErrorResponse {
  error: string;
  code: string;
  details?: string;
  retryable?: boolean;
}
