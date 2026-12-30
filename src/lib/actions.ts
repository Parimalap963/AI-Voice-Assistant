import { z } from "zod";
import type { AllowedActionType, JarvisActionProposal } from "./types";
import { VERIFIED_DESTINATIONS } from "./website-context";

/**
 * Strict allowlist action engine.
 * - Never executes arbitrary JavaScript from model outputs.
 * - Every proposed action is validated against registered types and destinations.
 * - Sensitive or destructive actions always force `requiresConfirmation: true`.
 */

const ALLOWED_ROUTE_PATHS = new Set<string>(VERIFIED_DESTINATIONS.map((d) => d.path));

const ACTION_RULES: Record<
  AllowedActionType,
  { alwaysRequireConfirmation: boolean; label: string }
> = {
  navigate: { alwaysRequireConfirmation: false, label: "Navigate" },
  open_settings: { alwaysRequireConfirmation: false, label: "Open Settings" },
  open_profile: { alwaysRequireConfirmation: false, label: "Open Profile" },
  search_info: { alwaysRequireConfirmation: false, label: "Retrieve Information" },
  get_feature_info: { alwaysRequireConfirmation: false, label: "Inspect Feature" },
  new_conversation: { alwaysRequireConfirmation: false, label: "Start New Conversation" },
  update_settings: { alwaysRequireConfirmation: true, label: "Update Settings" },
  delete_conversation: { alwaysRequireConfirmation: true, label: "Delete Conversation" },
};

const rawActionSchema = z.object({
  type: z.enum([
    "navigate",
    "open_settings",
    "open_profile",
    "search_info",
    "update_settings",
    "new_conversation",
    "delete_conversation",
    "get_feature_info",
  ]),
  destination: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(240).optional(),
  requiresConfirmation: z.boolean().optional(),
  payload: z
    .record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()]))
    .optional(),
});

export function validateActionProposal(raw: unknown): JarvisActionProposal | null {
  if (!raw || typeof raw !== "object") return null;

  const parsed = rawActionSchema.safeParse(raw);
  if (!parsed.success) return null;

  const { type, destination, label, description, requiresConfirmation, payload } =
    parsed.data;

  // For navigation actions, enforce the verified route allowlist strictly.
  if (type === "navigate") {
    const normalized = destination.startsWith("/") ? destination : `/${destination}`;
    if (!ALLOWED_ROUTE_PATHS.has(normalized)) {
      return null;
    }
    const routeMeta = VERIFIED_DESTINATIONS.find((d) => d.path === normalized);
    return {
      type,
      destination: normalized,
      label: label || `Open ${routeMeta?.name ?? normalized}`,
      description: description || routeMeta?.description,
      requiresConfirmation: Boolean(requiresConfirmation),
      payload,
    };
  }

  if (type === "open_settings") {
    return {
      type,
      destination: "/settings",
      label: label || "Open Settings",
      description: description || "View voice, language, and privacy preferences.",
      requiresConfirmation: false,
    };
  }

  if (type === "open_profile") {
    return {
      type,
      destination: "/profile",
      label: label || "Open Profile",
      description: description || "Inspect your profile and saved concierge defaults.",
      requiresConfirmation: false,
    };
  }

  if (type === "update_settings") {
    const allowedSettingsTargets = new Set([
      "profile_settings",
      "voice_settings",
      "language_settings",
      "privacy_settings",
    ]);
    if (!allowedSettingsTargets.has(destination)) {
      return null;
    }
    return {
      type,
      destination,
      label: label || "Update Settings",
      description: description || "Apply a requested configuration change.",
      requiresConfirmation: true, // Always confirm settings mutations
      payload,
    };
  }

  const rule = ACTION_RULES[type];
  return {
    type,
    destination,
    label: label || rule.label,
    description,
    requiresConfirmation: rule.alwaysRequireConfirmation || Boolean(requiresConfirmation),
    payload,
  };
}
