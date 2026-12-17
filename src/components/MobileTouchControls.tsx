import { Car, Ship, Hand, Zap } from 'lucide-react';
import { PointerEvent as ReactPointerEvent, useRef, useState } from 'react';

interface MobileTouchControlsProps {
  onMoveInput: (x: number, y: number, sprint: boolean) => void;
  onCameraLook: (dyaw: number, dpitch: number) => void;
  onToggleTaxi: () => void;
  onInteract: () => void;
  inTaxi: boolean;
  ship: boolean;
}

export function MobileTouchControls({
  onMoveInput,
  onCameraLook,
  onToggleTaxi,
  onInteract,
  inTaxi,
  ship,
}: MobileTouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprint, setSprint] = useState(false);
  const movePointerId = useRef<number | null>(null);
  const lookPointer = useRef<{ id: number; x: number; y: number } | null>(null);

  const updateStick = (clientX: number, clientY: number, isSprint: boolean) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMoveInput(dx / maxR, -dy / maxR, isSprint);
  };

  const handleStickDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    movePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY, sprint);
  };

  const handleStickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY, sprint);
  };

  const handleStickUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveInput(0, 0, false);
  };

  const handleLookDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!lookPointer.current || lookPointer.current.id !== e.pointerId) return;
    const dx = e.clientX - lookPointer.current.x;
    const dy = e.clientY - lookPointer.current.y;
    lookPointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    onCameraLook(-dx * 0.007, dy * 0.005);
  };

  const handleLookUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointer.current?.id === e.pointerId) {
      lookPointer.current = null;
    }
  };

  return (
    <div className="md:hidden fixed inset-0 z-20 pointer-events-none">
      {/* Right-half touch camera look area */}
      <div
        className="absolute right-0 top-16 bottom-36 w-1/2 pointer-events-auto touch-none-canvas"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left Virtual Joystick (placed cleanly above minimap or bottom-left thumb zone) */}
      <div
        ref={padRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto touch-none-canvas absolute bottom-5 left-5 w-28 h-28 rounded-full bg-stone-950/65 border border-white/20 flex items-center justify-center"
      >
        <div
          className="w-11 h-11 rounded-full bg-amber-400/90 border border-amber-200 shadow-md"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right Thumb Action Cluster (>= 44px touch targets) */}
      <div className="pointer-events-auto absolute bottom-5 right-5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            const next = !sprint;
            setSprint(next);
            onMoveInput(knob.x / 40, -knob.y / 40, next);
          }}
          className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
            sprint
              ? 'bg-amber-500 text-stone-950 border-amber-300'
              : 'bg-stone-950/80 text-stone-200 border-white/20'
          }`}
          aria-label="Toggle Sprint"
        >
          <Zap className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleTaxi}
          className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
            inTaxi
              ? 'bg-amber-500 text-stone-950 border-amber-300'
              : 'bg-stone-950/80 text-stone-200 border-white/20'
          }`}
          aria-label={ship ? "Board or disembark" : "Enter or exit vehicle"}
        >
          {ship ? <Ship className="w-5 h-5" /> : <Car className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onInteract}
          className="w-13 h-13 rounded-full bg-amber-500 text-stone-950 border border-amber-300 flex items-center justify-center shadow-lg"
          aria-label="Interact"
        >
          <Hand className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
