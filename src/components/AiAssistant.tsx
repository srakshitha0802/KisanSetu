import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Mic,
  RotateCcw,
  Send,
  Sprout,
  Volume2,
} from 'lucide-react';
import type { ChatMessage, DataSourceType, Language } from '../types/mandi';
import type { AppStrings } from '../i18n/translations';

interface AiAssistantProps {
  s: AppStrings;
  language: Language;
  dataSource: DataSourceType;
  messages: ChatMessage[];
  isSending: boolean;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  onOpenLiveVoice: () => void;
}

export const AiAssistant: React.FC<AiAssistantProps> = ({
  s,
  dataSource,
  messages,
  isSending,
  onSendMessage,
  onClearChat,
  onOpenLiveVoice,
}) => {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft('');
    onSendMessage(trimmed);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSpeakTts = async (id: string, text: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingId(id);
    try {
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1000) }),
      });
      const data = await res.json();
      if (!res.ok || !data?.audioBase64) {
        setSpeakingId(null);
        return;
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch {
      setSpeakingId(null);
    }
  };

  return (
    <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFECE3] pb-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-stone-900">
            KisanSetu AI Text & Speech Advisor ({dataSource === 'live' ? 'Live Mandi Context' : 'General Advisory'})
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
            Ask in English, Hindi, or Telugu about market prices, net profit, or shared vehicles — or launch KisanSetu Voice.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLiveVoice}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
          >
            <Mic className="w-3.5 h-3.5 text-amber-300" />
            <span>{s.voice.startVoice}</span>
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {s.voice.sampleQuestions.slice(0, 2).map((q, idx) => (
          <button
            key={idx}
            type="button"
            disabled={isSending}
            onClick={() => onSendMessage(q)}
            className="text-left px-3.5 py-2.5 text-xs text-stone-800 bg-[#F5F2EA] hover:bg-[#144732]/10 border border-[#E5E1D8] rounded-xl transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Viewport */}
      <div className="border border-[#E5E1D8] rounded-2xl bg-[#F6F3EC]/80 min-h-[220px] max-h-[380px] overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && !isSending ? (
          <div className="py-8 text-center space-y-2 max-w-md mx-auto">
            <Sprout className="w-7 h-7 text-[#144732] mx-auto" />
            <p className="text-xs sm:text-sm text-stone-600">
              Your open profit calculation, live mandi rates, and shared transport corridors are attached so advice stays grounded in real figures.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#144732] text-white'
                    : m.error
                      ? 'bg-red-50 border border-red-200 text-red-900'
                      : 'bg-white border border-[#E5E1D8] text-stone-900'
                }`}
              >
                {m.error && (
                  <div className="flex items-center gap-1 text-xs font-semibold text-red-700 mb-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Notice</span>
                  </div>
                )}
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.citations.slice(0, 4).map((c, cIdx) => (
                      <a
                        key={`${c.uri}-${cIdx}`}
                        href={c.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#144732] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md hover:underline max-w-[200px] truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{c.title}</span>
                      </a>
                    ))}
                  </div>
                )}
                {m.role === 'assistant' && !m.error && (
                  <div className="mt-2 pt-1.5 border-t border-[#EFECE3] flex items-center justify-end gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleSpeakTts(m.id, m.text)}
                      className="inline-flex items-center gap-1 text-[#144732] hover:underline font-medium"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{speakingId === m.id ? 'Playing...' : 'Listen (TTS)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(m.id, m.text)}
                      className="inline-flex items-center gap-1 text-stone-500 hover:text-stone-800"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#144732]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {isSending && (
          <div className="text-xs text-stone-500 bg-white border border-[#E5E1D8] rounded-xl px-3.5 py-2 inline-block">
            Analyzing market prices and transport options...
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={s.voice.typeOrSpeak}
          disabled={isSending}
          className="flex-1 min-h-[44px] px-3.5 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>{s.voice.sendText}</span>
        </button>
      </form>
    </div>
  );
};
