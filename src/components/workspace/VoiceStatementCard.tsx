import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Mic,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'done' | 'clearing';
export type VisualizerMode = 'glyph' | 'dots';
export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface Particle {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  progress: number;
  speed: number;
  radius: number;
  amber: boolean;
}

interface VoiceWordToken {
  id: string;
  text: string;
  interim: boolean;
}

interface VoiceStatementCardProps {
  disabled?: boolean;
  idlePlaceholder?: string;
  listeningPlaceholder?: string;
  demoUtterance?: string;
  onTranscriptReady: (transcript: string) => void;
  onAutoSubmit?: (transcript: string) => void;
  onClearTranscript?: () => void;
}

const DEMO_UTTERANCE =
  'On 14 March around 8:40 PM near Silk Board junction Bengaluru my car KA-05-MN-4821 was rear-ended at a red signal causing bumper and boot damage estimated at ₹64,500. Police GD entry was filed at Madiwala station and I have the repair estimate and RC copy.';

const GLYPH_RAMP = ' .:-=+*#%@';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceStatementCard: React.FC<VoiceStatementCardProps> = ({
  disabled = false,
  idlePlaceholder = 'Tap the microphone to dictate the claimant statement.',
  listeningPlaceholder = 'Listening… speak the claim details in English or any Indian language.',
  demoUtterance = DEMO_UTTERANCE,
  onTranscriptReady,
  onAutoSubmit,
  onClearTranscript,
}) => {
  const reducedMotion = Boolean(useReducedMotion());

  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [vizMode, setVizMode] = useState<VisualizerMode>('glyph');
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [micPermission, setMicPermission] = useState<MicPermissionState>('prompt');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finalText, setFinalText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isDemoActive, setIsDemoActive] = useState(false);
  const [sourceTag, setSourceTag] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<VoicePhase>('idle');
  phaseRef.current = phase;
  const vizModeRef = useRef<VisualizerMode>('glyph');
  vizModeRef.current = vizMode;
  const autoSubmitRef = useRef(autoSubmit);
  autoSubmitRef.current = autoSubmit;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  // Audio capture refs
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const speechTranscriptRef = useRef<string>('');
  const stopInProgressRef = useRef(false);

  // Canvas & particle refs
  const particlesRef = useRef<Particle[]>([]);
  const prevWordCountRef = useRef(0);
  const demoLevelRef = useRef(0);
  const demoTimersRef = useRef<number[]>([]);
  const clearTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  const combinedText = [finalText, interimText].filter(Boolean).join(' ').trim();
  const wordTokens: VoiceWordToken[] = React.useMemo(() => {
    const out: VoiceWordToken[] = [];
    const fWords = finalText.trim() ? finalText.trim().split(/\s+/) : [];
    const iWords = interimText.trim() ? interimText.trim().split(/\s+/) : [];
    fWords.forEach((w, idx) =>
      out.push({ id: `f-${idx}-${w}`, text: w, interim: false }),
    );
    iWords.forEach((w, idx) =>
      out.push({ id: `i-${fWords.length + idx}-${w}`, text: w, interim: true }),
    );
    return out;
  }, [finalText, interimText]);

  const spawnWordParticles = useCallback((count: number) => {
    if (reducedMotionRef.current) return;
    const canvas = canvasRef.current;
    const card = cardRef.current;
    if (!canvas || !card) return;
    const w = canvas.clientWidth || card.clientWidth || 420;
    const h = canvas.clientHeight || 58;
    const box = transcriptBoxRef.current;
    const targetX = box
      ? Math.min(w - 110, Math.max(32, 24 + (prevWordCountRef.current % 9) * 34))
      : w * 0.35;
    const targetY = -Math.min(54, Math.max(26, (box?.clientHeight ?? 48) * 0.5));

    const capped = Math.min(4, Math.max(1, count));
    for (let i = 0; i < capped; i++) {
      const startX = w * (0.14 + Math.random() * 0.58);
      const startY = h - (14 + Math.random() * 18);
      particlesRef.current.push({
        x0: startX,
        y0: startY,
        cx: (startX + targetX) * 0.5 + (Math.random() - 0.5) * 36,
        cy: Math.min(startY, targetY) - (14 + Math.random() * 18),
        x1: targetX + (Math.random() - 0.5) * 28,
        y1: targetY,
        progress: 0,
        speed: 0.024 + Math.random() * 0.014,
        radius: 1.35 + Math.random() * 1.1,
        amber: Math.random() > 0.35,
      });
    }
    if (particlesRef.current.length > 48) {
      particlesRef.current = particlesRef.current.slice(-48);
    }
  }, []);

  // Trigger particle arcs whenever newly recognized words appear
  useEffect(() => {
    const count = wordTokens.length;
    if (count > prevWordCountRef.current && (phase === 'listening' || phase === 'done')) {
      spawnWordParticles(count - prevWordCountRef.current);
    }
    prevWordCountRef.current = count;
  }, [wordTokens.length, phase, spawnWordParticles]);

  // Auto-scroll live transcript container as words stream in
  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [combinedText]);

  // Detect browser support and microphone permission state
  const checkMicSupportAndPermission = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof window === 'undefined' ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      setMicPermission('unsupported');
      return;
    }

    if (navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        const mapState = (s: PermissionState): MicPermissionState =>
          s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'prompt';
        setMicPermission(mapState(status.state));
        status.onchange = () => {
          const next = mapState(status.state);
          setMicPermission(next);
          if (next === 'granted') {
            setBannerError(null);
          }
        };
      } catch {
        // Safari/Firefox may reject querying 'microphone'; leave as prompt until attempted
      }
    }
  }, []);

  useEffect(() => {
    void checkMicSupportAndPermission();
  }, [checkMicSupportAndPermission]);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  const cleanupHardwareCapture = useCallback(() => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.abort();
      } catch {
        // ignore cleanup errors
      }
      speechRecRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    freqDataRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      clearDemoTimers();
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      if (elapsedTimerRef.current !== null) window.clearInterval(elapsedTimerRef.current);
      cleanupHardwareCapture();
    };
  }, [clearDemoTimers, cleanupHardwareCapture]);

  // Elapsed timer during listening
  useEffect(() => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (phase !== 'listening') return;
    setElapsedSec(0);
    elapsedTimerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => {
      if (elapsedTimerRef.current !== null) {
        window.clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
    };
  }, [phase]);

  // Real-time HTML5 <canvas> waveform mound + particle arc loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const renderFrame = (timeMs: number) => {
      const t = timeMs * 0.001;
      const curPhase = phaseRef.current;
      const mode = vizModeRef.current;
      const isReduced = reducedMotionRef.current;

      ctx.clearRect(0, 0, width, height);

      // Sample frequency spectrum from AnalyserNode when available
      const analyser = analyserRef.current;
      const freqBuf = freqDataRef.current;
      let hasLiveSpectrum = false;
      if (analyser && freqBuf && curPhase === 'listening') {
        analyser.getByteFrequencyData(freqBuf);
        hasLiveSpectrum = true;
      }

      const colStep = mode === 'glyph' ? 9 : 8;
      // Leave room on bottom-right for circular mic/stop action button
      const maxMoundX = Math.max(80, width - 58);
      const cols = Math.max(12, Math.floor(maxMoundX / colStep));

      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < cols; c++) {
        const u = c / Math.max(1, cols - 1); // 0..1 across bottom mound
        // Smooth bell mound centered at u = 0.45
        const centerDist = (u - 0.45) / 0.45;
        const bell = Math.exp(-centerDist * centerDist * 2.1);

        let energy = 0.08;
        if (curPhase === 'idle') {
          const breathe = isReduced ? 0.12 : 0.08 + 0.05 * Math.sin(t * 1.4 + u * 4.5);
          energy = 0.1 + bell * breathe;
        } else if (curPhase === 'listening') {
          let bandEnergy = 0;
          if (hasLiveSpectrum && freqBuf) {
            const binIdx = Math.min(
              freqBuf.length - 1,
              Math.floor(Math.abs(u - 0.45) * 2 * (freqBuf.length * 0.55)),
            );
            bandEnergy = freqBuf[binIdx] / 255;
          } else {
            // Synthetic speech cadence when running Voice Demo mode
            const demoLvl = demoLevelRef.current;
            const syllabic = isReduced
              ? 0.45
              : 0.45 +
                0.35 * Math.sin(t * 11 + u * 8) +
                0.2 * Math.cos(t * 17 - u * 5);
            bandEnergy = Math.min(1, Math.max(0.08, demoLvl * syllabic));
          }
          const boosted = Math.pow(bandEnergy, 0.85);
          energy = 0.12 + bell * (0.22 + boosted * 0.72);
        } else if (curPhase === 'thinking') {
          const wave = isReduced
            ? 0.35
            : 0.3 + 0.28 * Math.sin(t * 5.5 - u * 9);
          energy = 0.14 + bell * wave;
        } else if (curPhase === 'done') {
          energy = 0.1 + bell * 0.18;
        } else if (curPhase === 'clearing') {
          energy = 0.04;
        }

        const clamped = Math.max(0.04, Math.min(1, energy));
        const maxRows = mode === 'glyph' ? 5 : 6;
        const activeRows = Math.max(1, Math.round(clamped * maxRows));
        const x = 14 + c * colStep;
        const rowPitch = mode === 'glyph' ? 9.5 : 8;

        for (let r = 0; r < activeRows; r++) {
          const y = height - 8 - r * rowPitch;
          const heightRatio = (r + 1) / maxRows;
          const isCrest = r >= activeRows - 1 && clamped > 0.38;

          if (mode === 'glyph') {
            const shimmerIdx = isReduced
              ? Math.floor(clamped * (GLYPH_RAMP.length - 1))
              : Math.min(
                  GLYPH_RAMP.length - 1,
                  Math.max(
                    1,
                    Math.floor(
                      (clamped * 0.72 +
                        0.28 * (0.5 + 0.5 * Math.sin(t * 8 + c * 0.7 + r))) *
                        (GLYPH_RAMP.length - 1),
                    ),
                  ),
                );
            const ch = GLYPH_RAMP[shimmerIdx] || ':';
            const alpha =
              curPhase === 'listening'
                ? 0.24 + heightRatio * 0.62
                : curPhase === 'thinking'
                  ? 0.22 + heightRatio * 0.45
                  : 0.14 + heightRatio * 0.25;
            ctx.fillStyle = isCrest
              ? `rgba(237, 169, 126, ${Math.min(0.95, alpha + 0.18)})`
              : `rgba(255, 255, 255, ${alpha})`;
            ctx.fillText(ch, x, y);
          } else {
            const alpha =
              curPhase === 'listening'
                ? 0.28 + heightRatio * 0.64
                : curPhase === 'thinking'
                  ? 0.24 + heightRatio * 0.48
                  : 0.14 + heightRatio * 0.26;
            const dotR = isCrest ? 1.85 : 1.45;
            ctx.beginPath();
            ctx.arc(x, y, dotR, 0, Math.PI * 2);
            ctx.fillStyle = isCrest
              ? `rgba(237, 169, 126, ${Math.min(0.96, alpha + 0.2)})`
              : curPhase === 'done' && r === activeRows - 1
                ? `rgba(140, 196, 163, ${Math.min(0.85, alpha + 0.15)})`
                : `rgba(255, 255, 255, ${alpha})`;
            ctx.fill();
          }
        }
      }

      // Draw arcing particles rising from mound into recognized words
      if (!isReduced && particlesRef.current.length > 0) {
        const surviving: Particle[] = [];
        for (const p of particlesRef.current) {
          p.progress += p.speed;
          if (p.progress >= 1) continue;
          const s = p.progress;
          const inv = 1 - s;
          const px = inv * inv * p.x0 + 2 * inv * s * p.cx + s * s * p.x1;
          const py = inv * inv * p.y0 + 2 * inv * s * p.cy + s * s * p.y1;
          const fade = Math.sin(s * Math.PI);
          ctx.beginPath();
          ctx.arc(px, py, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.amber
            ? `rgba(237, 169, 126, ${0.9 * fade})`
            : `rgba(255, 255, 255, ${0.8 * fade})`;
          ctx.fill();
          surviving.push(p);
        }
        particlesRef.current = surviving;
      }

      if (!isReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    // For reduced motion, redraw on phase/mode changes via interval fallback on resize
    const staticRedrawTimer = reducedMotion
      ? window.setInterval(() => renderFrame(performance.now()), 250)
      : null;

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (staticRedrawTimer !== null) window.clearInterval(staticRedrawTimer);
      ro.disconnect();
    };
  }, [reducedMotion]);

  const finishWithTranscript = useCallback(
    (rawTranscript: string, tag: string) => {
      const clean = rawTranscript.trim();
      if (!clean) {
        setFinalText('');
        setInterimText('');
        setSourceTag(null);
        setPhase('idle');
        setBannerError(
          'No speech detected. Try speaking closer to your microphone or use Voice Demo.',
        );
        return;
      }

      setFinalText(clean);
      setInterimText('');
      setSourceTag(tag);
      setPhase('done');
      setBannerError(null);
      onTranscriptReady(clean);

      if (autoSubmitRef.current && onAutoSubmit) {
        onAutoSubmit(clean);
      }
    },
    [onTranscriptReady, onAutoSubmit],
  );

  const transcribeAudioBlob = useCallback(
    async (blob: Blob, fallbackText: string) => {
      try {
        const audioBase64 = await blobToBase64(blob);
        let lastErrorMsg = 'Could not transcribe audio. Please retry.';

        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetch('/api/audio/transcribe', {
            method: 'POST',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              audioBase64,
              mimeType: blob.type || 'audio/webm',
            }),
          });

          const rawBody = await res.text();
          let json: {
            ok?: boolean;
            transcript?: string;
            emptySpeech?: boolean;
            error?: string;
          } | null = null;

          try {
            json = rawBody
              ? (JSON.parse(rawBody) as {
                  ok?: boolean;
                  transcript?: string;
                  emptySpeech?: boolean;
                  error?: string;
                })
              : null;
          } catch {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 450));
              continue;
            }
            if (fallbackText.trim()) {
              finishWithTranscript(fallbackText, 'Web Speech');
              return;
            }
            setPhase('idle');
            setBannerError(
              `Transcription service returned a non-JSON response (HTTP ${res.status}). Please retry or use Voice Demo.`,
            );
            return;
          }

          if (res.ok && json?.ok) {
            if (json.transcript?.trim()) {
              finishWithTranscript(json.transcript, 'Gemini Audio');
              return;
            }
            if (fallbackText.trim()) {
              finishWithTranscript(fallbackText, 'Web Speech');
              return;
            }
            setPhase('idle');
            setBannerError(
              'No speech detected in recording. Speak closer to the microphone or try Voice Demo.',
            );
            return;
          }

          lastErrorMsg =
            json?.error || `Transcription failed (HTTP ${res.status}). Please retry.`;
          if (
            attempt === 0 &&
            (res.status === 500 ||
              res.status === 502 ||
              res.status === 503 ||
              res.status === 504)
          ) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          break;
        }

        if (fallbackText.trim()) {
          finishWithTranscript(fallbackText, 'Web Speech');
          return;
        }
        setPhase('idle');
        setBannerError(lastErrorMsg);
      } catch (err) {
        if (fallbackText.trim()) {
          finishWithTranscript(fallbackText, 'Web Speech');
          return;
        }
        setPhase('idle');
        setBannerError(
          err instanceof Error
            ? err.message
            : 'Network error while transcribing audio.',
        );
      }
    },
    [finishWithTranscript],
  );

  const stopLiveRecording = useCallback(() => {
    if (stopInProgressRef.current) return;
    stopInProgressRef.current = true;

    if (isDemoActive) {
      clearDemoTimers();
      setIsDemoActive(false);
      demoLevelRef.current = 0;
      const partial = [finalText, interimText].filter(Boolean).join(' ').trim();
      setPhase('thinking');
      const timerId = window.setTimeout(() => {
        finishWithTranscript(partial || demoUtterance, 'Voice Demo');
        stopInProgressRef.current = false;
      }, 650);
      demoTimersRef.current.push(timerId);
      return;
    }

    setPhase('thinking');

    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const fallback = speechTranscriptRef.current.trim();
        cleanupHardwareCapture();
        stopInProgressRef.current = false;
        if (blob.size > 0) {
          void transcribeAudioBlob(blob, fallback);
        } else {
          finishWithTranscript(fallback, 'Web Speech');
        }
      };
      try {
        recorder.stop();
      } catch {
        const fallback = speechTranscriptRef.current.trim();
        cleanupHardwareCapture();
        stopInProgressRef.current = false;
        finishWithTranscript(fallback, 'Web Speech');
      }
    } else {
      const fallback = speechTranscriptRef.current.trim();
      cleanupHardwareCapture();
      stopInProgressRef.current = false;
      finishWithTranscript(fallback, 'Web Speech');
    }
  }, [
    isDemoActive,
    clearDemoTimers,
    finalText,
    interimText,
    demoUtterance,
    finishWithTranscript,
    cleanupHardwareCapture,
    transcribeAudioBlob,
  ]);

  const startLiveRecording = useCallback(async () => {
    if (disabled || phase === 'listening' || phase === 'thinking') return;
    clearDemoTimers();
    setIsDemoActive(false);
    setBannerError(null);
    setSourceTag(null);
    setFinalText('');
    setInterimText('');
    speechTranscriptRef.current = '';
    audioChunksRef.current = [];
    prevWordCountRef.current = 0;
    stopInProgressRef.current = false;

    if (micPermission === 'unsupported') {
      setBannerError(
        'Microphone capture is not supported in this browser. Use Voice Demo or type below.',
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
      setMicPermission('granted');
      streamRef.current = stream;

      // Setup AudioContext + AnalyserNode for bottom waveform mound
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        freqDataRef.current = new Uint8Array(
          new ArrayBuffer(analyser.frequencyBinCount),
        );
      }

      // Setup MediaRecorder for accurate server-side transcription on stop
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedType = preferredTypes.find(
        (t) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t),
      );
      let recorder: MediaRecorder;
      try {
        recorder = supportedType
          ? new MediaRecorder(stream, {
              mimeType: supportedType,
              audioBitsPerSecond: 32000,
            })
          : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      } catch {
        recorder = supportedType
          ? new MediaRecorder(stream, { mimeType: supportedType })
          : new MediaRecorder(stream);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;

      // Setup Web Speech API for real-time interim word streaming
      const SpeechCtor = getSpeechRecognitionCtor();
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = 'en-IN';
          let committed = '';
          rec.onresult = (event) => {
            let latestInterim = '';
            let newCommitted = '';
            for (let i = 0; i < event.results.length; i++) {
              const res = event.results[i];
              const chunk = res[0]?.transcript ?? '';
              if (res.isFinal) {
                newCommitted += `${chunk.trim()} `;
              } else {
                latestInterim += `${chunk.trim()} `;
              }
            }
            committed = newCommitted.trim();
            const cleanInterim = latestInterim.trim();
            speechTranscriptRef.current = [committed, cleanInterim]
              .filter(Boolean)
              .join(' ')
              .trim();
            setFinalText(committed);
            setInterimText(cleanInterim);
          };
          rec.onerror = () => {
            // Non-fatal: MediaRecorder continues recording for server transcription
          };
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // Web Speech unavailable; MediaRecorder still captures cleanly
        }
      }

      setPhase('listening');
    } catch (err) {
      cleanupHardwareCapture();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicPermission('denied');
        setBannerError(
          'Microphone permission was denied. Allow mic access in your browser bar and click Retry, or preview with Voice Demo.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setBannerError(
          'No microphone device found. Connect a microphone or click Voice Demo to preview dictation.',
        );
      } else {
        setBannerError(
          err instanceof Error
            ? `Could not access microphone: ${err.message}`
            : 'Microphone unavailable. Try Voice Demo or type below.',
        );
      }
      setPhase('idle');
    }
  }, [disabled, phase, micPermission, clearDemoTimers, cleanupHardwareCapture]);

  const startDemoPreview = useCallback(() => {
    if (disabled || phase === 'listening' || phase === 'thinking') return;
    cleanupHardwareCapture();
    clearDemoTimers();
    setBannerError(null);
    setSourceTag(null);
    setFinalText('');
    setInterimText('');
    prevWordCountRef.current = 0;
    stopInProgressRef.current = false;
    setIsDemoActive(true);
    setPhase('listening');
    demoLevelRef.current = 0.72;

    const words = demoUtterance.split(/\s+/);
    const stepMs = reducedMotion ? 35 : 95;

    words.forEach((_, idx) => {
      const id = window.setTimeout(() => {
        const committed = words.slice(0, Math.max(0, idx - 1)).join(' ');
        const interim = words.slice(Math.max(0, idx - 1), idx + 1).join(' ');
        setFinalText(committed);
        setInterimText(interim);
        demoLevelRef.current = 0.45 + Math.random() * 0.5;
      }, (idx + 1) * stepMs);
      demoTimersRef.current.push(id);
    });

    const thinkAt = (words.length + 2) * stepMs;
    const thinkId = window.setTimeout(() => {
      setFinalText(demoUtterance);
      setInterimText('');
      demoLevelRef.current = 0.2;
      setPhase('thinking');
    }, thinkAt);
    demoTimersRef.current.push(thinkId);

    const doneId = window.setTimeout(() => {
      setIsDemoActive(false);
      demoLevelRef.current = 0;
      finishWithTranscript(demoUtterance, 'Voice Demo');
    }, thinkAt + (reducedMotion ? 180 : 900));
    demoTimersRef.current.push(doneId);
  }, [
    disabled,
    phase,
    demoUtterance,
    cleanupHardwareCapture,
    clearDemoTimers,
    reducedMotion,
    finishWithTranscript,
  ]);

  const handleClear = useCallback(() => {
    clearDemoTimers();
    cleanupHardwareCapture();
    setIsDemoActive(false);
    demoLevelRef.current = 0;
    setPhase('clearing');
    setBannerError(null);

    if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(() => {
      setFinalText('');
      setInterimText('');
      setSourceTag(null);
      prevWordCountRef.current = 0;
      setPhase('idle');
      onClearTranscript?.();
    }, reducedMotion ? 40 : 240);
  }, [clearDemoTimers, cleanupHardwareCapture, reducedMotion, onClearTranscript]);

  const handleActionButtonClick = () => {
    if (disabled) return;
    if (phase === 'listening') {
      stopLiveRecording();
    } else if (phase === 'idle' || phase === 'done') {
      void startLiveRecording();
    }
  };

  const wordCount = wordTokens.length;

  return (
    <div className="space-y-2.5">
      {/* Main 136px Obsidian Voice Card */}
      <div
        ref={cardRef}
        className={`relative h-[136px] w-full overflow-hidden rounded-2xl border transition-colors duration-200 bg-[#080808] ${
          phase === 'listening'
            ? 'border-[#EDA97E] shadow-[0_0_0_1px_rgba(237, 169, 126,0.28)]'
            : phase === 'thinking'
              ? 'border-[#FFFFFF]/45'
              : phase === 'done'
                ? 'border-[#8CC4A3]/60'
                : 'border-[#FFFFFF]/18'
        }`}
      >
        {/* Top-Left Live Transcript Region */}
        <div
          ref={transcriptBoxRef}
          aria-live="polite"
          aria-atomic="false"
          className="relative z-10 h-[92px] overflow-y-auto px-4 pt-3.5 pr-32 no-scrollbar"
        >
          <motion.div
            animate={
              phase === 'clearing'
                ? { opacity: 0, y: -4 }
                : { opacity: 1, y: 0 }
            }
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="text-sm leading-relaxed"
          >
            {wordTokens.length === 0 ? (
              <p className="text-[#A3A3A3] text-xs sm:text-[13px] leading-relaxed">
                {phase === 'listening'
                  ? listeningPlaceholder
                  : phase === 'thinking'
                    ? 'Transcribing recorded audio…'
                    : idlePlaceholder}
              </p>
            ) : (
              <p className="flex flex-wrap gap-x-1 gap-y-0.5 font-sans text-[13px] sm:text-sm leading-snug">
                {wordTokens.map((tok) => (
                  <motion.span
                    key={tok.id}
                    initial={
                      reducedMotion
                        ? false
                        : { opacity: 0.25, filter: 'blur(5px)', y: 4 }
                    }
                    animate={{
                      opacity: tok.interim ? 0.65 : 0.98,
                      filter: 'blur(0px)',
                      y: 0,
                    }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
                    }
                    className={
                      tok.interim ? 'text-[#A3A3A3] italic' : 'text-[#FFFFFF]'
                    }
                  >
                    {tok.text}
                  </motion.span>
                ))}
              </p>
            )}
          </motion.div>
        </div>

        {/* Top-Right Tabular Status Indicator */}
        <div className="pointer-events-none absolute top-3.5 right-4 z-10 flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
          {phase === 'listening' && (
            <>
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full bg-[#EDA97E] ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
              />
              <span className="text-[#FFFFFF] font-medium">
                {formatElapsed(elapsedSec)}
              </span>
            </>
          )}
          {phase === 'thinking' && (
            <>
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full bg-[#EDA97E] ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
              />
              <span className="text-[#EDA97E]">thinking</span>
            </>
          )}
          {phase === 'done' && (
            <span className="text-[#8CC4A3]">
              done · {wordCount}w
            </span>
          )}
          {phase === 'clearing' && (
            <span className="text-[#A3A3A3]">clearing</span>
          )}
          {phase === 'idle' && (
            <span className="text-[#A3A3A3]">0:00</span>
          )}
        </div>

        {/* Bottom-Edge Audio-Reactive Canvas Mound */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[58px] w-full"
        />

        {/* Bottom-Right Morphing Circular Action Button */}
        <motion.button
          type="button"
          disabled={disabled || phase === 'thinking' || phase === 'clearing'}
          onClick={handleActionButtonClick}
          whileTap={reducedMotion ? undefined : { scale: 0.93 }}
          aria-label={
            phase === 'listening'
              ? 'Stop voice recording'
              : phase === 'thinking'
                ? 'Transcribing audio'
                : 'Start voice dictation'
          }
          className={`absolute bottom-3 right-3 z-20 flex size-[42px] items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/60 disabled:cursor-not-allowed ${
            phase === 'listening'
              ? 'border-[#F07167] bg-[#F07167] text-[#080808] shadow-[0_0_18px_rgba(240,113,103,0.45)] hover:bg-[#F07167]/90'
              : phase === 'thinking'
                ? 'border-[#EDA97E]/50 bg-[#1A1A1A] text-[#EDA97E]'
                : 'border-[#FFFFFF] bg-[#FFFFFF] text-[#080808] hover:bg-[#FFFFFF]/90 disabled:opacity-45'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {phase === 'listening' ? (
              <motion.span
                key="stop"
                initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={reducedMotion ? undefined : { scale: 0.6, opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.14 }}
                className="flex items-center justify-center"
              >
                <Square className="size-3.5 fill-current" />
              </motion.span>
            ) : phase === 'thinking' ? (
              <motion.span
                key="dots"
                initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={reducedMotion ? undefined : { scale: 0.7, opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.14 }}
                className="flex items-center gap-[3px]"
              >
                {[0, 1, 2].map((dot) => (
                  <motion.span
                    key={dot}
                    className="size-1 rounded-full bg-[#EDA97E]"
                    animate={
                      reducedMotion
                        ? undefined
                        : { opacity: [0.3, 1, 0.3], y: [0, -2, 0] }
                    }
                    transition={
                      reducedMotion
                        ? undefined
                        : {
                            duration: 0.8,
                            repeat: Infinity,
                            delay: dot * 0.16,
                          }
                    }
                  />
                ))}
              </motion.span>
            ) : (
              <motion.span
                key="mic"
                initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={reducedMotion ? undefined : { scale: 0.7, opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.14 }}
                className="flex items-center justify-center"
              >
                <Mic className="size-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Compact Control Strip: Visualizer Mode, Auto-submit, Voice Demo, Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A3A3A3]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Glyph vs Dot-Matrix Segmented Control */}
          <div
            role="group"
            aria-label="Waveform visualizer mode"
            className="inline-flex items-center rounded-full border border-[#FFFFFF]/16 bg-[#080808] p-0.5"
          >
            <button
              type="button"
              onClick={() => setVizMode('glyph')}
              className={`rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors ${
                vizMode === 'glyph'
                  ? 'bg-[#FFFFFF] text-[#080808]'
                  : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
              }`}
            >
              Glyph
            </button>
            <button
              type="button"
              onClick={() => setVizMode('dots')}
              className={`rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors ${
                vizMode === 'dots'
                  ? 'bg-[#FFFFFF] text-[#080808]'
                  : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
              }`}
            >
              Dots
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoSubmit}
            onClick={() => setAutoSubmit((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
              autoSubmit
                ? 'border-[#EDA97E]/60 bg-[#EDA97E]/12 text-[#EDA97E]'
                : 'border-[#FFFFFF]/16 bg-[#080808] text-[#A3A3A3] hover:text-[#FFFFFF]'
            }`}
          >
            <Zap className="size-3" />
            <span>Auto-submit</span>
          </button>

          {sourceTag && phase === 'done' && (
            <span className="font-mono text-[10px] text-[#A3A3A3]">
              via {sourceTag}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled || phase === 'listening' || phase === 'thinking'}
            onClick={startDemoPreview}
            className="inline-flex items-center gap-1 rounded-full border border-[#EDA97E]/45 bg-[#161614] px-3 py-1 text-[11px] font-medium text-[#EDA97E] hover:bg-[#EDA97E]/12 disabled:opacity-40 transition-colors"
          >
            <Sparkles className="size-3 text-[#EDA97E]" />
            <span>Voice Demo</span>
          </button>

          {(combinedText.length > 0 || phase === 'done') &&
            phase !== 'listening' &&
            phase !== 'thinking' && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/16 bg-[#080808] px-3 py-1 text-[11px] font-medium text-[#A3A3A3] hover:border-[#FFFFFF]/35 hover:text-[#FFFFFF] transition-colors"
              >
                <RotateCcw className="size-3" />
                <span>Clear</span>
              </button>
            )}
        </div>
      </div>

      {/* Microphone Permission / Error Inline Banner */}
      {(micPermission === 'denied' ||
        micPermission === 'unsupported' ||
        bannerError) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#F07167]/50 bg-[#0B0B0B] px-3.5 py-2.5 text-xs text-[#FFFFFF]"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="size-4 text-[#F07167] shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              {bannerError ??
                (micPermission === 'unsupported'
                  ? 'Browser audio recording is unavailable here. Use Voice Demo or type the statement below.'
                  : 'Microphone access is blocked. Enable mic permission in your browser settings and retry, or use Voice Demo.')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {micPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void startLiveRecording()}
                className="inline-flex items-center gap-1 rounded-full bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#080808] hover:bg-[#FFFFFF]/90"
              >
                <RefreshCw className="size-3" />
                Retry Mic
              </button>
            )}
            <button
              type="button"
              onClick={startDemoPreview}
              className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 py-1 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
            >
              Voice Demo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
