import { Music, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MemoryGalleryPayload } from '../config/gameConfig';
import { gameAudio } from '../engine/audioSynth';

interface MemoryGalleryModalProps {
  memory: MemoryGalleryPayload | null;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
}

export function MemoryGalleryModal({
  memory,
  muted,
  onToggleMute,
  onClose,
}: MemoryGalleryModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (!memory) {
      gameAudio.stopMemoryAudio();
      return;
    }
    if (!muted) {
      gameAudio.playMemoryAudio(memory.audioUrl, memory.audioMood);
    }
    return () => {
      gameAudio.stopMemoryAudio();
    };
  }, [memory, muted]);

  if (!memory) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-stone-950/85">
      <div className="relative w-full max-w-2xl bg-stone-900 border border-amber-400/30 rounded-2xl overflow-hidden shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-amber-300">
              {memory.dateLabel} · {memory.locationLabel}
            </div>
            <h2 className="text-lg font-semibold text-stone-100">{memory.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors cursor-pointer"
              aria-label="Close memory gallery"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Photo viewport */}
        <div className="relative aspect-[4/3] w-full bg-stone-950 flex items-center justify-center overflow-hidden">
          {!imgFailed && memory.imageUrl ? (
            <img
              src={memory.imageUrl}
              alt={memory.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-amber-950/60 via-stone-900 to-sky-950/60 w-full h-full">
              <Music className="w-10 h-10 text-amber-400 mb-3" />
              <div className="text-base font-medium text-stone-200">{memory.title}</div>
              <div className="text-xs text-stone-400 mt-1">
                Drop a photo URL in gameConfig.ts to display your custom memory here.
              </div>
            </div>
          )}
        </div>

        {/* Caption & Audio status */}
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-stone-950/60">
          <p className="text-sm text-stone-300 leading-relaxed">{memory.caption}</p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Continue Exploring
          </button>
        </div>
      </div>
    </div>
  );
}
