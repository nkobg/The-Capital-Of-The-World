import { DialogueState, MissionBannerEvent } from '../engine/IstanbulGameEngine';

interface MissionOverlayProps {
  banner: MissionBannerEvent | null;
  dialogue: DialogueState | null;
  promptLabel: string | null;
  onAdvanceDialogue: () => void;
}

export function MissionOverlay({
  banner,
  dialogue,
  promptLabel,
  onAdvanceDialogue,
}: MissionOverlayProps) {
  return (
    <>
      {/* GTA-Style Top-Center Mission Banner */}
      {banner && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center">
          <div className="bg-stone-950/90 border border-amber-400/45 px-8 py-4 rounded-xl shadow-2xl">
            <div className="font-display text-3xl md:text-4xl font-extrabold tracking-wider uppercase text-amber-400 leading-none">
              {banner.type === 'passed' ? 'Mission Passed' : 'New Mission:'}
            </div>
            <div className="font-display text-2xl md:text-3xl font-bold tracking-wide uppercase text-stone-100 mt-1 leading-tight">
              {banner.title}
            </div>
            <div className="text-xs text-stone-400 mt-1">{banner.subtitle}</div>
          </div>
        </div>
      )}

      {/* Bottom-Center Subtitle Dialogue & Context Action Prompt */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 max-w-xl w-[90vw] pointer-events-none">
        {dialogue && (
          <button
            type="button"
            onClick={onAdvanceDialogue}
            className="pointer-events-auto w-full bg-stone-950/92 border border-white/15 px-5 py-3.5 rounded-xl text-left cursor-pointer hover:border-amber-400/40 transition-colors"
          >
            <div className="text-xs font-semibold tracking-wide text-amber-400 mb-0.5">
              {dialogue.speaker}
            </div>
            <div className="text-sm md:text-base text-stone-100 leading-snug">{dialogue.text}</div>
          </button>
        )}

        {promptLabel && (
          <div className="bg-stone-950/90 border border-amber-300/30 px-4 py-1.5 rounded-lg text-xs font-medium text-amber-100 tracking-wide whitespace-nowrap">
            {promptLabel}
          </div>
        )}
      </div>
    </>
  );
}
