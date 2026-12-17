import { useEffect } from 'react';
import { MAP_CONFIG } from '../config/gameConfig';

interface TitleScreenProps {
  onStart: () => void;
  onOpenStudio: () => void;
}

export function TitleScreen({ onStart, onOpenStudio }: TitleScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none">
      {/* Top subtle geographic kicker */}
      <div className="flex items-center justify-between">
        <div className="text-xs tracking-widest uppercase text-amber-200/90 font-mono-tabular bg-stone-950/75 px-3.5 py-2 rounded-md border border-amber-400/20">
          {MAP_CONFIG.center.lat.toFixed(4)}° N · {MAP_CONFIG.center.lng.toFixed(4)}° E ·{' '}
          {MAP_CONFIG.districtName}
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="pointer-events-auto px-4 py-2 text-xs font-medium tracking-wide text-stone-100 bg-stone-950/85 hover:bg-stone-900 border border-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Avatar &amp; Config Studio
        </button>
      </div>

      {/* Left-aligned bespoke SVG Title Lockup leaving right 65% open to Galata & Bosphorus panorama */}
      <div className="max-w-lg my-auto pointer-events-auto bg-gradient-to-r from-stone-950/90 via-stone-950/76 to-stone-950/40 p-7 md:p-8 rounded-xl border border-amber-300/20">
        <svg
          viewBox="0 0 440 116"
          className="w-full max-w-md h-auto mb-3"
          aria-label="The Capital Of The World"
        >
          <defs>
            <linearGradient id="istanbulGoldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {/* Minimalist Galata spire & Bosphorus wave emblem */}
          <path
            d="M18 78 L24 34 L30 20 L36 34 L42 78 Z"
            fill="none"
            stroke="url(#istanbulGoldGrad)"
            strokeWidth="2.5"
          />
          <circle cx="30" cy="14" r="2.5" fill="#fde68a" />
          <path
            d="M10 88 Q 28 82 46 88 T 82 88"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.2"
            strokeOpacity="0.85"
          />
          <text
            x="64"
            y="54"
            fill="url(#istanbulGoldGrad)"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="42"
            letterSpacing="2.2"
          >
            THE CAPITAL
          </text>
          <text
            x="66"
            y="84"
            fill="#f5f5f4"
            fontFamily="Outfit, sans-serif"
            fontWeight="600"
            fontSize="20"
            letterSpacing="5.5"
          >
            OF THE WORLD
          </text>
        </svg>

        <p className="text-sm text-stone-300 leading-relaxed mb-6">
          Explore the living terrain and historic avenues of Istanbul across the Bosphorus — board
          boats, drive taxis, ride alongside the nostalgic tram, and discover the city on foot.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm tracking-wide rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Enter World
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            className="px-5 py-3 bg-stone-900/90 hover:bg-stone-800 text-stone-100 font-medium text-sm rounded-lg border border-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Customize Avatars
          </button>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-xs text-stone-300 bg-stone-950/80 px-4 py-2 rounded-md border border-white/10 self-start">
        WASD Move · Shift Sprint · Drag Look · E Drive Taxi · Space Interact · Tab Studio
      </div>
    </div>
  );
}
