import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type {
  DataSourceType,
  GroundingCitation,
  Language,
  MandiPriceRecord,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import { GeminiVoiceOrb } from './GeminiVoiceOrb';

export interface VoicePortalContext {
  preferredLanguage?: string;
  activeView?: string;
  userRole?: string;
  activeDataSource?: DataSourceType;
  visibleRecords?: MandiPriceRecord[];
  sharedTripsSummary?: Array<{
    origin: string;
    destination: string;
    travelDate: string;
    availableCapacityKg: number;
    estimatedTotalCost: number;
    vehicleType: string;
    organizerName: string;
  }>;
  buyerRequirementsSummary?: Array<{
    commodity: string;
    category?: string;
    quantityKg: number;
    deliveryLocation: string;
    expectedPricePerKg: number;
    buyerName: string;
    paymentTerms?: string;
  }>;
  profitSnapshot?: {
    commodity: string;
    startingLocation: string;
    destinationMarket: string;
    quantityKg: number;
    netProfit: number;
    breakevenSellingPricePerKg: number;
  };
}

export type VoiceCategory =
  | 'Market Prices'
  | 'Groceries & Staples'
  | 'Goods & Farm Services'
  | 'Net Profit'
  | 'Bulk Buyers'
  | 'Shared Transport'
  | 'Advisory';

interface VoiceToolCard {
  tool: string;
  category: VoiceCategory;
  summary: string;
  citations?: GroundingCitation[];
  items?: Array<Record<string, unknown>>;
}

interface TranscriptLine {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  category: VoiceCategory;
  entities: string[];
  citations?: GroundingCitation[];
  toolCard?: VoiceToolCard;
  isStreaming?: boolean;
}

interface VoiceAgentDrawerProps {
  open: boolean;
  s: AppStrings;
  uiLanguage: Language;
  portalContext: VoicePortalContext;
  onClose: () => void;
}

const VOICE_LANGUAGES = [
  { id: 'auto', label: 'Auto-Detect' },
  { id: 'te', label: 'తెలుగు (Telugu)' },
  { id: 'hi', label: 'हिन्दी (Hindi)' },
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ் (Tamil)' },
  { id: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { id: 'mr', label: 'मराठी (Marathi)' },
];

const TOPIC_FILTERS: Array<'All' | VoiceCategory> = [
  'All',
  'Market Prices',
  'Groceries & Staples',
  'Goods & Farm Services',
  'Bulk Buyers',
  'Shared Transport',
  'Net Profit',
];

function classifyTranscriptCategory(text: string): VoiceCategory {
  const q = text.toLowerCase();
  if (
    /transport|truck|vehicle|tata ace|lorry|shared|route|pickup|corridor|వాహన|రవాణా|गाड़ी|वाहन/.test(q)
  ) {
    return 'Shared Transport';
  }
  if (
    /buyer|wholesaler|supermarket|bulk|kirana|exporter|purchase|order|కొనుగోలు|వ్యాపారి|खरीदार/.test(q)
  ) {
    return 'Bulk Buyers';
  }
  if (
    /profit|loss|spoilage|breakeven|commission|margin|expense|calculate|లాభం|నష్టం|మునాఫా|मुनाफा|लाभ/.test(
      q
    )
  ) {
    return 'Net Profit';
  }
  if (/tractor|cold storage|crate|gunny|plough|harvester|service|rental|₹\/km|₹\/acre/.test(q)) {
    return 'Goods & Farm Services';
  }
  if (/rice|dal|atta|flour|oil|sugar|jaggery|grocery|groceries|బియ్యం|పప్పు|నూనె|चावल|दाल|तेल/.test(q)) {
    return 'Groceries & Staples';
  }
  if (
    /price|mandi|rate|tomato|onion|potato|chilli|turmeric|paddy|maize|banana|ధర|మండి|भाव|मंडी/.test(q)
  ) {
    return 'Market Prices';
  }
  return 'Advisory';
}

function extractKeyEntities(text: string): string[] {
  const found: string[] = [];
  const priceMatch = text.match(/₹\s?\d[\d,]*(?:\.\d+)?(?:\s*\/\s*(?:kg|quintal|qtl|km|bag|acre|litre|day))?/gi);
  if (priceMatch) {
    for (const p of priceMatch.slice(0, 2)) {
      found.push(p.replace(/\s+/g, ' ').trim());
    }
  }
  const qtyMatch = text.match(/\b\d[\d,]*(?:\.\d+)?\s*(?:kg|tonnes|tons|quintal|qtl)\b/gi);
  if (qtyMatch) {
    found.push(qtyMatch[0].trim());
  }
  const crops = [
    'Tomato',
    'Onion',
    'Potato',
    'Chillies',
    'Turmeric',
    'Paddy',
    'Sona Masuri',
    'Toor Dal',
    'Cold Storage',
    'Hyderabad',
    'Kurnool',
    'Guntur',
    'Vijayawada',
    'Bengaluru',
  ];
  for (const crop of crops) {
    if (text.toLowerCase().includes(crop.toLowerCase()) && !found.includes(crop)) {
      found.push(crop);
    }
    if (found.length >= 4) break;
  }
  return found;
}

function mergeStreamChunk(existing: string, incoming: string): string {
  const cleanedIncoming = incoming.replace(/\r/g, '');
  if (!existing) return cleanedIncoming.replace(/^\s+/, '');
  if (existing.endsWith(' ') && cleanedIncoming.startsWith(' ')) {
    return (existing + cleanedIncoming.slice(1)).replace(/ {2,}/g, ' ');
  }
  return (existing + cleanedIncoming).replace(/ {2,}/g, ' ');
}

function floatTo16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples = input;

  if (inputSampleRate !== targetRate && inputSampleRate > targetRate) {
    const ratio = inputSampleRate / targetRate;
    const outLen = Math.floor(input.length / ratio);
    const resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = Math.min(input.length - 1, Math.floor(i * ratio));
      resampled[i] = input[idx];
    }
    samples = resampled;
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const VoiceAgentDrawer: React.FC<VoiceAgentDrawerProps> = ({
  open,
  s,
  uiLanguage,
  portalContext,
  onClose,
}) => {
  const [voiceLang, setVoiceLang] = useState<string>('auto');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'fallback' | 'error'>('idle');
  const [livePhase, setLivePhase] = useState<'listening' | 'thinking' | 'speaking'>('listening');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [speakerLevel, setSpeakerLevel] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptLine[]>([]);
  const [topicFilter, setTopicFilter] = useState<'All' | VoiceCategory>('All');
  const [pendingToolCard, setPendingToolCard] = useState<VoiceToolCard | null>(null);
  const [textInput, setTextInput] = useState('');
  const [isGeneratingReply, setIsGeneratingReply] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [supportsLiveWs, setSupportsLiveWs] = useState<boolean | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const isLiveRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const portalContextRef = useRef(portalContext);
  const activeTurnIdRef = useRef<{ user: string | null; assistant: string | null }>({
    user: null,
    assistant: null,
  });
  const lastMeterUpdateRef = useRef<number>(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Sample speaker output energy for 3D orb responsiveness during Gemini speech
  useEffect(() => {
    if (!open) return;
    if (livePhase !== 'speaking' && !speakingId) {
      setSpeakerLevel(0);
      return;
    }
    const buf = new Uint8Array(64);
    const id = window.setInterval(() => {
      if (playbackAnalyserRef.current && activeSourcesRef.current.size > 0) {
        playbackAnalyserRef.current.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        setSpeakerLevel(Math.min(1, sum / (buf.length * 140)));
      } else if (speakingId) {
        // Gentle cadence when playing HTTP TTS audio
        const pulse = 0.35 + 0.35 * Math.abs(Math.sin(Date.now() * 0.009));
        setSpeakerLevel(pulse);
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [open, livePhase, speakingId]);

  useEffect(() => {
    portalContextRef.current = portalContext;
    if (wsRef.current?.readyState === WebSocket.OPEN && isLiveRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          language: voiceLang,
          context: portalContext,
        })
      );
    }
  }, [portalContext, voiceLang]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [transcripts.length, pendingToolCard]);

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextStartTimeRef.current = playbackCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setSpeakingId(null);
    setSpeakerLevel(0);
    if (isLiveRef.current) {
      setLivePhase('listening');
    }
  }, []);

  const stopVoiceSession = useCallback(() => {
    isLiveRef.current = false;
    setStatus('idle');
    setActiveTool(null);
    setMicLevel(0);
    setSpeakerLevel(0);
    setLivePhase('listening');
    activeTurnIdRef.current = { user: null, assistant: null };
    stopAllPlayback();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close().catch(() => undefined);
      captureCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    playbackAnalyserRef.current = null;
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close().catch(() => undefined);
      playbackCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
  }, [stopAllPlayback]);

  useEffect(() => {
    if (!open && isLiveRef.current) {
      stopVoiceSession();
    }
    return () => {
      if (isLiveRef.current) {
        stopVoiceSession();
      }
    };
  }, [open, stopVoiceSession]);

  const finalizeActiveTurns = useCallback((roleToClose?: 'user' | 'assistant') => {
    if (!roleToClose || roleToClose === 'user') activeTurnIdRef.current.user = null;
    if (!roleToClose || roleToClose === 'assistant') activeTurnIdRef.current.assistant = null;
    setTranscripts((prev) =>
      prev.map((line) =>
        line.isStreaming && (!roleToClose || line.role === roleToClose)
          ? {
              ...line,
              isStreaming: false,
              text: line.text.trim(),
              category: line.toolCard?.category || classifyTranscriptCategory(line.text),
              entities: extractKeyEntities(line.text),
            }
          : line
      )
    );
  }, []);

  const pushTranscriptChunk = useCallback(
    (
      role: 'user' | 'assistant',
      chunk: string,
      opts?: {
        complete?: boolean;
        category?: VoiceCategory;
        citations?: GroundingCitation[];
        toolCard?: VoiceToolCard;
      }
    ): string => {
      const hasContent = chunk.replace(/\s+/g, '').length > 0;
      if (!hasContent && !opts?.complete) return '';

      const opposite = role === 'user' ? 'assistant' : 'user';
      if (activeTurnIdRef.current[opposite]) {
        finalizeActiveTurns(opposite);
      }

      const activeId = activeTurnIdRef.current[role];
      const lineId = activeId || `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (!opts?.complete) {
        activeTurnIdRef.current[role] = lineId;
      } else {
        activeTurnIdRef.current[role] = null;
      }

      setTranscripts((prev) => {
        const idx = prev.findIndex((t) => t.id === lineId);
        if (idx >= 0) {
          const existing = prev[idx];
          const nextText = mergeStreamChunk(existing.text, chunk);
          const nextCategory =
            opts?.category ||
            existing.toolCard?.category ||
            classifyTranscriptCategory(nextText);
          const updated: TranscriptLine = {
            ...existing,
            text: opts?.complete ? nextText.trim() : nextText,
            category: nextCategory,
            entities: extractKeyEntities(nextText),
            citations: opts?.citations || existing.citations,
            toolCard: opts?.toolCard || existing.toolCard,
            isStreaming: !opts?.complete,
          };
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        }

        const initialText = opts?.complete ? chunk.trim() : chunk.replace(/^\s+/, '');
        const initialCard =
          opts?.toolCard || (role === 'assistant' ? pendingToolCard || undefined : undefined);
        const created: TranscriptLine = {
          id: lineId,
          role,
          text: initialText,
          category: opts?.category || initialCard?.category || classifyTranscriptCategory(initialText),
          entities: extractKeyEntities(initialText),
          citations: opts?.citations || initialCard?.citations,
          toolCard: initialCard,
          isStreaming: !opts?.complete,
        };
        return [...prev, created];
      });

      if (role === 'assistant' && pendingToolCard) {
        setPendingToolCard(null);
      }

      return lineId;
    },
    [finalizeActiveTurns, pendingToolCard]
  );

  const enqueueAudioChunk = (base64Pcm: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;

    const floatData = base64PcmToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    setLivePhase('speaking');
    const audioBuf = ctx.createBuffer(1, floatData.length, 24000);
    audioBuf.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = audioBuf;
    if (playbackAnalyserRef.current) {
      source.connect(playbackAnalyserRef.current);
    } else {
      source.connect(ctx.destination);
    }

    const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuf.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && isLiveRef.current) {
        setLivePhase('listening');
      }
    };
  };

  const speakViaBrowserFallback = (lineId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeakingId(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const cleanText = text.replace(/[*#`_]/g, '').slice(0, 600);
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang =
        voiceLang === 'hi' || (voiceLang === 'auto' && uiLanguage === 'hi')
          ? 'hi-IN'
          : voiceLang === 'te' || (voiceLang === 'auto' && uiLanguage === 'te')
            ? 'te-IN'
            : 'en-IN';
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      setSpeakingId(lineId);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingId(null);
    }
  };

  const speakViaHttpTts = async (lineId: string, text: string) => {
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(lineId);
    try {
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1000) }),
      });
      const data = await res.json();
      if (!res.ok || !data?.audioBase64) {
        speakViaBrowserFallback(lineId, text);
        return;
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      htmlAudioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => speakViaBrowserFallback(lineId, text);
      await audio.play();
    } catch {
      speakViaBrowserFallback(lineId, text);
    }
  };

  useEffect(() => {
    if (!open || supportsLiveWs !== null) return;
    let active = true;
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setSupportsLiveWs(data?.supportsWebSocket !== false);
        }
      })
      .catch(() => {
        if (active) setSupportsLiveWs(true);
      });
    return () => {
      active = false;
    };
  }, [open, supportsLiveWs]);

  const startVoiceSession = async () => {
    stopVoiceSession();
    setStatus('connecting');
    setErrorMsg(null);

    if (supportsLiveWs === false) {
      setStatus('fallback');
      setErrorMsg(
        'Serverless host detected: Interactive Voice Reply with Gemini Search Grounding and spoken audio is ready below.'
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('fallback');
      setErrorMsg(
        'Live microphone capture is unavailable in this browser context. Interactive Gemini Voice Reply remains active with spoken audio.'
      );
      return;
    }

    try {
      const playbackCtx = new AudioContext({ sampleRate: 24000 });
      await playbackCtx.resume();
      const analyser = playbackCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.connect(playbackCtx.destination);
      playbackAnalyserRef.current = analyser;
      playbackCtxRef.current = playbackCtx;
      nextStartTimeRef.current = playbackCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/voice-agent?lang=${encodeURIComponent(
        voiceLang === 'auto' ? uiLanguage : voiceLang
      )}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const connectTimeout = window.setTimeout(() => {
        if (!isLiveRef.current && wsRef.current === ws) {
          stopVoiceSession();
          setStatus('fallback');
          setErrorMsg(
            'Live streaming WebSocket is unavailable on this host. Switched to Interactive Voice Reply mode with Gemini Search Grounding.'
          );
        }
      }, 6500);

      ws.onopen = async () => {
        const captureCtx = new AudioContext({ sampleRate: 16000 });
        await captureCtx.resume();
        captureCtxRef.current = captureCtx;

        const source = captureCtx.createMediaStreamSource(stream);
        const processor = captureCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (ev) => {
          if (!isLiveRef.current || wsRef.current?.readyState !== WebSocket.OPEN) return;
          const inputData = ev.inputBuffer.getChannelData(0);

          const now = Date.now();
          if (now - lastMeterUpdateRef.current > 60) {
            let sum = 0;
            for (let i = 0; i < inputData.length; i += 4) {
              sum += inputData[i] * inputData[i];
            }
            const rms = Math.sqrt(sum / (inputData.length / 4));
            setMicLevel(Math.min(1, rms * 8));
            lastMeterUpdateRef.current = now;
          }

          const b64 = floatTo16kPcmBase64(inputData, captureCtx.sampleRate);
          wsRef.current.send(JSON.stringify({ type: 'audio', audio: b64 }));
        };

        source.connect(processor);
        processor.connect(captureCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            tool?: string;
            category?: VoiceCategory;
            summary?: string;
            citations?: GroundingCitation[];
            items?: Array<Record<string, unknown>>;
            status?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            window.clearTimeout(connectTimeout);
            isLiveRef.current = true;
            setStatus('live');
            setLivePhase('listening');
            ws.send(
              JSON.stringify({
                type: 'context_update',
                language: voiceLang === 'auto' ? 'auto' : voiceLang,
                context: portalContextRef.current,
              })
            );
          } else if (msg.type === 'audio' && msg.data) {
            setActiveTool(null);
            enqueueAudioChunk(msg.data);
          } else if (msg.type === 'input_transcript' && msg.text) {
            setLivePhase('listening');
            pushTranscriptChunk('user', msg.text, { complete: false });
          } else if (msg.type === 'output_transcript' && msg.text) {
            setLivePhase('speaking');
            pushTranscriptChunk('assistant', msg.text, { complete: false });
          } else if (msg.type === 'turn_complete') {
            finalizeActiveTurns();
            setActiveTool(null);
            if (activeSourcesRef.current.size === 0) {
              setLivePhase('listening');
            }
          } else if (msg.type === 'tool_status' && msg.tool) {
            setActiveTool(msg.tool);
            setLivePhase('thinking');
          } else if (msg.type === 'tool_result' && msg.tool) {
            const card: VoiceToolCard = {
              tool: msg.tool,
              category: msg.category || 'Advisory',
              summary: msg.summary || msg.tool,
              citations: msg.citations,
              items: msg.items,
            };
            setPendingToolCard(card);
          } else if (msg.type === 'interaction_status' && msg.status) {
            const low = msg.status.toLowerCase();
            if (low.includes('think') || low.includes('process')) setLivePhase('thinking');
            else if (low.includes('speak')) setLivePhase('speaking');
            else setLivePhase('listening');
          } else if (msg.type === 'interrupted') {
            stopAllPlayback();
            finalizeActiveTurns();
          } else if (msg.type === 'error') {
            window.clearTimeout(connectTimeout);
            stopVoiceSession();
            setStatus('fallback');
            setErrorMsg(
              `${msg.message || 'Live voice unavailable.'} Interactive Voice Reply mode remains active.`
            );
          } else if (msg.type === 'closed') {
            if (isLiveRef.current) {
              stopVoiceSession();
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        stopVoiceSession();
        setStatus('fallback');
        setErrorMsg(
          'Live microphone streaming is unavailable on this host. Interactive Voice Reply mode is active.'
        );
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        if (isLiveRef.current) {
          stopVoiceSession();
        }
      };
    } catch (err: unknown) {
      stopVoiceSession();
      const errName = err instanceof DOMException ? err.name : '';
      const rawMsg = err instanceof Error ? err.message : '';
      const isPermissionIssue =
        errName === 'NotAllowedError' ||
        errName === 'SecurityError' ||
        /not allowed|denied|permission/i.test(rawMsg);

      setStatus('fallback');
      setErrorMsg(
        isPermissionIssue
          ? 'Microphone permission is restricted by your browser or embedded window. Interactive Voice Reply stays active with spoken audio.'
          : rawMsg || 'Microphone unavailable. You can still use Interactive Voice Reply.'
      );
    }
  };

  const handleSendQuestion = async (promptText?: string) => {
    const msg = (promptText ?? textInput).trim();
    if (!msg || isGeneratingReply) return;
    if (!promptText) setTextInput('');

    if (wsRef.current?.readyState === WebSocket.OPEN && isLiveRef.current) {
      pushTranscriptChunk('user', msg, { complete: true });
      setLivePhase('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text: msg }));
      return;
    }

    pushTranscriptChunk('user', msg, { complete: true });
    setIsGeneratingReply(true);
    setErrorMsg(null);

    try {
      const targetLang: Language =
        voiceLang === 'hi' || voiceLang === 'te' || voiceLang === 'en'
          ? voiceLang
          : uiLanguage;

      const history = transcripts
        .filter((t) => t.role === 'user' || t.role === 'assistant')
        .slice(-6)
        .map((t) => ({ role: t.role, text: t.text }));

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          language: targetLang,
          history,
          context: {
            activeDataSource: portalContext.activeDataSource || 'live',
            visibleRecords: (portalContext.visibleRecords || []).slice(0, 8),
            profitSummary: portalContext.profitSnapshot,
            sharedTripsSummary: portalContext.sharedTripsSummary,
            buyerRequirementsSummary: portalContext.buyerRequirementsSummary,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.reply) {
        throw new Error(data?.error || 'Unable to reach KisanSetu voice assistant.');
      }

      const category = (data.classification as VoiceCategory) || classifyTranscriptCategory(msg);
      const citations = Array.isArray(data.citations)
        ? (data.citations as GroundingCitation[])
        : undefined;
      const lineId = pushTranscriptChunk('assistant', data.reply, {
        complete: true,
        category,
        citations,
      });

      if (autoSpeak && lineId) {
        void speakViaHttpTts(lineId, data.reply);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setIsGeneratingReply(false);
    }
  };

  const followUpSuggestions = useMemo(() => {
    const last = [...transcripts].reverse().find((t) => t.role === 'assistant');
    const cat = last?.category || 'Market Prices';
    if (cat === 'Bulk Buyers') {
      return [
        'Which bulk buyer pays fastest near Kurnool or Hyderabad?',
        'Can I pair a bulk buyer order with shared transport?',
      ];
    }
    if (cat === 'Groceries & Staples') {
      return [
        'Compare wholesale Sona Masuri rice & Toor Dal prices today',
        'Check bulk grocery buyers in Telangana & Andhra Pradesh',
      ];
    }
    if (cat === 'Shared Transport') {
      return [
        'How is shared lorry cost split by weight?',
        'Show bulk buyers along the Kurnool to Hyderabad highway',
      ];
    }
    return [
      'Compare net profit for 1000 kg Tomato across mandis',
      'Show cold storage & crate hire rates today',
      'Which bulk buyers need vegetables near Hyderabad?',
    ];
  }, [transcripts]);

  const displayedTranscripts = useMemo(() => {
    if (topicFilter === 'All') return transcripts;
    return transcripts.filter((t) => t.category === topicFilter);
  }, [transcripts, topicFilter]);

  if (!open) return null;

  const effectiveOrbPhase: 'listening' | 'thinking' | 'speaking' = isGeneratingReply
    ? 'thinking'
    : speakingId
      ? 'speaking'
      : livePhase;

  const combinedAudioLevel = Math.max(micLevel, speakerLevel);

  const handleOrbClick = () => {
    if (status === 'live') {
      if (livePhase === 'speaking') {
        stopAllPlayback();
      } else {
        stopVoiceSession();
      }
    } else if (status !== 'connecting') {
      void startVoiceSession();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={s.voice.title}
      className="fixed inset-0 z-50 bg-stone-950/75 flex items-center justify-center sm:p-5"
    >
      <div className="w-full max-w-4xl h-full sm:h-[88vh] sm:max-h-[780px] bg-[#071D15] text-white sm:rounded-[30px] border border-emerald-900/60 overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl">
        {/* LEFT / TOP STAGE: Circular 3D Gemini Voice Centerpiece */}
        <div className="md:col-span-5 bg-[#051510] border-b md:border-b-0 md:border-r border-emerald-900/45 p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2 z-10">
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold tracking-tight text-[#FCFBF8] truncate">
                {s.voice.title}
              </div>
              <div className="text-[11px] text-emerald-200/75 truncate">
                Gemini Live · Search Grounded
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopVoiceSession();
                onClose();
              }}
              aria-label="Close Voice Agent"
              className="md:hidden min-h-[38px] min-w-[38px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3D Interactive Circular Orb Stage (pure isolated canvas container) */}
          <div className="flex flex-col items-center justify-center py-3 sm:py-5 gap-3">
            <GeminiVoiceOrb
              status={isGeneratingReply ? 'live' : status}
              phase={effectiveOrbPhase}
              audioLevel={combinedAudioLevel}
              onClickOrb={handleOrbClick}
              ariaLabel={
                status === 'live'
                  ? livePhase === 'speaking'
                    ? 'Tap orb to interrupt speaking'
                    : 'Tap orb to stop listening'
                  : 'Tap orb to start Gemini Live voice conversation'
              }
            />

            <div className="text-center space-y-1 max-w-xs">
              <div className="font-display text-sm sm:text-base font-semibold text-[#FCFBF8]">
                {isGeneratingReply
                  ? 'Searching live rates & preparing reply...'
                  : status === 'connecting'
                    ? s.voice.connecting
                    : status === 'live'
                      ? livePhase === 'speaking'
                        ? 'Gemini is speaking · Tap orb to interrupt'
                        : livePhase === 'thinking'
                          ? activeTool
                            ? `Running ${activeTool}...`
                            : 'Analyzing mandi & transport data...'
                          : s.voice.listening
                      : 'Tap the 3D circle or Start Voice to talk'}
              </div>
              <p className="text-[11px] text-emerald-200/70">
                Drag circle to rotate · Speaks Telugu, Hindi, English & Tamil
              </p>
            </div>
          </div>

          {/* Bottom Circular Action Controls */}
          <div className="space-y-3 z-10">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {status === 'live' ? (
                <>
                  {livePhase === 'speaking' && (
                    <button
                      type="button"
                      onClick={stopAllPlayback}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-stone-950 bg-amber-300 hover:bg-amber-200 rounded-full transition-colors"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Interrupt</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={stopVoiceSession}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-full transition-colors"
                  >
                    <MicOff className="w-4 h-4" />
                    <span>{s.voice.stopVoice}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void startVoiceSession()}
                  disabled={status === 'connecting'}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-[#051510] bg-gradient-to-r from-emerald-300 via-teal-200 to-amber-200 hover:brightness-105 rounded-full transition-all disabled:opacity-50"
                >
                  <Mic className="w-4 h-4" />
                  <span>{status === 'connecting' ? s.voice.connecting : s.voice.startVoice}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopAllPlayback();
                  setAutoSpeak((v) => !v);
                }}
                aria-label={autoSpeak ? 'Mute voice reply' : 'Enable voice reply'}
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3.5 rounded-full border transition-colors ${
                  autoSpeak
                    ? 'bg-emerald-900/50 border-emerald-700/70 text-emerald-100'
                    : 'bg-white/5 border-white/15 text-stone-400'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-center">
              <label className="inline-flex items-center gap-1.5 text-xs text-emerald-100/80 bg-white/5 border border-white/10 rounded-full px-3 py-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-300" />
                <select
                  aria-label={s.voice.languageLabel}
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value)}
                  disabled={status === 'live' || status === 'connecting'}
                  className="bg-transparent text-xs font-medium text-white focus:outline-none disabled:opacity-60"
                >
                  {VOICE_LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id} className="text-stone-900 bg-white">
                      {l.id === 'auto' ? s.voice.autoDetect : l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {activeTool && (
              <div className="text-center text-[11px] text-amber-200 flex items-center justify-center gap-1.5">
                <Wrench className="w-3 h-3" />
                <span>{activeTool}</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT / BOTTOM PANEL: Organized Transcripts, Classification & Input */}
        <div className="md:col-span-7 bg-[#FCFBF8] text-stone-900 flex flex-col min-h-0">
          {/* Panel Header + Close + Topic Filter */}
          <div className="px-5 py-3.5 border-b border-[#E3DED2] bg-[#F7F4EC] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-stone-700">
                Organized Conversation & Classification
              </div>
              <button
                type="button"
                onClick={() => {
                  stopVoiceSession();
                  onClose();
                }}
                aria-label="Close Voice Agent"
                className="hidden md:inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full hover:bg-[#E5E1D8] text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {transcripts.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {TOPIC_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTopicFilter(cat)}
                    className={`min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                      topicFilter === cat
                        ? 'bg-[#114232] text-white'
                        : 'bg-white border border-[#E3DED2] text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {errorMsg && (
              <div className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Scrollable Transcript Feed */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FCFBF8]">
            {transcripts.length === 0 ? (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-stone-600">
                  {s.voice.sampleQuestionsTitle}
                </div>
                <div className="space-y-2">
                  {s.voice.sampleQuestions.map((q, idx) => {
                    const qCat = classifyTranscriptCategory(q);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isGeneratingReply}
                        onClick={() => void handleSendQuestion(q)}
                        className="w-full text-left p-3.5 text-xs sm:text-sm text-stone-800 bg-white hover:bg-[#F3EFE6] border border-[#E3DED2] hover:border-[#114232]/40 rounded-2xl transition-organic disabled:opacity-60 space-y-1"
                      >
                        <div className="text-[11px] font-semibold text-[#114232]">{qCat}</div>
                        <div className="font-medium text-stone-900">{q}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : displayedTranscripts.length === 0 ? (
              <div className="py-8 text-center text-xs text-stone-500">
                No messages under "{topicFilter}". Select "All" to view all turns.
              </div>
            ) : (
              <>
                {displayedTranscripts.map((line) => (
                  <div
                    key={line.id}
                    className={`flex ${line.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2 ${
                        line.role === 'user'
                          ? 'bg-[#114232] text-white'
                          : 'bg-white border border-[#E3DED2] text-stone-900'
                      }`}
                    >
                      {/* Clean Unboxed Classification & Extracted Key Figures */}
                      <div
                        className={`text-[11px] font-medium flex flex-wrap items-center gap-x-2 ${
                          line.role === 'user' ? 'text-emerald-200' : 'text-[#114232]'
                        }`}
                      >
                        <span className="font-semibold">{line.category}</span>
                        {line.entities.length > 0 && (
                          <span
                            className={`font-mono-num ${
                              line.role === 'user' ? 'text-amber-200' : 'text-stone-500'
                            }`}
                          >
                            · {line.entities.join(' · ')}
                          </span>
                        )}
                      </div>

                      <div className="whitespace-pre-wrap">
                        {line.text}
                        {line.isStreaming && (
                          <span className="inline-block w-1.5 h-3.5 ml-1 bg-amber-500 animate-pulse align-middle rounded-xs" />
                        )}
                      </div>

                      {line.toolCard && (
                        <div className="bg-[#F7F4EC] border border-[#E3DED2] rounded-xl p-2.5 text-[11px] space-y-1">
                          <div className="font-semibold text-[#114232]">
                            {line.toolCard.summary}
                          </div>
                          {line.toolCard.items && line.toolCard.items.length > 0 && (
                            <div className="space-y-0.5 text-stone-700">
                              {line.toolCard.items.slice(0, 3).map((item, idx) => (
                                <div key={idx} className="truncate font-mono-num">
                                  • {String(item.commodity || item.market || item.origin || 'Item')}
                                  {item.modalPricePerKg ? ` — ₹${item.modalPricePerKg}/kg` : ''}
                                  {item.expectedNetProfit
                                    ? ` — Net ₹${Number(item.expectedNetProfit).toLocaleString('en-IN')}`
                                    : ''}
                                  {item.deliveryLocation ? ` @ ${String(item.deliveryLocation)}` : ''}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {line.citations && line.citations.length > 0 && (
                        <div className="pt-1.5 border-t border-stone-100 flex flex-wrap gap-2">
                          {line.citations.slice(0, 3).map((c, cIdx) => (
                            <a
                              key={cIdx}
                              href={c.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#114232] hover:underline max-w-[200px] truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{c.title}</span>
                            </a>
                          ))}
                        </div>
                      )}

                      {line.role === 'assistant' && !line.isStreaming && !isLiveRef.current && (
                        <div className="pt-1 border-t border-stone-100 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void speakViaHttpTts(line.id, line.text)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#114232] hover:underline"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{speakingId === line.id ? 'Speaking...' : 'Play Voice'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {!isGeneratingReply && (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[11px] font-medium text-stone-500">
                      Suggested follow-up:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {followUpSuggestions.map((chip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleSendQuestion(chip)}
                          className="text-left text-[11px] font-medium text-[#114232] bg-[#F7F4EC] hover:bg-[#EFEAE0] border border-[#E3DED2] px-3 py-1.5 rounded-full transition-colors"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {isGeneratingReply && (
              <div className="text-xs text-stone-600 bg-white border border-[#E3DED2] rounded-xl px-3.5 py-2 inline-flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                <span>Checking mandi rates &amp; preparing your spoken answer...</span>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Bottom Text Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendQuestion();
            }}
            className="p-3.5 border-t border-[#E3DED2] bg-white flex gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={s.voice.typeOrSpeak}
              disabled={isGeneratingReply}
              className="flex-1 min-h-[44px] px-4 py-2 border border-[#D5CFC2] rounded-full text-sm bg-[#FCFBF8] focus:outline-none focus:ring-2 focus:ring-[#114232]"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isGeneratingReply}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#114232] hover:bg-[#09261C] rounded-full disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{s.voice.sendText}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
