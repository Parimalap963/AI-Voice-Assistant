"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Loader2, Mic, Square, Volume2 } from "lucide-react";
import type { VoiceState } from "@/lib/types";

interface JarvisCoreOrbProps {
  voiceState: VoiceState;
  audioLevels: number[];
  recordingSeconds: number;
  onPrimaryAction: () => void;
  disabled?: boolean;
}

const STATE_META: Record<
  VoiceState,
  {
    label: string;
    subtitle: string;
    ringClass: string;
    glowStyle: string;
    barColor: string;
    badgeClass: string;
  }
> = {
  IDLE: {
    label: "Standing By",
    subtitle: "Press the orb or Space to speak with JARVIS",
    ringClass: "border-sky-400/35",
    glowStyle: "0 0 60px rgba(56, 189, 248, 0.22)",
    barColor: "bg-sky-400/45",
    badgeClass: "border-sky-400/25 bg-sky-500/10 text-sky-200",
  },
  LISTENING: {
    label: "Listening",
    subtitle: "Capturing your voice — click to finish",
    ringClass: "border-cyan-300/80",
    glowStyle: "0 0 90px rgba(34, 211, 238, 0.45)",
    barColor: "bg-cyan-300",
    badgeClass: "border-cyan-300/40 bg-cyan-500/15 text-cyan-100",
  },
  PROCESSING: {
    label: "Processing",
    subtitle: "Transcribing speech with Sarvam saaras:v4",
    ringClass: "border-sky-400/75",
    glowStyle: "0 0 70px rgba(56, 189, 248, 0.35)",
    barColor: "bg-sky-300/80",
    badgeClass: "border-sky-400/40 bg-sky-500/15 text-sky-100",
  },
  THINKING: {
    label: "Thinking",
    subtitle: "Composing your response with elegance",
    ringClass: "border-amber-300/70",
    glowStyle: "0 0 75px rgba(226, 185, 111, 0.32)",
    barColor: "bg-amber-300/85",
    badgeClass: "border-amber-300/35 bg-amber-400/10 text-amber-100",
  },
  SPEAKING: {
    label: "Speaking",
    subtitle: "Delivering response — click to interrupt",
    ringClass: "border-emerald-300/75",
    glowStyle: "0 0 85px rgba(52, 211, 153, 0.34)",
    barColor: "bg-emerald-300",
    badgeClass: "border-emerald-300/35 bg-emerald-500/12 text-emerald-100",
  },
  ERROR: {
    label: "Attention Required",
    subtitle: "Review the message below or retry",
    ringClass: "border-rose-400/75",
    glowStyle: "0 0 65px rgba(251, 113, 133, 0.3)",
    barColor: "bg-rose-400/75",
    badgeClass: "border-rose-400/40 bg-rose-500/12 text-rose-100",
  },
};

