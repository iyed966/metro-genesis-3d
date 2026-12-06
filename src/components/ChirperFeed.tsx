import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MessageSquare, Volume2, VolumeX } from 'lucide-react';
import { ChirpMessage, CitizenSentiment } from '../types/game';

interface ChirperFeedProps {
  messages: ChirpMessage[];
  leftDockCollapsed?: boolean;
}

const SENTIMENT_STYLE: Record<
  CitizenSentiment,
  { dot: string; label: string; avatarBg: string }
> = {
  satisfied: {
    dot: 'bg-emerald-500',
    label: 'Satisfait',
    avatarBg: 'bg-emerald-900/70 text-emerald-200 border-emerald-500/40',
  },
  warning: {
    dot: 'bg-amber-500',
    label: 'Alerte',
    avatarBg: 'bg-amber-900/70 text-amber-200 border-amber-500/40',
  },
  angry: {
    dot: 'bg-rose-500',
    label: 'Mécontent',
    avatarBg: 'bg-rose-900/70 text-rose-200 border-rose-500/40',
  },
};

function playSoftChime(sentiment: CitizenSentiment) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = sentiment === 'angry' ? 440 : sentiment === 'warning' ? 540 : 660;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, ctx.currentTime + 0.09);

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0005, ctx.currentTime + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 250);
  } catch {
    // Ignore audio context blocks
  }
}

export const ChirperFeed: React.FC<ChirperFeedProps> = ({ messages, leftDockCollapsed = false }) => {
  const [minimized, setMinimized] = useState(false);
  const [muted, setMuted] = useState(true); // Muted by default
  const lastMsgIdRef = useRef<string | null>(messages[0]?.id ?? null);

  useEffect(() => {
    const top = messages[0];
    if (!top) return;
    if (lastMsgIdRef.current !== top.id) {
      lastMsgIdRef.current = top.id;
      if (!muted) {
        playSoftChime(top.sentiment);
      }
    }
  }, [messages, muted]);

  return (
    <aside
      className={`pointer-events-auto fixed top-14 z-20 w-72 bg-[#0B1018]/92 border border-white/12 rounded-xl shadow-2xl overflow-hidden text-slate-100 select-none transition-[left] duration-200 ${
        leftDockCollapsed ? 'left-4' : 'left-[68px]'
      }`}
    >
      {/* Header */}
      <div className="w-full flex items-center justify-between px-3 py-2 bg-slate-900/90 border-b border-white/10">
        <button
          onClick={() => setMinimized((m) => !m)}
          className="flex items-center gap-2 text-left cursor-pointer hover:text-sky-300 transition-colors"
        >
          <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-display text-xs font-semibold text-white">
            Avis Citoyens
          </span>
          <span className="text-[10px] text-slate-500">~20s</span>
        </button>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <button
            onClick={() => setMuted((v) => !v)}
            title={muted ? 'Activer le son discret' : 'Couper le son'}
            className={`p-1 rounded-md cursor-pointer transition-colors ${
              muted
                ? 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                : 'text-sky-300 bg-sky-500/15 hover:bg-sky-500/25'
            }`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <span className="font-mono-num">{messages.length}</span>
          <button
            onClick={() => setMinimized((m) => !m)}
            className="p-0.5 rounded hover:bg-slate-800 cursor-pointer"
          >
            {minimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Feed List */}
      {!minimized && (
        <div className="max-h-48 overflow-y-auto hud-scroll divide-y divide-white/8">
          {messages.map((msg) => {
            const st = SENTIMENT_STYLE[msg.sentiment];
            const initials = msg.author
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2);

            return (
              <div key={msg.id} className="p-3 space-y-1.5 hover:bg-white/3 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold shrink-0 ${st.avatarBg}`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-white truncate">
                          {msg.author}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`}
                          title={st.label}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {msg.role} · {msg.handle}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                    J{msg.day} {msg.hourLabel}
                  </span>
                </div>

                <p className="text-[11.5px] text-slate-200 leading-snug">{msg.text}</p>
                <div className="text-[10.5px] font-medium text-sky-400">{msg.hashtag}</div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
