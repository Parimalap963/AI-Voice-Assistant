"use client";

import { Pause, Play, RotateCcw, Square, VolumeX } from "lucide-react";
import type { PlaybackState } from "@/hooks/useVoiceEngine";
import type { VoiceState } from "@/lib/types";

interface VoiceControlsProps {
  voiceState: VoiceState;
  playback: PlaybackState;
  canRetry: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRetry: () => void;
  onCancel: () => void;
}

export function VoiceControls({
  voiceState,
  playback,
  canRetry,
  onPause,
  onResume,
  onStop,
  onRetry,
  onCancel,
}: VoiceControlsProps) {
  const showPlayback = playback.hasAudio || voiceState === "SPEAKING";
  const showCancel = voiceState === "PROCESSING" || voiceState === "THINKING";

  if (!showPlayback && !showCancel && !canRetry) {
    return null;
  }

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2"
      role="group"
      aria-label="Voice playback and recovery controls"
    >
      {showPlayback && (
        <>
          {playback.isPlaying ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/20"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause Audio
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/20"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Resume Audio
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-600/70 bg-slate-800/80 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800"
          >
            <Square className="h-3 w-3" aria-hidden="true" />
            Stop Audio
          </button>

          {playback.source === "browser_fallback" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              <VolumeX className="h-3 w-3" aria-hidden="true" />
              Browser Fallback Voice
            </span>
          )}
        </>
      )}

      {showCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-600/70 bg-slate-800/80 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700/80"
        >
          <Square className="h-3 w-3" aria-hidden="true" />
          Cancel Request
        </button>
      )}

      {canRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-500/25"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