export function JarvisCoreOrb({
  voiceState,
  audioLevels,
  recordingSeconds,
  onPrimaryAction,
  disabled = false,
}: JarvisCoreOrbProps) {
  const meta = STATE_META[voiceState];
  const isListening = voiceState === "LISTENING";
  const isProcessing = voiceState === "PROCESSING";
  const isThinking = voiceState === "THINKING";
  const isSpeaking = voiceState === "SPEAKING";
  const isError = voiceState === "ERROR";

  const buttonAriaLabel =
    voiceState === "LISTENING"
      ? "Stop recording and send speech"
      : voiceState === "SPEAKING"
        ? "Interrupt assistant playback and start listening"
        : voiceState === "PROCESSING" || voiceState === "THINKING"
          ? "Cancel active request"
          : "Start speaking to JARVIS";

  const avgLevel =
    audioLevels.reduce((acc, v) => acc + v, 0) / Math.max(1, audioLevels.length);
  const dynamicScale = isListening || isSpeaking ? 1 + avgLevel * 0.08 : 1;

  return (
    <div className="flex flex-col items-center gap-5">
      {/* Status pill */}
      <div
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium tracking-wider uppercase transition-colors ${meta.badgeClass}`}
        aria-live="polite"
        aria-atomic="true"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isListening
              ? "bg-cyan-300 orb-pulse"
              : isProcessing
                ? "bg-sky-300 orb-pulse"
                : isThinking
                  ? "bg-amber-300 orb-pulse"
                  : isSpeaking
                    ? "bg-emerald-300 orb-pulse"
                    : isError
                      ? "bg-rose-400"
                      : "bg-sky-400/80"
          }`}
        />
        <span className="font-mono">{meta.label}</span>
        {isListening && (
          <span className="font-mono text-cyan-200/90 tabular-nums">
            00:{String(recordingSeconds).padStart(2, "0")}
          </span>
        )}
      </div>

      {/* Central interactive orb */}
      <div className="relative flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
        {/* Outer architectural dashed ring */}
        <div
          className={`pointer-events-none absolute inset-0 rounded-full border border-dashed ${meta.ringClass} ${
            isProcessing ? "orb-spin-fast" : "orb-spin-slow"
          } opacity-70 transition-colors duration-300`}
          aria-hidden="true"
        />

        {/* Secondary counter-rotating arc */}
        <div
          className={`pointer-events-none absolute inset-3 rounded-full border ${
            isThinking
              ? "border-amber-300/45 orb-spin-reverse"
              : isSpeaking
                ? "border-emerald-300/40 orb-spin-reverse"
                : "border-sky-400/20 orb-spin-reverse"
          }`}
          style={{
            borderTopColor: "transparent",
            borderLeftColor: "transparent",
          }}
          aria-hidden="true"
        />

        {/* Subtle aura halo */}
        <motion.div
          animate={{ scale: isThinking ? [1, 1.09, 1] : dynamicScale }}
          transition={
            isThinking
              ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.12, ease: "easeOut" }
          }
          className="pointer-events-none absolute inset-8 rounded-full transition-shadow duration-300"
          style={{ boxShadow: meta.glowStyle }}
          aria-hidden="true"
        />

        {/* Main clickable microphone/control button */}
        <button
          type="button"
          onClick={onPrimaryAction}
          disabled={disabled}
          aria-label={buttonAriaLabel}
          className={`group relative z-10 flex h-32 w-32 cursor-pointer flex-col items-center justify-center rounded-full border bg-gradient-to-b from-slate-900/95 via-slate-950/95 to-slate-900/90 shadow-2xl transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-36 sm:w-36 ${meta.ringClass}`}
        >
          <span
            className="pointer-events-none absolute inset-2 rounded-full border border-white/10"
            aria-hidden="true"
          />

          {isListening ? (
            <Square className="h-9 w-9 fill-cyan-300/25 text-cyan-200 transition-transform group-hover:scale-105" />
          ) : isProcessing ? (
            <Loader2 className="h-10 w-10 text-sky-300 orb-spin-fast" />
          ) : isThinking ? (
            <span className="h-10 w-10 rounded-full border-2 border-amber-300/80 bg-amber-300/15 orb-pulse" />
          ) : isSpeaking ? (
            <Volume2 className="h-10 w-10 text-emerald-300 orb-pulse" />
          ) : isError ? (
            <AlertTriangle className="h-10 w-10 text-rose-300" />
          ) : (
            <Mic className="h-10 w-10 text-sky-200 transition-transform group-hover:scale-105" />
          )}

          <span className="mt-2 font-mono text-[10px] tracking-[0.2em] text-slate-300 uppercase">
            {isListening
              ? "Stop"
              : isProcessing || isThinking
                ? "Cancel"
                : isSpeaking
                  ? "Interrupt"
                  : isError
                    ? "Retry"
                    : "Speak"}
          </span>
        </button>
      </div>

      {/* Horizontal reactive waveform */}
      <div
        className="flex h-10 w-full max-w-sm items-center justify-center gap-1 px-4"
        aria-hidden="true"
      >
        {audioLevels.map((level, index) => {
          const idleWave = 0.14 + Math.abs(Math.sin(index * 0.45)) * 0.18;
          const heightFactor =
            isListening || isSpeaking
              ? Math.max(0.14, level)
              : isThinking
                ? 0.28 + Math.abs(Math.sin(index * 0.5)) * 0.3
                : isProcessing
                  ? 0.2 + ((index % 3) * 0.16)
                  : idleWave;
          return (
            <span
              key={index}
              className={`w-1 rounded-full transition-transform duration-100 ${meta.barColor}`}
              style={{
                height: "36px",
                transform: `scaleY(${heightFactor.toFixed(3)})`,
              }}
            />
          );
        })}
      </div>

      <p className="max-w-md text-center text-xs text-slate-400">{meta.subtitle}</p>
    </div>
  );
}
