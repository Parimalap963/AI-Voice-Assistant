"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getLanguageConfig } from "@/lib/languages";
import type { SupportedLanguageCode, VoiceState } from "@/lib/types";

export interface PlaybackState {
  hasAudio: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  source: "sarvam" | "browser_fallback" | null;
}

export interface RetryPayload {
  kind: "stt" | "chat" | "tts";
  audioBlob?: Blob;
  text?: string;
  language: SupportedLanguageCode;
}

interface UseVoiceEngineOptions {
  language: SupportedLanguageCode;
  speaker: string;
  pace: number;
  autoPlayTts: boolean;
  allowBrowserSpeechFallback: boolean;
  onTranscriptReady: (transcript: string, detectedLanguage?: string) => Promise<void>;
}

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

function selectSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export function useVoiceEngine(options: UseVoiceEngineOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>("IDLE");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(24).fill(0.08));
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [retryPayload, setRetryPayload] = useState<RetryPayload | null>(null);
  const [playback, setPlayback] = useState<PlaybackState>({
    hasAudio: false,
    isPlaying: false,
    isPaused: false,
    source: null,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const requestInFlightRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);
  const waveformSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const lastRecordedBlobRef = useRef<Blob | null>(null);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const stopWaveformLoops = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (playbackRafRef.current !== null) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    setAudioLevels(Array(24).fill(0.08));
  }, []);

  const releaseRecordingResources = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
    setRecordingSeconds(0);
  }, []);

  const releaseAudioPlaybackResources = useCallback(() => {
    if (playbackRafRef.current !== null) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    const audio = activeAudioRef.current;
    activeAudioRef.current = null;
    if (audio) {
      // Detach handlers BEFORE clearing src/calling load() so browsers do not
      // asynchronously fire a bogus MEDIA_ERR_SRC_NOT_SUPPORTED error event.
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      audio.onplay = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    waveformSourceRef.current = null;
    if (playbackCtxRef.current && playbackCtxRef.current.state !== "closed") {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayback({
      hasAudio: false,
      isPlaying: false,
      isPaused: false,
      source: null,
    });
  }, []);

  const stopPlayback = useCallback(() => {
    releaseAudioPlaybackResources();
    stopWaveformLoops();
    setVoiceState((prev) => (prev === "SPEAKING" ? "IDLE" : prev));
  }, [releaseAudioPlaybackResources, stopWaveformLoops]);

  const pausePlayback = useCallback(() => {
    if (playback.source === "sarvam" && activeAudioRef.current) {
      activeAudioRef.current.pause();
      setPlayback((prev) => ({ ...prev, isPlaying: false, isPaused: true }));
      stopWaveformLoops();
    } else if (
      playback.source === "browser_fallback" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      window.speechSynthesis.pause();
      setPlayback((prev) => ({ ...prev, isPlaying: false, isPaused: true }));
    }
  }, [playback.source, stopWaveformLoops]);

  const runPlaybackAnalyserLoop = useCallback((analyser: AnalyserNode) => {
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!activeAudioRef.current || activeAudioRef.current.paused) {
        return;
      }
      analyser.getByteFrequencyData(bins);
      const bars = Array.from({ length: 24 }, (_, idx) => {
        const val = bins[idx % bins.length] ?? 0;
        return Math.max(0.08, Math.min(1, val / 220));
      });
      setAudioLevels(bars);
      playbackRafRef.current = requestAnimationFrame(tick);
    };
    playbackRafRef.current = requestAnimationFrame(tick);
  }, []);

  const resumePlayback = useCallback(() => {
    if (playback.source === "sarvam" && activeAudioRef.current) {
      if (playbackCtxRef.current && playbackCtxRef.current.state === "suspended") {
        void playbackCtxRef.current.resume().catch(() => {});
      }
      activeAudioRef.current
        .play()
        .then(() => {
          setPlayback((prev) => ({ ...prev, isPlaying: true, isPaused: false }));
          setVoiceState("SPEAKING");
        })
        .catch(() => {
          setVoiceState("ERROR");
          setErrorMessage("Playback could not be resumed. Please click play again.");
        });
    } else if (
      playback.source === "browser_fallback" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      window.speechSynthesis.resume();
      setPlayback((prev) => ({ ...prev, isPlaying: true, isPaused: false }));
      setVoiceState("SPEAKING");
    }
  }, [playback.source]);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setRetryPayload(null);
    setVoiceState((prev) => (prev === "ERROR" ? "IDLE" : prev));
  }, []);

  const sendAudioForTranscription = useCallback(async (audioBlob: Blob) => {
    if (requestInFlightRef.current) return;
    const currentOpts = optionsRef.current;
    const langCfg = getLanguageConfig(currentOpts.language);

    if (!langCfg.sarvamSttSupported) {
      setVoiceState("ERROR");
      setErrorMessage(
        `${langCfg.name} voice recognition is not supported by Sarvam saaras:v4. Switch to an Indian language or English, or use the text input below.`,
      );
      setRetryPayload(null);
      return;
    }

    if (audioBlob.size < 400) {
      setVoiceState("ERROR");
      setErrorMessage("That recording was too short to hear. Hold or speak slightly longer and try again.");
      setRetryPayload(null);
      return;
    }

    requestInFlightRef.current = true;
    lastRecordedBlobRef.current = audioBlob;
    setErrorMessage(null);
    setRetryPayload(null);
    setVoiceState("PROCESSING");

    const controller = new AbortController();
    activeAbortRef.current = controller;

    try {
      const ext = audioBlob.type.includes("ogg")
        ? "ogg"
        : audioBlob.type.includes("mp4")
          ? "m4a"
          : "webm";

      const formData = new FormData();
      formData.append("audio", audioBlob, `recording.${ext}`);
      formData.append("language", currentOpts.language);

      const response = await fetch("/api/speech-to-text", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const data = (await response.json()) as {
        transcript?: string;
        languageCode?: string;
        error?: string;
        retryable?: boolean;
      };

      if (!response.ok || !data.transcript) {
        setVoiceState("ERROR");
        setErrorMessage(
          data.error || "Could not transcribe that audio. Please try again.",
        );
        if (data.retryable !== false) {
          setRetryPayload({
            kind: "stt",
            audioBlob,
            language: currentOpts.language,
          });
        }
        return;
      }

      requestInFlightRef.current = false;
      activeAbortRef.current = null;
      await currentOpts.onTranscriptReady(data.transcript, data.languageCode);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setVoiceState("IDLE");
        return;
      }
      setVoiceState("ERROR");
      setErrorMessage("Network error while sending audio for transcription. Please retry.");
      setRetryPayload({
        kind: "stt",
        audioBlob,
        language: currentOpts.language,
      });
    } finally {
      requestInFlightRef.current = false;
      activeAbortRef.current = null;
    }
  }, []);

  const startPlaybackAnalyser = useCallback(
    async (audio: HTMLAudioElement) => {
      try {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextCtor) return;
        const ctx = new AudioContextCtor();
        if (ctx.state === "suspended") {
          await ctx.resume().catch(() => {});
        }
        // Only wire createMediaElementSource if the AudioContext is actually running
        // and this audio element is still active; otherwise native audio stays audible.
        if (ctx.state !== "running" || activeAudioRef.current !== audio) {
          ctx.close().catch(() => {});
          return;
        }
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        playbackCtxRef.current = ctx;
        waveformSourceRef.current = source;

        runPlaybackAnalyserLoop(analyser);
      } catch {
        // Leave native HTMLAudioElement playback unaffected if Web Audio fails
      }
    },
    [runPlaybackAnalyserLoop],
  );

  const speakWithBrowserFallback = useCallback(
    (text: string, lang: SupportedLanguageCode, pace: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceState("IDLE");
        return false;
      }
      const langCfg = getLanguageConfig(lang);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langCfg.bcp47BrowserFallback;
      utterance.rate = Math.min(1.4, Math.max(0.75, pace));

      utterance.onstart = () => {
        setVoiceState("SPEAKING");
        setPlayback({
          hasAudio: true,
          isPlaying: true,
          isPaused: false,
          source: "browser_fallback",
        });
      };
      utterance.onend = () => {
        releaseAudioPlaybackResources();
        setVoiceState("IDLE");
      };
      utterance.onerror = () => {
        releaseAudioPlaybackResources();
        setVoiceState("IDLE");
      };

      window.speechSynthesis.speak(utterance);
      return true;
    },
    [releaseAudioPlaybackResources],
  );

  const speakText = useCallback(
    async (
      text: string,
      overrideLang?: SupportedLanguageCode,
    ): Promise<"sarvam" | "browser_fallback" | "text_only"> => {
      const currentOpts = optionsRef.current;
      const lang = overrideLang ?? currentOpts.language;
      const langCfg = getLanguageConfig(lang);

      // Stop any prior speech cleanly before playing a new response
      releaseAudioPlaybackResources();
      setErrorMessage(null);

      if (!langCfg.sarvamTtsSupported) {
        if (currentOpts.allowBrowserSpeechFallback) {
          const started = speakWithBrowserFallback(text, lang, currentOpts.pace);
          return started ? "browser_fallback" : "text_only";
        }
        setVoiceState("IDLE");
        return "text_only";
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;

      try {
        const response = await fetch("/api/text-to-speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            language: lang,
            speaker: currentOpts.speaker,
            pace: currentOpts.pace,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errData = (await response.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
            retryable?: boolean;
          };

          if (
            errData.code === "UNSUPPORTED_TTS_LANGUAGE" &&
            currentOpts.allowBrowserSpeechFallback
          ) {
            const started = speakWithBrowserFallback(text, lang, currentOpts.pace);
            return started ? "browser_fallback" : "text_only";
          }

          setVoiceState("ERROR");
          setErrorMessage(
            errData.error || "Voice synthesis could not be completed right now.",
          );
          if (errData.retryable !== false) {
            setRetryPayload({ kind: "tts", text, language: lang });
          }
          return "text_only";
        }

        const rawBlob = await response.blob();
        if (rawBlob.size === 0) {
          setVoiceState("ERROR");
          setErrorMessage("Received empty audio from speech synthesis. Please retry.");
          setRetryPayload({ kind: "tts", text, language: lang });
          return "text_only";
        }
        const audioBlob = rawBlob.type
          ? rawBlob
          : new Blob([rawBlob], { type: "audio/mpeg" });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio();
        audio.preload = "auto";

        activeAudioUrlRef.current = audioUrl;
        activeAudioRef.current = audio;

        audio.onended = () => {
          if (activeAudioRef.current !== audio) return;
          releaseAudioPlaybackResources();
          stopWaveformLoops();
          setVoiceState("IDLE");
        };
        audio.onerror = () => {
          if (activeAudioRef.current !== audio) return;
          const mediaError = audio.error;
          releaseAudioPlaybackResources();
          stopWaveformLoops();

          // Ignore synthetic abort/empty-src errors triggered during teardown
          if (!mediaError || mediaError.code === MediaError.MEDIA_ERR_ABORTED) {
            setVoiceState("IDLE");
            return;
          }

          if (currentOpts.allowBrowserSpeechFallback) {
            const started = speakWithBrowserFallback(text, lang, currentOpts.pace);
            if (started) return;
          }

          const reason =
            mediaError.code === MediaError.MEDIA_ERR_DECODE
              ? "The audio format could not be decoded by this browser."
              : mediaError.code === MediaError.MEDIA_ERR_NETWORK
                ? "A network error interrupted audio playback."
                : "Audio format is not supported in this browser.";
          setVoiceState("ERROR");
          setErrorMessage(reason);
          setRetryPayload({ kind: "tts", text, language: lang });
        };

        audio.src = audioUrl;

        setPlayback({
          hasAudio: true,
          isPlaying: true,
          isPaused: false,
          source: "sarvam",
        });
        setVoiceState("SPEAKING");

        try {
          await audio.play();
          void startPlaybackAnalyser(audio);
        } catch (playErr) {
          if (activeAudioRef.current !== audio) {
            return "text_only";
          }
          // Autoplay blocked vs genuine decode error
          if (playErr instanceof DOMException && playErr.name === "NotAllowedError") {
            setPlayback({
              hasAudio: true,
              isPlaying: false,
              isPaused: true,
              source: "sarvam",
            });
            setVoiceState("IDLE");
          } else if (currentOpts.allowBrowserSpeechFallback) {
            releaseAudioPlaybackResources();
            const started = speakWithBrowserFallback(text, lang, currentOpts.pace);
            return started ? "browser_fallback" : "text_only";
          } else {
            releaseAudioPlaybackResources();
            setVoiceState("ERROR");
            setErrorMessage("Audio playback failed to start. Click Listen to try again.");
            setRetryPayload({ kind: "tts", text, language: lang });
            return "text_only";
          }
        }
        return "sarvam";
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          setVoiceState("IDLE");
          return "text_only";
        }
        setVoiceState("ERROR");
        setErrorMessage("Unable to fetch spoken audio. Check your connection and retry.");
        setRetryPayload({ kind: "tts", text, language: lang });
        return "text_only";
      } finally {
        activeAbortRef.current = null;
      }
    },
    [
      releaseAudioPlaybackResources,
      speakWithBrowserFallback,
      startPlaybackAnalyser,
      stopWaveformLoops,
    ],
  );

  const startListening = useCallback(async () => {
    // Prevent overlapping recordings
    if (mediaRecorderRef.current?.state === "recording" || requestInFlightRef.current) {
      return;
    }

    const langCfg = getLanguageConfig(optionsRef.current.language);
    if (!langCfg.sarvamSttSupported) {
      setVoiceState("ERROR");
      setErrorMessage(
        `${langCfg.name} voice input is not supported by Sarvam saaras:v4. Please select English or a supported Indian language, or type your message below.`,
      );
      setRetryPayload(null);
      return;
    }

    // Deliberate interruption: halt assistant playback immediately when user speaks
    releaseAudioPlaybackResources();
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    setErrorMessage(null);
    setRetryPayload(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setVoiceState("ERROR");
      setErrorMessage(
        "Microphone capture is not supported in this browser. Please use the text input fallback.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeType = selectSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const rawType = mimeType || recorder.mimeType || "audio/webm";
        const baseMimeType = rawType.split(";")[0]?.trim().toLowerCase() || "audio/webm";
        const cleanMimeType = baseMimeType === "video/webm" ? "audio/webm" : baseMimeType;
        const recordedBlob = new Blob(audioChunksRef.current, { type: cleanMimeType });
        audioChunksRef.current = [];
        releaseRecordingResources();
        void sendAudioForTranscription(recordedBlob);
      };

      recorder.onerror = () => {
        releaseRecordingResources();
        setVoiceState("ERROR");
        setErrorMessage("Microphone recording encountered an error. Please try again.");
      };

      // Set up real-time microphone amplitude visualizer
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          const levels = Array.from({ length: 24 }, (_, idx) => {
            const raw = dataArray[idx % dataArray.length] ?? 0;
            return Math.max(0.08, Math.min(1, raw / 190));
          });
          setAudioLevels(levels);
          rafRef.current = requestAnimationFrame(updateMeter);
        };
        rafRef.current = requestAnimationFrame(updateMeter);
      }

      recorder.start(200);
      setVoiceState("LISTENING");
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          // Auto-stop at 28s to respect Sarvam REST STT 30-second limit
          if (next >= 28 && mediaRecorderRef.current?.state === "recording") {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      releaseRecordingResources();
      setVoiceState("ERROR");
      if (
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
      ) {
        setErrorMessage(
          "Microphone permission was denied. Allow microphone access in your browser settings or use the text input.",
        );
      } else if (err instanceof DOMException && err.name === "NotFoundError") {
        setErrorMessage(
          "No microphone device was detected. Connect a microphone or use the text input fallback.",
        );
      } else {
        setErrorMessage("Could not access the microphone. Please try again.");
      }
    }
  }, [releaseAudioPlaybackResources, releaseRecordingResources, sendAudioForTranscription]);

  const stopListening = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelActiveOperation = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      releaseRecordingResources();
    }
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    releaseAudioPlaybackResources();
    stopWaveformLoops();
    requestInFlightRef.current = false;
    setVoiceState("IDLE");
  }, [releaseAudioPlaybackResources, releaseRecordingResources, stopWaveformLoops]);

  const setThinkingState = useCallback(() => {
    setErrorMessage(null);
    setVoiceState("THINKING");
  }, []);

  const setExternalError = useCallback((message: string, retry?: RetryPayload | null) => {
    setErrorMessage(message);
    setRetryPayload(retry ?? null);
    setVoiceState("ERROR");
  }, []);

  const setIdleState = useCallback(() => {
    setVoiceState("IDLE");
  }, []);

  // Clean up all streams, timers, audio elements, and object URLs on unmount
  useEffect(() => {
    return () => {
      cancelActiveOperation();
    };
  }, [cancelActiveOperation]);

  return {
    voiceState,
    errorMessage,
    audioLevels,
    recordingSeconds,
    playback,
    retryPayload,
    lastRecordedBlobRef,
    startListening,
    stopListening,
    pausePlayback,
    resumePlayback,
    stopPlayback,
    speakText,
    cancelActiveOperation,
    clearError,
    setThinkingState,
    setExternalError,
    setIdleState,
  };
}
